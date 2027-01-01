import { blur } from "./weigh.ts";
import type { Spot } from "./face.ts";

/** O que o recorte separa em cada ponto da folha, de 0 a 1. */
export type Parts = { hair: Float32Array; /** Só o rosto, com a barba. */ face: Float32Array; /** Rosto, pescoço e orelhas. */ skin: Float32Array; cloth: Float32Array; other: Float32Array };
export type Scene = { width: number; height: number; light: Float32Array; parts: Parts; /** Os 478 pontos do rosto, na folha. */ face: readonly Spot[] };

/** O que cobre a cabeça, visto do meio do rosto: uma distância de dentro e uma de fora para cada direção. */
export type Crown = {
  kind: "hair" | "hat" | "veil" | "bare";
  /** Em radianos a partir do alto da cabeça; negativo é a esquerda de quem olha. */
  angles: number[];
  inner: number[];
  outer: number[];
  /** De 0, liso, a 1, crespo. */
  curl: number;
  /** Do que o chapéu parece feito: canelado como um gorro, enrolado como um turbante, ou de plumas. */
  weave?: "ribs" | "folds" | "plumes";
};
/** Uma mecha que desce solta ao lado do pescoço: por onde passa, e a largura. Trançada, ela tem nós. */
export type Lock = { path: Spot[]; wide: number; plait: boolean };
export type Traits = {
  crown: Crown;
  /** O cabelo que aparece por baixo do chapéu. */
  under: Crown | null;
  glasses: [Spot[], Spot[]] | null;
  /** De 0 a 1: quanto pelo há em cada lugar. `long` é o que passa do queixo, em larguras de rosto. */
  beard: { lip: number; chin: number; /** Quanta textura o queixo tem a mais que a maçã do rosto. Pele fica perto de 1. */ rough: number; long: number };
  ears: [boolean, boolean];
  locks: [Lock | null, Lock | null];
  /** Onde o pescoço e os ombros saem da folha, da esquerda para a direita. */
  neck: { left: Spot; right: Spot };
  shoulders: { left: Spot[]; right: Spot[] };
};

/** O rosto como régua: o tamanho, o meio e para onde fica o alto da cabeça. */
export function frameOfHead(face: readonly Spot[]) {
  const [left, right, top, chin] = [face[234], face[454], face[10], face[152]];
  const tall = Math.hypot(top.x - chin.x, top.y - chin.y) || 1;
  const up = { x: (top.x - chin.x) / tall, y: (top.y - chin.y) / tall };
  const side = { x: -up.y, y: up.x };
  const size = Math.max(Math.hypot(right.x - left.x, right.y - left.y), tall * 0.72);
  const center = { x: (face[168].x + (left.x + right.x) / 2) / 2, y: (face[168].y + (left.y + right.y) / 2) / 2 };
  return {
    up,
    side,
    size,
    tall,
    center,
    /** Um ponto pela direção e pela distância. */
    at: (angle: number, far: number): Spot => ({ x: center.x + (up.x * Math.cos(angle) + side.x * Math.sin(angle)) * far, y: center.y + (up.y * Math.cos(angle) + side.y * Math.sin(angle)) * far }),
    /** Um ponto em larguras de rosto, a partir de outro. */
    from: (spot: Spot, across: number, above: number): Spot => ({ x: spot.x + (side.x * across + up.x * above) * size, y: spot.y + (side.y * across + up.y * above) * size }),
    angleOf: (spot: Spot) => {
      const [x, y] = [spot.x - center.x, spot.y - center.y];
      return Math.atan2(x * side.x + y * side.y, x * up.x + y * up.y);
    },
  };
}
export type Head = ReturnType<typeof frameOfHead>;

const reader = (map: Float32Array, width: number, height: number) => (spot: Spot) => {
  const [x, y] = [Math.round(spot.x), Math.round(spot.y)];
  return x < 0 || y < 0 || x >= width || y >= height ? 0 : map[y * width + x];
};

/** Alisa uma volta aberta, com as pontas soltas. */
export function calm(values: readonly number[], reach: number) {
  return values.map((_, at) => {
    let [sum, weight] = [0, 0];
    for (let near = -reach; near <= reach; near++) {
      const value = values[at + near];
      if (value === undefined) continue;
      const part = Math.exp(-((near / (reach * 0.5)) ** 2));
      sum += value * part;
      weight += part;
    }
    return sum / weight;
  });
}
const middle = (values: readonly number[]) => values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0;
/** Tira o ponto fora da curva antes de alisar. */
const still = (values: readonly number[], reach: number) => values.map((_, at) => middle(values.slice(Math.max(0, at - reach), at + reach + 1)));

const STEP = Math.PI / 60;

/** Anda do meio do rosto para fora e anota onde a cobertura começa e termina em cada direção. */
function around(head: Head, inside: (spot: Spot) => boolean, edge: (spot: Spot) => boolean, least: number, skip: (angle: number) => number = () => 0) {
  type Ray = { angle: number; from: number; to: number };
  const rays: (Ray | null)[] = [];
  for (let angle = -Math.PI * 0.92; angle <= Math.PI * 0.92; angle += STEP) {
    let [from, to, gap] = [0, 0, 0];
    for (let far = Math.max(head.size * 0.3, skip(angle)); far < head.size * 2.6; far += 1) {
      const spot = head.at(angle, far);
      if (edge(spot)) break;
      if (inside(spot)) {
        from ||= far;
        to = far;
        gap = 0;
      } else if (from && ++gap > head.size * 0.07) break;
    }
    rays.push(from && to - from > least ? { angle, from, to } : null);
  }
  // O pedaço seguido que passa mais perto do alto da cabeça.
  const top = rays.length >> 1;
  let [first, last] = [-1, -1];
  for (let off = 0; off < 22 && first < 0; off++) for (const at of [top - off, top + off]) if (first < 0 && rays[at]) first = last = at;
  if (first < 0) return null;
  const hole = (at: number, way: 1 | -1) => [1, 2, 3, 4].map((step) => at + step * way).find((near) => rays[near]);
  for (let next = hole(first, -1); next !== undefined; next = hole(first, -1)) first = next;
  for (let next = hole(last, 1); next !== undefined; next = hole(last, 1)) last = next;
  const run: Ray[] = [];
  for (let at = first; at <= last; at++) run.push(rays[at] ?? { ...run.at(-1)!, angle: -Math.PI * 0.92 + at * STEP });
  return run.length < 14 ? null : run;
}

/** O quanto os fios mudam de direção de um lugar para o outro. `where` limita a conta a um pedaço. */
function curlOf({ width, height, light, parts: { hair } }: Scene, where: (at: number) => boolean = () => true) {
  const soft = blur(light, width, height, 1);
  const [xx, yy, xy] = [0, 1, 2].map(() => new Float32Array(light.length));
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const at = y * width + x;
      if (hair[at] < 0.8) continue;
      const [dx, dy] = [soft[at + 1] - soft[at - 1], soft[at + width] - soft[at - width]];
      [xx[at], yy[at], xy[at]] = [dx * dx, dy * dy, dx * dy];
    }
  const [a, b, c] = [xx, yy, xy].map((map) => blur(map, width, height, 5));
  let [sum, count] = [0, 0];
  for (let at = 0; at < light.length; at += 3) {
    if (hair[at] < 0.8 || a[at] + b[at] < 1e-6 || !where(at)) continue;
    sum += Math.hypot(a[at] - b[at], 2 * c[at]) / (a[at] + b[at]);
    count++;
  }
  return count ? sum / count : 1;
}

export function traitsOf(scene: Scene): Traits & { told: Record<string, number> } {
  const { width, height, light, parts, face } = scene;
  const head = frameOfHead(face);
  const { size } = head;
  const told: Record<string, number> = {};
  const [hair, mask, skin, cloth, other] = [parts.hair, parts.face, parts.skin, parts.cloth, parts.other].map((map) => reader(map, width, height));
  const shade = reader(blur(light, width, height, 2), width, height);
  const outside = ({ x, y }: Spot) => x < 1 || y < 1 || x >= width - 1 || y >= height - 1;

  // O contorno do rosto em cada direção: o que cobre a cabeça começa perto dele.
  const oval = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109].map((at) => ({ angle: head.angleOf(face[at]), far: Math.hypot(face[at].x - head.center.x, face[at].y - head.center.y) }));
  const rim = (angle: number) => oval.reduce((near, one) => (Math.abs(one.angle - angle) < Math.abs(near.angle - angle) ? one : near)).far;

  const crownOf = (kind: Crown["kind"], inside: (spot: Spot) => boolean, least: number, skip = 0.62): Crown | null => {
    const run = around(head, inside, outside, size * least, (angle) => rim(angle) * skip);
    if (!run) return null;
    // As pontas que são só um fio, ou que descem pelo pescoço, não fazem parte do penteado.
    const most = kind === "hair" || kind === "veil" ? 9 : 1.5;
    const thin = (one: (typeof run)[number]) => Math.abs(one.angle) > most || (Math.abs(one.angle) > 1.3 && one.to - one.from < size * 0.06);
    while (run.length > 14 && thin(run[0])) run.shift();
    while (run.length > 14 && thin(run.at(-1)!)) run.pop();
    return { kind, angles: run.map(({ angle }) => angle), inner: calm(still(run.map(({ from }) => from), 2), 4), outer: calm(still(run.map(({ to }) => to), 2), 5), curl: 0 };
  };
  const covered = (test: (spot: Spot) => number) => {
    let [sum, count] = [0, 0];
    for (let angle = -0.7; angle <= 0.7; angle += 0.1)
      for (let more = 1.02; more < 1.45; more += 0.06) {
        sum += Number(test(head.at(angle, rim(angle) * more)) > 0.5);
        count++;
      }
    return sum / count;
  };
  const [hat, veil] = [covered(other), covered(cloth)];
  const mane = crownOf("hair", (spot) => hair(spot) > 0.5, 0.035);
  const cover = hat > 0.2 ? crownOf("hat", (spot) => other(spot) > 0.4 || (hair(spot) > 0.5 && Math.abs(head.angleOf(spot)) < 1.2), 0.05) : veil > 0.25 ? crownOf("veil", (spot) => cloth(spot) > 0.5, 0.05) : null;
  // Cabeça raspada: o alto é a própria pele.
  const bare = () => crownOf("bare", (spot) => skin(spot) > 0.5 || hair(spot) > 0.5, 0.05, 0.9) ?? { kind: "bare" as const, angles: [-1.2, -0.6, 0, 0.6, 1.2], inner: [1, 1, 1, 1, 1].map((part) => part * rim(0)), outer: [1, 1, 1, 1, 1].map((part) => part * rim(0) * 1.12), curl: 0 };
  /** Gorro escuro em fundo cheio de galhos: o recorte não o vê, mas a pele acaba na testa, e cabeça raspada não acaba ali. */
  const unseen = (): Crown | null => {
    const rays = [-0.8, -0.5, -0.25, 0, 0.25, 0.5, 0.8].map((angle) => {
      let far = size * 0.3;
      while (far < size * 1.6 && skin(head.at(angle, far)) > 0.5) far++;
      return far / rim(0);
    });
    if (!rays.every((far) => far < 1.28)) return null;
    // Do que o recorte viu dele, em pedaços, sai o contorno; sem isso, um gorro rente.
    const seen = crownOf("hat", (spot) => hair(spot) + other(spot) > 0.35, 0.05);
    if (seen && seen.angles.at(-1)! - seen.angles[0] > 2) return { ...seen, weave: "ribs" };
    const angles = Array.from({ length: 51 }, (_, at) => (at - 25) * 0.056);
    return { kind: "hat", angles, inner: angles.map((angle) => rim(angle) * 0.96), outer: angles.map((angle) => rim(angle) * 0.96 + size * (0.07 + 0.24 * Math.cos(angle * 0.95))), curl: 0, weave: "ribs" };
  };
  /**
   * Plumas têm textura de cabelo, e o recorte as chama assim. A diferença é onde estão: muito acima da
   * testa, sem descer pelos lados, e com uma faixa clara de cabelo de verdade por baixo.
   */
  const plumed = (hair: Crown, curl: number): Crown | null => {
    if (curl < 0.57 || Math.max(-hair.angles[0], hair.angles.at(-1)!) > 1.65) return null;
    const front = hair.angles.flatMap((angle, at) => (Math.abs(angle) < 0.6 ? [at] : []));
    const high = middle(front.map((at) => hair.inner[at] / rim(hair.angles[at])));
    const below = middle(front.map((at) => tint(head.at(hair.angles[at], hair.inner[at] - size * 0.07))));
    const above = middle(front.map((at) => tint(head.at(hair.angles[at], (hair.inner[at] + hair.outer[at]) / 2))));
    return high > 1.5 && thick > 0.4 && below - above > 0.4 ? { ...hair, kind: "hat", weave: "plumes" } : null;
  };
  /** Para onde correm as linhas do tecido: para o alto, é malha canelada; de lado a lado, é pano enrolado. */
  const weaveOf = (hat: Crown): Crown["weave"] => {
    let [across, along] = [0, 0];
    hat.angles.forEach((angle, at) => {
      if (Math.abs(angle) > 1.2) return;
      for (let far = hat.inner[at] + 4; far < hat.outer[at] - 4; far++) {
        across += (tint(head.at(angle + 1 / far, far)) - tint(head.at(angle - 1 / far, far))) ** 2;
        along += (tint(head.at(angle, far + 1)) - tint(head.at(angle, far - 1))) ** 2;
      }
    });
    const thickAt = (from: number, to: number) => middle(hat.angles.flatMap((angle, at) => (Math.abs(angle) >= from && Math.abs(angle) <= to ? [(hat.outer[at] - hat.inner[at]) / size] : [])));
    told.across = across / (across + along);
    told.tall = thickAt(0, 0.35);
    told.side = thickAt(0.95, 1.25) / told.tall;
    if (told.across < 0.15) return undefined;
    return told.across > 0.42 ? "ribs" : "folds";
  };
  const reach = mane ? mane.angles.at(-1)! - mane.angles[0] : 0;
  const thick = mane ? middle(mane.angles.flatMap((angle, at) => (Math.abs(angle) < 0.45 ? [(mane.outer[at] - mane.inner[at]) / size] : []))) : 0;
  const bald = !mane || reach < 1.1 || thick < 0.07;
  const tint = reader(blur(light, width, height, 1), width, height);
  const grain = curlOf(scene);
  const curl = mane ? Math.min(1, Math.max(0, (0.62 - grain) / 0.2)) : 0;
  const crown = cover ?? (bald ? (unseen() ?? bare()) : (plumed(mane, curl) ?? mane));
  if (crown.kind === "hat") crown.weave ??= weaveOf(crown);
  crown.curl = curl;

  // Óculos: a armação aparece no recorte como um anel em volta de cada olho.
  const ring = (ids: readonly number[], out: number): Spot[] | null => {
    const eye = { x: ids.reduce((sum, at) => sum + face[at].x, 0) / ids.length, y: ids.reduce((sum, at) => sum + face[at].y, 0) / ids.length };
    const found: { angle: number; far: number }[] = [];
    for (let turn = 0; turn < 24; turn++) {
      const angle = (turn / 24) * Math.PI * 2;
      let [best, far] = [0.32, 0];
      for (let step = size * 0.07; step < size * 0.3; step += 0.7) {
        const value = other(head.from(eye, (Math.cos(angle) * step) / size, (Math.sin(angle) * step) / size));
        if (value > best) [best, far] = [value, step];
      }
      found.push({ angle, far });
    }
    const seen = found.filter(({ far }) => far);
    if (seen.length < 13) return null;
    const usual = middle(seen.map(({ far }) => far));
    const fars = found.map(({ far, angle }) => (far && far < usual * 1.7 ? far : usual * (Math.abs(Math.cos(angle)) > 0.7 ? 1.15 : 0.9)));
    const loop = calm([...fars.slice(-4), ...fars, ...fars.slice(0, 4)], 2).slice(4, 28);
    return loop.map((far, turn) => head.from(eye, (Math.cos((turn / 24) * Math.PI * 2) * far * out) / size, (Math.sin((turn / 24) * Math.PI * 2) * far) / size));
  };
  const lenses = [ring([33, 133, 159, 145], 1), ring([263, 362, 386, 374], 1)];
  const glasses = lenses[0] && lenses[1] ? ([lenses[0], lenses[1]] as [Spot[], Spot[]]) : null;

  // Barba: o quanto cada lugar é mais escuro que as maçãs do rosto e a testa do mesmo lado.
  const tone = (...ids: number[]) => middle(ids.map((at) => shade(face[at])));
  const mix = (a: number, b: number, part: number) => ({ x: face[a].x + (face[b].x - face[a].x) * part, y: face[a].y + (face[b].y - face[a].y) * part });
  const spots = (...list: Spot[]) => middle(list.map(shade));
  const clear = tone(50, 280, 101, 330, 205, 425, 151, 108, 337);
  const dark = (value: number) => Math.min(1, Math.max(0, (clear - value) / Math.max(0.12, clear) / 0.5));
  const lip = dark(spots(mix(2, 0, 0.55), mix(98, 39, 0.6), mix(327, 269, 0.6), mix(64, 40, 0.65), mix(294, 270, 0.65)));
  const chin = dark(spots(face[200], face[199], face[175], mix(17, 152, 0.45), mix(17, 152, 0.7), mix(18, 176, 0.6), mix(18, 400, 0.6)));
  const jaw = dark(spots(face[136], face[365], face[150], face[379], mix(172, 61, 0.25), mix(397, 291, 0.25), mix(149, 91, 0.3), mix(378, 321, 0.3)));
  // Pelo tem textura; sombra é lisa.
  const fine = blur(light, width, height, 1);
  const grit = reader(blur(light.map((value, at) => Math.abs(value - fine[at])), width, height, 3), width, height);
  const rough = middle([face[200], face[199], face[175], mix(17, 152, 0.7), face[136], face[365]].map(grit)) / (middle([face[50], face[280], face[101], face[330], face[151]].map(grit)) + 0.002);
  let long = 0;
  for (let far = 0; far < size * 0.9; far++) {
    if (mask(head.from(face[152], 0, -far / size)) < 0.5) break;
    long = far / size;
  }

  // Orelha: pele que passa do contorno do rosto, na altura entre o olho e o nariz.
  const ear = (edge: number, sign: number) => {
    let count = 0;
    for (const above of [-0.12, -0.04, 0.04]) for (const more of [0.03, 0.06]) count += Number(skin(head.from(face[edge], sign * more, above)) > 0.5);
    return count >= 4;
  };

  // Mechas que descem soltas dos dois lados: em cada altura, onde há cabelo ao lado do pescoço.
  const lockOf = (sign: -1 | 1): Lock | null => {
    const rows: { x: number; wide: number; down: number }[] = [];
    let miss = 0;
    for (let down = 0.3; down < 1.9 && miss < 6; down += 0.04) {
      let [sum, count] = [0, 0];
      for (let x = 0.24; x < 0.95; x += 0.01) if (hair(head.from(head.center, sign * x, -down)) > 0.4) [sum, count] = [sum + x, count + 1];
      if (count < 3) miss++;
      else {
        miss = 0;
        rows.push({ x: sum / count, wide: count / 100, down });
      }
    }
    if (rows.length * 0.04 < 0.55) return null;
    const wide = middle(rows.map((row) => row.wide));
    const xs = calm(still(rows.map(({ x }) => x), 2), 4);
    const path = rows.map(({ down }, at) => head.from(head.center, sign * xs[at], -down));
    const inside = new Set(path.flatMap((spot) => Array.from({ length: 9 }, (_, x) => Array.from({ length: 9 }, (_, y) => (Math.round(spot.y) + y - 4) * width + Math.round(spot.x) + x - 4)).flat()));
    const grain = curlOf(scene, (at) => inside.has(at));
    told[sign < 0 ? "mechaE" : "mechaD"] = wide;
    told[sign < 0 ? "graoE" : "graoD"] = grain;
    return { path, wide, plait: wide < 0.2 };
  };
  // Pescoço: anda do meio para os lados logo abaixo do queixo, até sair da pele.
  const low = head.from(face[152], 0, -0.2);
  const wide = (sign: number) => {
    let far = 0;
    for (; far < 0.62; far += 0.01) {
      const spot = head.from(low, sign * far, 0);
      if (skin(spot) + cloth(spot) * 0.4 < 0.45 && skin(spot) < 0.4 && far > 0.2) break;
    }
    return Math.min(0.46, Math.max(0.26, far));
  };
  const neck = { left: head.from(low, -wide(-1), -0.04), right: head.from(low, wide(1), -0.04) };
  const body = (spot: Spot) => cloth(spot) + skin(spot) > 0.5;
  const shoulder = (start: Spot, sign: number) => {
    const line: Spot[] = [];
    for (let x = start.x + sign * size * 0.22; x > 2 && x < width - 2; x += sign * size * 0.16) {
      let y = Math.max(0, start.y - size * 0.25);
      while (y < height - 2 && !body({ x, y })) y++;
      line.push({ x, y });
    }
    const ys = calm(still(line.map(({ y }) => y), 1), 2);
    return line.map(({ x }, at) => ({ x, y: Math.min(height - 3, Math.max(start.y + size * 0.03 * (at + 1), ys[at])) }));
  };
  return {
    crown,
    under: cover && mane && cover.kind === "hat" ? mane : null,
    glasses,
    beard: { lip, chin, rough, long },
    ears: [ear(234, -1), ear(454, 1)],
    locks: [lockOf(-1), lockOf(1)],
    neck,
    shoulders: { left: shoulder(neck.left, -1), right: shoulder(neck.right, 1) },
    told: { ...told, hat, veil, grain, reach, thick, rough, lip, chin, jaw, long, clear },
  };
}
