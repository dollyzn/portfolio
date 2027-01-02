import { bonesOf, gaitOf, type Bones } from "./bones.ts";
import { flatten, poseOf, type Pose, type Spot } from "./flat.ts";
import { glance, type Gait } from "./kind.ts";
import { farFrom, readSheet, type Box, type Found, type Picture, type Sheet, type Trouble } from "./sheet.ts";

type Rgb = [number, number, number];
/** Um desenho recortado: a pele, com a margem branca de papel em volta, e tudo o que faz dele um bicho. */
export type Cut = {
  skin: Picture;
  /** Onde ele estava na folha, de 0 a 1 em cada lado. */
  at: Box;
  bones: Bones;
  gait: Gait;
  /** Largura para a altura. */
  ratio: number;
  /** O tamanho dele em alturas de folha. */
  tall: number;
  inks: Rgb[];
  /** A luz que caía no papel ali: ele sai com ela, e só clareia no ar. */
  lit: Rgb;
};
export type Lifted = { pose: Pose; /** Os quatro cantos na foto. */ corners: Spot[]; /** A folha de frente, com o buraco de onde cada desenho saiu. */ sheet: Picture; cuts: Cut[]; paper: Rgb; inks: Rgb[]; /** A grossura do traço, em alturas de folha, e a força dele. */ thick: number; strong: number };

/** O lado maior da folha vista de frente, em pontos. A leitura usa a metade. */
export const FLAT = 960;
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

/** Metade do tamanho, pela média de quatro em quatro. */
export function halved({ data, width, height }: Picture): Picture {
  const [w, h] = [width >> 1, height >> 1];
  const out = new Uint8ClampedArray(w * h * 4);
  const row = width * 4;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const from = y * 2 * row + x * 8;
      for (let side = 0; side < 4; side++) out[(y * w + x) * 4 + side] = (data[from + side] + data[from + 4 + side] + data[from + row + side] + data[from + row + 4 + side]) / 4;
    }
  return { data: out, width: w, height: h };
}

/** Recorta um desenho da folha, com margem, e deixa o buraco no lugar. */
function cut(big: Picture, hollow: Uint8ClampedArray, { light, strong }: Sheet, { box, body }: Found) {
  const rim = Math.max(3.2, Math.hypot(box.w, box.h) * 0.026);
  const pad = Math.ceil(rim) + 2;
  const [w, h] = [box.w + pad * 2, box.h + pad * 2];
  const room = new Uint8Array(w * h);
  for (let y = 0; y < box.h; y++) room.set(body.subarray(y * box.w, (y + 1) * box.w), (y + pad) * w + pad);
  const far = farFrom(room, w, h);
  const gap = (x: number, y: number) => {
    const [fx, fy] = [clamp(x - 0.5, 0, w - 1.001), clamp(y - 0.5, 0, h - 1.001)];
    const [ix, iy] = [fx | 0, fy | 0];
    const at = iy * w + ix;
    return (far[at] * (1 - (fx - ix)) + far[at + 1] * (fx - ix)) * (1 - (fy - iy)) + (far[at + w] * (1 - (fx - ix)) + far[at + w + 1] * (fx - ix)) * (fy - iy);
  };
  const [wide, tall] = [w * 2, h * 2];
  const skin = new Uint8ClampedArray(wide * tall * 4);
  // Lápis claro ganha força, para o bicho ser visto de longe.
  const gain = clamp(0.66 / strong, 1.06, 2);
  let lit = light(0, 0);
  for (let y = 0; y < tall; y++)
    for (let x = 0; x < wide; x++) {
      const [sx, sy] = [(box.x - pad) * 2 + x, (box.y - pad) * 2 + y];
      if (x % 16 === 0) lit = light(clamp(sx / 2, 0, big.width / 2), clamp(sy / 2, 0, big.height / 2));
      const away = gap((x + 0.5) / 2, (y + 0.5) / 2);
      const to = (y * wide + x) * 4;
      const on = clamp(rim + 0.5 - away);
      // Fora do contorno é só papel: a pauta do caderno e o desenho ao lado ficam para trás.
      const own = clamp(1.5 - (away - 1.2) / 1.6);
      const inside = sx >= 0 && sy >= 0 && sx < big.width && sy < big.height;
      const from = (sy * big.width + sx) * 4;
      for (let side = 0; side < 3; side++) skin[to + side] = 255 * (1 - own + own * (inside ? clamp(1.03 - (1 - big.data[from + side] / lit[side]) * gain) : 1));
      skin[to + 3] = on * 255;
      if (!inside || !on) continue;
      // O buraco é fundo na beirada de cima, como em papel cortado.
      const depth = 0.8 + 0.1 * clamp((rim - away) / rim) + 0.05 * clamp(y / tall);
      for (let side = 0; side < 3; side++) hollow[from + side] = hollow[from + side] * (1 - on) + lit[side] * depth * on;
    }
  const mask = new Uint8Array(w * h);
  for (let at = 0; at < mask.length; at++) mask[at] = Number(far[at] <= rim * 0.5);
  return { skin: { data: skin, width: wide, height: tall }, mask, w, h, pad };
}

/** A grossura do traço: quatro vezes a distância média até a beirada dele. */
function thickOf({ box, ink }: Found) {
  const far = farFrom(Uint8Array.from(ink, (one) => Number(one > 0)), box.w, box.h, 0);
  let [sum, count] = [0, 0];
  ink.forEach((one, at) => void (one && ((sum += far[at]), count++)));
  return Math.max(1, (sum / (count || 1)) * 4 - 2);
}

/** Da foto aos bichos. `corners` são os cantos da folha na foto, ou nada, se ela enche a foto inteira. */
export function lift(photo: Picture, corners: readonly Spot[] | null, brain: (seen: Float32Array) => number[], { most = 4, trust = false } = {}): Lifted | Trouble {
  const { width, height } = photo;
  // Um fio para dentro: a beirada da folha traz junto um pouco da mesa.
  const [mx, my] = corners ? [0, 1].map((side) => corners.reduce((sum, one) => sum + one[side] / 4, 0)) : [0, 0];
  const around = (corners?.map(([x, y]): Spot => [x + (mx - x) * 0.018, y + (my - y) * 0.018]) ?? [[0, 0], [width, 0], [width, height], [0, height]]) as Spot[];
  const pose = poseOf(around, width, height);
  const big = flatten(photo, around, pose.ratio, FLAT);
  const sheet = readSheet(halved(big), { most, trust, edge: corners ? 0.03 : 0 });
  if (typeof sheet === "string") return sheet;
  // O verso que aparece através do papel é bem mais fraco que o desenho: fica na folha.
  const force = sheet.found.map(({ ink }) => ink.reduce((sum, one) => sum + one, 0) / (ink.reduce((sum, one) => sum + Number(one > 0), 0) || 1));
  const found = sheet.found.filter((_, one) => force[one] > Math.max(...force) * 0.55);
  const hollow = new Uint8ClampedArray(big.data);
  const cuts = found.map((found): Cut => {
    const { skin, mask, w, h, pad } = cut(big, hollow, sheet, found);
    const ink = new Uint8Array(w * h);
    for (let y = 0; y < found.box.h; y++) ink.set(found.ink.subarray(y * found.box.w, (y + 1) * found.box.w), (y + pad) * w + pad);
    const bones = bonesOf(mask, w, h, ink);
    const [fw, fh] = [big.width / 2, big.height / 2];
    return { skin, at: { x: (found.box.x - pad) / fw, y: (found.box.y - pad) / fh, w: w / fw, h: h / fh }, bones, gait: gaitOf(brain(glance(found)), bones), ratio: w / h, tall: h / fh, inks: sheet.inks, lit: sheet.light(found.box.x + found.box.w / 2, found.box.y + found.box.h / 2) as Rgb };
  });
  return { pose, corners: around, sheet: { ...big, data: hollow }, cuts, paper: sheet.paper, inks: sheet.inks, thick: (thickOf(found[0]) * 2) / big.height, strong: sheet.strong };
}
