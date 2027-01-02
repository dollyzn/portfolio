import { GAITS, type Gait } from "./kind.ts";
import { farFrom, islands } from "./sheet.ts";

/** Uma parte que se mexe sozinha: por onde ela se prende e até onde vai. Tudo de 0 a 1 na caixa do desenho. */
export type Limb = { root: [number, number]; tip: [number, number]; /** Largura média. */ wide: number; size: number; role: "leg" | "wing" | "tail" | "arm" };
export type Bones = {
  limbs: Limb[];
  /** De quem é cada quadradinho: 0 é o tronco, e os outros, o número da parte. */
  owner: Uint8Array;
  /** O quanto cada quadradinho já está longe da junta, de 0 a 1. */
  along: Float32Array;
  grid: { w: number; h: number };
  middle: [number, number];
  /** Para que lado ele olha: 1 é a direita. */
  face: 1 | -1;
  /** De 0 a 1, o quanto o contorno lembra um círculo. */
  round: number;
  /** Onde ele encosta no chão. */
  foot: number;
};

const SIDE = 88;

/**
 * As partes do bicho, tiradas só da silhueta: o tronco é onde ela é gorda, e o que sobra para
 * fora dele, comprido ou chato, é perna, asa, cauda ou braço, conforme o lugar.
 */
export function bonesOf(body: ArrayLike<number>, width: number, height: number, ink?: ArrayLike<number>): Bones {
  const scale = SIDE / Math.max(width, height);
  const [w, h] = [Math.max(8, Math.round(width * scale)), Math.max(8, Math.round(height * scale))];
  const mask = new Uint8Array(w * h);
  const dark = new Float32Array(w * h);
  // Desenho pequeno cresce e desenho grande encolhe: cada ponto de um acha o seu no outro, sem deixar furo.
  const [tall, wide] = [Math.max(h, height), Math.max(w, width)];
  const share = (w * h) / (tall * wide);
  for (let y = 0; y < tall; y++)
    for (let x = 0; x < wide; x++) {
      const from = ((y * height) / tall | 0) * width + ((x * width) / wide | 0);
      const to = ((y * h) / tall | 0) * w + ((x * w) / wide | 0);
      if (body[from]) mask[to] = 1;
      if (ink?.[from]) dark[to] += share;
    }
  const deep = farFrom(mask, w, h, 0);
  // Na beirada da imagem também acaba.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) deep[y * w + x] = Math.min(deep[y * w + x], x + 1, y + 1, w - x, h - y);
  const most = deep.reduce((old, one) => Math.max(old, one), 0);
  let [area, mx, my] = [0, 0, 0];
  let [left, right, top, bottom] = [w, 0, h, 0];
  mask.forEach((one, at) => {
    if (!one) return;
    const [x, y] = [at % w, (at / w) | 0];
    [area, mx, my] = [area + 1, mx + x, my + y];
    [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  });
  const middle: [number, number] = [mx / area, my / area];
  const [spanX, spanY] = [right - left + 1, bottom - top + 1];

  // O tronco é o que sobra quando um disco de meia grossura passeia por dentro.
  const disc = Math.max(1.4, most * 0.52);
  const seeds = Uint8Array.from(deep, (gap) => Number(gap >= disc));
  const grow = farFrom(seeds, w, h);
  const core = Uint8Array.from(mask, (one, at) => Number(one && grow[at] <= disc + 0.8));
  const cores = islands(core, w, h);
  const main = cores.all.reduce((old, { size }, at) => (size > (cores.all[old]?.size ?? 0) ? at : old), 0) + 1;
  for (let at = 0; at < core.length; at++) if (core[at] && cores.names[at] !== main && cores.all[cores.names[at] - 1].size < cores.all[main - 1].size * 0.3) core[at] = 0;

  const owner = new Uint8Array(w * h);
  const along = new Float32Array(w * h);
  const rest = Uint8Array.from(mask, (one, at) => Number(one && !core[at]));
  const { names, all } = islands(rest, w, h);
  const limbs: Limb[] = [];
  all.forEach(({ size, box }, one) => {
    if (size < Math.max(5, area * 0.006) || limbs.length > 30) return;
    // A caminhada a partir da junta, em camadas: onde ela se divide, nasce outra parte.
    const far = new Int32Array(w * h).fill(-1);
    let ring: number[] = [];
    for (let y = box.y; y < box.y + box.h; y++)
      for (let x = box.x; x < box.x + box.w; x++) {
        const at = y * w + x;
        if (names[at] !== one + 1) continue;
        const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && core[(y + dy) * w + x + dx]);
        if (near) far[at] = ring.push(at) && 0;
      }
    if (!ring.length) {
      // Uma parte solta do tronco: pendura pelo ponto mais perto do meio.
      let [least, pick] = [Infinity, -1];
      names.forEach((name, at) => {
        if (name !== one + 1) return;
        const gap = Math.hypot((at % w) - middle[0], ((at / w) | 0) - middle[1]);
        if (gap < least) [least, pick] = [gap, at];
      });
      far[pick] = 0;
      ring = [pick];
    }
    const order: number[] = [...ring];
    for (let head = 0; head < order.length; head++) {
      const at = order[head];
      const x = at % w;
      for (const next of [x ? at - 1 : -1, x < w - 1 ? at + 1 : -1, at - w, at + w]) if (next >= 0 && next < far.length && names[next] === one + 1 && far[next] < 0) {
          far[next] = far[at] + 1;
          order.push(next);
        }
    }
    const reach = far[order.at(-1)!];
    if (reach < Math.max(3, most * 0.35)) return;
    // Pontas: pontos sem ninguém mais longe por perto.
    const tips: number[] = [];
    for (const at of order.toReversed()) {
      if (far[at] < reach * 0.45) break;
      const [x, y] = [at % w, (at / w) | 0];
      if (tips.every((tip) => Math.hypot((tip % w) - x, ((tip / w) | 0) - y) > Math.max(6, SIDE * 0.11)) && peak(far, names, one + 1, at, w, h)) tips.push(at);
      if (tips.length > 7) break;
    }
    if (!tips.length) tips.push(order.at(-1)!);
    // Cada ponto é da ponta a que leva: volta da ponta à junta, e quem foi pisado duas vezes é o pedaço comum.
    const mine = new Map<number, number>();
    const fork = new Map<number, number>();
    const own = new Int32Array(w * h);
    tips.forEach((tip, index) => {
      let at = tip;
      while (far[at] > 0) {
        if (own[at]) {
          fork.set(index, far[at]);
          fork.set(own[at] - 1, Math.max(fork.get(own[at] - 1) ?? 0, far[at]));
          break;
        }
        own[at] = index + 1;
        const x = at % w;
        at = [x ? at - 1 : -1, x < w - 1 ? at + 1 : -1, at - w, at + w].find((next) => next >= 0 && next < far.length && names[next] === one + 1 && far[next] === far[at] - 1) ?? at;
        if (far[at] === 0) break;
      }
      mine.set(index, tip);
    });
    // Espalha o dono pelos vizinhos.
    const queue = [...own.keys()].filter((at) => own[at]);
    for (let head = 0; head < queue.length; head++) {
      const at = queue[head];
      const x = at % w;
      for (const next of [x ? at - 1 : -1, x < w - 1 ? at + 1 : -1, at - w, at + w]) if (next >= 0 && next < own.length && names[next] === one + 1 && !own[next]) {
          own[next] = own[at];
          queue.push(next);
        }
    }
    tips.forEach((tip, index) => {
      const from = fork.get(index) ?? 0;
      const length = Math.max(1, far[tip] - from);
      let [count, rx, ry, roots] = [0, 0, 0, 0];
      order.forEach((at) => {
        if (own[at] !== index + 1) return;
        if (far[at] >= from) count++;
        if (Math.abs(far[at] - from) <= 1) [rx, ry, roots] = [rx + (at % w), ry + ((at / w) | 0), roots + 1];
      });
      if (length < Math.max(3, most * 0.3) || !roots) return;
      const [root, end] = [[rx / roots, ry / roots] as const, [tip % w, (tip / w) | 0] as const];
      const id = limbs.length + 1;
      order.forEach((at) => {
        if (own[at] !== index + 1 || far[at] < from) return;
        owner[at] = id;
        along[at] = Math.min(1, (far[at] - from) / length);
      });
      limbs.push({ root: [(root[0] + 0.5) / w, (root[1] + 0.5) / h], tip: [(end[0] + 0.5) / w, (end[1] + 0.5) / h], wide: count / length / SIDE, size: count / area, role: "arm" });
    });
  });

  // Perna curta e grossa não escapa do tronco: aparece como vão entre os pés, na parte de baixo.
  const cut = Math.round(bottom - spanY * 0.13);
  const feet: [from: number, to: number][] = [];
  for (let x = left, from = -1; x <= right + 1; x++) {
    const on = x <= right && mask[cut * w + x] === 1;
    if (on && from < 0) from = x;
    if (on || from < 0) continue;
    feet.push([from, x - 1]);
    from = -1;
  }
  const slim = feet.filter(([from, to]) => to - from < spanX * 0.34 && to - from > 1);
  if (feet.length > 1)
    for (const [from, to] of slim) {
      if (limbs.length > 30) break;
      const row = (y: number): [number, number] | null => {
        let [a, b] = [-1, -1];
        for (let x = Math.max(0, from - 2); x <= Math.min(w - 1, to + 2); x++) if (mask[y * w + x]) [a, b] = [a < 0 ? x : a, x];
        if (a < 0) return null;
        while (a > 0 && mask[y * w + a - 1]) a--;
        while (b < w - 1 && mask[y * w + b + 1]) b++;
        return [a, b];
      };
      // Sobe até o pé virar barriga.
      let hip = cut;
      while (hip > top && bottom - hip < spanY * 0.36) {
        const next = row(hip - 1);
        if (!next || next[1] - next[0] > Math.max((to - from) * 1.9, 4)) break;
        hip--;
      }
      const spots: number[] = [];
      for (let y = hip; y <= bottom; y++) {
        const next = row(y);
        if (next && next[1] - next[0] <= Math.max((to - from) * 2.4, 5)) for (let x = next[0]; x <= next[1]; x++) if (mask[y * w + x]) spots.push(y * w + x);
      }
      if (bottom - hip < 3 || spots.filter((at) => owner[at]).length > spots.length * 0.3) continue;
      const id = limbs.length + 1;
      for (const at of spots) if (!owner[at]) [owner[at], along[at]] = [id, (((at / w) | 0) - hip) / (bottom - hip)];
      limbs.push({ root: [((from + to) / 2 + 0.5) / w, (hip + 0.5) / h], tip: [((from + to) / 2 + 0.5) / w, (bottom + 0.5) / h], wide: (to - from) / SIDE, size: spots.length / area, role: "leg" });
    }

  const [cx, cy] = [(middle[0] + 0.5) / w, (middle[1] + 0.5) / h];
  const [low, high, broad] = [(bottom + 1) / h, spanY / h, spanX / w];
  for (const limb of limbs) {
    if (limb.role === "leg") continue;
    const [dx, dy] = [(limb.tip[0] - limb.root[0]) * w, (limb.tip[1] - limb.root[1]) * h];
    const down = limb.tip[1] > low - high * 0.2;
    const length = Math.hypot(dx, dy) / SIDE;
    if (down && dy > Math.abs(dx) * 0.55 && limb.wide < (broad * w) / SIDE * 0.42) limb.role = "leg";
    else if (limb.size > 0.05 && limb.wide > length * 0.3 && limb.root[1] < low - high * 0.25) limb.role = "wing";
    else if (Math.abs(limb.tip[0] - cx) > broad * 0.34) limb.role = "tail";
  }
  // Só um lado tem cauda: a mais comprida das pontas laterais, longe da cabeça.
  const sides = limbs.filter(({ role }) => role === "tail").sort((a, b) => Math.hypot(b.tip[0] - b.root[0], b.tip[1] - b.root[1]) - Math.hypot(a.tip[0] - a.root[0], a.tip[1] - a.root[1]));
  sides.slice(1).forEach((limb) => (limb.role = "arm"));

  // A cabeça costuma ter mais tinta, mais altura e mais massa. A cauda é fina.
  let [pull, heavy] = [0, 0];
  const ends = [0, 0];
  for (let x = left; x <= right; x++)
    for (let y = top; y <= bottom; y++) {
      const at = y * w + x;
      if (!mask[at]) continue;
      const side = (x - (left + right) / 2) / (spanX / 2);
      pull += side * dark[at] * deep[at];
      heavy += dark[at] * deep[at];
      if (Math.abs(side) > 0.45) ends[side > 0 ? 1 : 0] += deep[at] * (1 + 0.6 * (1 - (y - top) / spanY));
    }
  // A ponta lateral mais comprida, seja fina ou gorda, é a cauda, e a cabeça fica do outro lado. Com uma de cada lado, são asas: não dizem nada.
  const reach = (limb?: Limb) => (limb ? Math.hypot((limb.tip[0] - limb.root[0]) * w, (limb.tip[1] - limb.root[1]) * h) : 0);
  const lateral = limbs.filter(({ role, tip }) => role !== "leg" && Math.abs(tip[0] - cx) > broad * 0.34).sort((a, b) => reach(b) - reach(a));
  const against = lateral.find(({ tip }) => (tip[0] - cx) * (lateral[0].tip[0] - cx) < 0);
  const tail = reach(against) < reach(lateral[0]) * 0.75 ? lateral[0] : undefined;
  const votes = (heavy ? pull / heavy : 0) * 1.6 + (ends[1] - ends[0]) / (ends[0] + ends[1] + 1) + (tail ? Math.sign(cx - tail.tip[0]) * 0.35 : 0);
  const edge = mask.reduce((sum, one, at) => sum + Number(one && deep[at] <= 1), 0);
  return { limbs, owner, along, grid: { w, h }, middle: [cx, cy], face: votes >= 0 ? 1 : -1, round: Math.min(1, ((4 * Math.PI * area) / (edge * 1.08) ** 2) * Math.min(1, Math.min(spanX, spanY) / Math.max(spanX, spanY) + 0.05)), foot: low };
}

/**
 * O papel de cada parte depende de como o bicho vive. A silhueta sozinha confunde cauda grossa com
 * asa, e as duas pontas do rabo do peixe com pernas; sabendo o jeito dele, dá para acertar.
 */
export function castOf({ limbs: raw, middle, face }: Bones, gait: Gait): Limb[] {
  const behind = ({ tip }: Limb) => (middle[0] - tip[0]) * face;
  // A orelha ou o bico, do lado da cabeça, não é cauda.
  const limbs = raw.map((limb): Limb => (limb.role === "tail" && behind(limb) < 0 ? { ...limb, role: "arm" } : limb));
  const wings = limbs.filter(({ role }) => role === "wing");
  if (gait === "fly") {
    // Vista de cima, com uma asa de cada lado, já está certo. De lado, a asa é a que sobe, e a de trás é cauda.
    const sides = new Set(wings.map(({ tip }) => Math.sign(tip[0] - middle[0]))).size;
    const raised = limbs.filter((limb) => limb.role !== "leg" && limb.tip[1] < middle[1] - 0.2 && limb.tip[1] < limb.root[1] && limb.size > 0.02 && behind(limb) > -0.05);
    if (sides > 1 || !raised.length) return limbs;
    return limbs.map((limb) => (raised.includes(limb) ? { ...limb, role: "wing" } : limb.role === "wing" && behind(limb) > 0.25 ? { ...limb, role: "tail" } : limb));
  }
  return limbs.map((limb) => (behind(limb) > 0.25 && ((limb.role === "wing" && wings.length === 1) || (gait === "swim" && (limb.role === "wing" || limb.role === "leg"))) ? { ...limb, role: "tail" } : limb));
}

function peak(far: Int32Array, names: Int32Array, name: number, at: number, w: number, h: number) {
  const [x, y] = [at % w, (at / w) | 0];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h && names[(y + dy) * w + x + dx] === name && far[(y + dy) * w + x + dx] > far[at]) return false;
  return true;
}

/**
 * O jeito de se mover. A rede dá o palpite, e o corpo confirma: perna comprida embaixo anda,
 * e o que é redondo rola. Sem certeza, ele pula, que todo desenho sabe.
 */
export function gaitOf(chances: ArrayLike<number>, { limbs, round }: Bones): Gait {
  const score = Object.fromEntries(GAITS.map((gait, at) => [gait, chances[at] ?? 0])) as Record<Gait, number>;
  // As duas pontas de uma cauda de peixe saem do mesmo lugar: não são duas pernas.
  const hips = limbs.filter(({ role }) => role === "leg").map(({ root }) => root[0]).sort((a, b) => a - b);
  const legs = hips.filter((hip, at) => !at || hip - hips[at - 1] > 0.05).length * Number(hips.length < 2 || hips.at(-1)! - hips[0] > 0.16) || Math.min(1, hips.length);
  const wings = limbs.filter(({ role }) => role === "wing").length;
  score.walk *= legs > 1 ? 1.5 : legs ? 0.9 : 0.35;
  score.fly *= wings > 1 ? 1.35 : 1;
  score.swim *= legs > 2 ? 0.45 : 1;
  score.crawl *= legs > 2 ? 0.5 : 1;
  const best = (["walk", "fly", "swim", "crawl", "hop"] as const).reduce((old, one) => (score[one] > score[old] ? one : old));
  return best === "hop" && round > 0.72 && legs < 2 ? "roll" : best;
}
