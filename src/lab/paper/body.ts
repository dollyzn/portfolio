import { castOf, type Bones, type Limb } from "./bones.ts";
import type { Gait } from "./kind.ts";

/** Quantas casas tem a malha do papel, em cada lado. */
export const MESH = 22;
const TAU = Math.PI * 2;
const smooth = (value: number) => {
  const part = Math.min(1, Math.max(0, value));
  return part * part * (3 - 2 * part);
};

/** O que o corpo está fazendo agora. */
export type Motion = {
  /** Em passos: um inteiro por batida do pé. */
  beat: number;
  /** De 0, parado, a 1, com pressa. */
  pace: number;
  /** De 0, deitado na folha, a 1, em pé. */
  risen: number;
  /** Até que ângulo ele se levanta da folha. Visto bem de cima, ficar em pé seria sumir de vista. */
  stand?: number;
  /** Maior que 1 estica, menor que 1 achata. */
  stretch: number;
  /** Quanto ele pende para o lado, em radianos: pendurado no dedo, ou rolando. */
  lean: number;
  /** De 0 a 1, o susto ou a alegria: as pontas se abrem. */
  joy: number;
};
type Spot = { x: number; y: number; limb: number; along: number };

/** O corpo de papel: uma malha presa aos ossos. Altura 1, com o pé no zero e o meio em x = 0. */
export function createBody(bones: Bones, ratio: number, gait: Gait) {
  const { owner, along, grid, foot, middle, round } = bones;
  const limbs = castOf(bones, gait);
  const spots: Spot[] = [];
  /** O quadradinho de dentro mais perto: a margem de papel acompanha a parte em que está colada. */
  const near = (u: number, v: number) => {
    const [cx, cy] = [Math.min(grid.w - 1, (u * grid.w) | 0), Math.min(grid.h - 1, (v * grid.h) | 0)];
    for (let reach = 0; reach < 6; reach++)
      for (let dy = -reach; dy <= reach; dy++)
        for (let dx = -reach; dx <= reach; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== reach) continue;
          const [x, y] = [cx + dx, cy + dy];
          if (x >= 0 && y >= 0 && x < grid.w && y < grid.h && owner[y * grid.w + x]) return y * grid.w + x;
        }
    return cy * grid.w + cx;
  };
  for (let row = 0; row <= MESH; row++)
    for (let column = 0; column <= MESH; column++) {
      const [u, v] = [column / MESH, row / MESH];
      const at = near(u, v);
      spots.push({ x: (u - 0.5) * ratio, y: foot - v, limb: owner[at], along: along[at] });
    }
  const place = ([u, v]: [number, number]) => [(u - 0.5) * ratio, foot - v] as const;
  const legs = limbs.filter(({ role }) => role === "leg").sort((a, b) => a.root[0] - b.root[0]);
  // Uma borboleta vista de cima abre e fecha; um passarinho de lado bate a asa para cima e para baixo.
  const wings = limbs.filter(({ role }) => role === "wing");
  const sides = wings.filter(({ root, tip }) => (tip[0] - root[0]) * (root[0] - middle[0]) > 0);
  const book = gait === "fly" && (!wings.length || (sides.length > 1 && new Set(sides.map(({ root }) => Math.sign(root[0] - middle[0]))).size > 1));
  const joints = limbs.map((limb: Limb) => {
    const [[rx, ry], [tx, ty]] = [place(limb.root), place(limb.tip)];
    // As pernas vizinhas vão em contratempo.
    const order = legs.indexOf(limb);
    return { ...limb, rx, ry, side: Math.sign(tx - rx) || 1, up: Math.sign(ty - ry) || 1, off: order >= 0 ? (order % 2) * 0.5 + (legs.length > 3 && order >= legs.length / 2 ? 0.25 : 0) : (limb.root[0] * 7.3) % 1 };
  });
  const [midX, midY] = place(middle);
  const top = foot;
  const fold = book ? midX : 0;
  const wide = ratio / 2;

  /** O giro de cada parte neste instante, em radianos. */
  const turnOf = (joint: (typeof joints)[number], { beat, pace, joy }: Motion) => {
    const wave = Math.sin((beat * 0.5 + joint.off) * TAU);
    const slow = Math.sin((beat * 0.25 + joint.off) * TAU);
    if (joint.role === "leg") return gait === "walk" || gait === "crawl" ? wave * (0.1 + pace * 0.5) * (joint.size > 0.14 ? 0.55 : 1) : slow * (gait === "swim" ? 0.3 : 0.14) + joy * joint.side * 0.3;
    if (joint.role === "wing") return gait === "fly" && !book ? joint.side * joint.up * Math.sin(beat * TAU) * (0.28 + pace * 0.3) : slow * 0.1 + joint.side * joy * 0.35;
    if (joint.role === "tail") return Math.sin((beat * 0.5 + 0.2) * TAU) * (0.12 + pace * 0.16 + joy * 0.2);
    return slow * (0.07 + pace * 0.1) + joint.side * joint.up * joy * 0.45;
  };

  /** Escreve em `out` onde fica cada ponto do papel: x para o lado, y para cima e z para quem olha. */
  const pose = (out: Float32Array, motion: Motion) => {
    const { beat, pace, risen, stand = Math.PI / 2, stretch, lean, joy } = motion;
    const turns = joints.map((joint) => turnOf(joint, motion));
    const wide2 = 1 / Math.sqrt(Math.max(0.2, stretch));
    const [c, s] = [Math.cos(lean), Math.sin(lean)];
    const open = book ? 0.5 + 0.5 * Math.sin(beat * TAU) : 0;
    const shut = (0.12 + open * 0.95) * (0.45 + pace * 0.55);
    spots.forEach(({ x: fromX, y: fromY, limb, along: far }, at) => {
      let [x, y, z] = [fromX, fromY, 0];
      if (limb) {
        const joint = joints[limb - 1];
        // Só perto da junta ele dobra: o resto da perna vai inteiro.
        const angle = turns[limb - 1] * smooth(far / 0.35);
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const [dx, dy] = [x - joint.rx, y - joint.ry];
        [x, y] = [joint.rx + dx * cos - dy * sin, joint.ry + dx * sin + dy * cos];
        // O joelho: o pé que vai para a frente sai do chão.
        if (joint.role === "leg" && gait === "walk") y += Math.max(0, Math.cos((beat * 0.5 + joint.off) * TAU)) * 0.07 * pace * far;
        z += Math.sin((beat * 0.5 + joint.off) * TAU) * 0.05 * far * (joint.role === "leg" ? 1 : 0.6);
      }
      if (book) {
        // O livro: as duas metades se levantam pela dobra do meio.
        const away = Math.abs(x - fold);
        const angle = shut * smooth(away / 0.12);
        x = fold + Math.sign(x - fold) * away * Math.cos(angle);
        z += away * Math.sin(angle);
      }
      if (gait === "swim") {
        const part = (x + wide) / (2 * wide);
        const wave = Math.sin((beat * 0.5 - part * 0.9) * TAU);
        const loose = 0.35 + 0.65 * Math.abs(part - 0.62) * 1.6;
        y += wave * 0.045 * loose * (0.5 + pace);
        z += Math.cos((beat * 0.5 - part * 0.9) * TAU) * 0.1 * loose * (0.5 + pace);
      }
      if (gait === "crawl") {
        const part = (x + wide) / (2 * wide);
        y += Math.max(0, Math.sin((beat * 0.5 - part) * TAU)) * 0.16 * (0.25 + pace) * Math.min(1, ratio) * (0.4 + 0.6 * smooth(1 - Math.abs(y) / top));
        x += Math.cos((beat * 0.5 - part) * TAU) * 0.05 * wide * (0.25 + pace);
      }
      // Respira: um pouco maior em cima, um pouco mais fino no meio.
      const breath = 1 + Math.sin(beat * 0.25 * TAU) * 0.014 * (1 - pace);
      y *= stretch * breath;
      x = midX + (x - midX) * wide2;
      // O papel nunca é bem reto.
      z += Math.sin(x * 5.2 + beat * 0.6) * 0.012 * (y / top) + joy * 0.03 * Math.sin(beat * TAU * 2 + y * 6);
      if (lean) {
        const pivot = gait === "roll" ? midY : 0;
        const [dx, dy] = [x - midX, y - pivot];
        [x, y] = [midX + dx * c - dy * s, pivot + dx * s + dy * c];
      }
      const to = at * 3;
      [out[to], out[to + 1], out[to + 2]] = [x, y, z];
    });
    if (risen >= 1 && stand > 1.55) return;
    // O descolar: a ponta de cima sai primeiro, e o papel se curva até o pé, que solta por último.
    const rows = 40;
    const steps = new Float32Array((rows + 1) * 3);
    let [up, back] = [0, 0];
    for (let row = 0; row <= rows; row++) {
      const part = row / rows;
      const angle = smooth(risen * 2.1 - (1 - part) * 1.1) * stand * (1 + 0.5 * Math.sin(Math.min(1, risen * 1.05) * Math.PI) * part);
      steps.set([up, back, angle], row * 3);
      up += Math.sin(angle) / rows;
      back += Math.cos(angle) / rows;
    }
    for (let at = 0; at < spots.length; at++) {
      const to = at * 3;
      const from = Math.min(rows - 0.001, Math.max(0, (out[to + 1] / top) * rows));
      const [row, rest] = [from | 0, from % 1];
      const read = (side: number) => steps[row * 3 + side] * (1 - rest) + steps[row * 3 + 3 + side] * rest;
      const angle = read(2);
      const z = out[to + 2] * risen;
      // Abaixo do pé, o que sobra da margem continua na folha.
      const under = Math.min(0, out[to + 1]);
      out[to + 1] = Math.max(0.002 + at * 1e-6, read(0) * top + Math.cos(angle) * z);
      out[to + 2] = -read(1) * top - under + Math.sin(angle) * z;
    }
  };
  return { pose, limbs, legs: legs.length, book, /** Onde está o meio do corpo. */ middle: [midX, midY] as const, top, round, joints };
}
export type Body = ReturnType<typeof createBody>;
