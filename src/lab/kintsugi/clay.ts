import { dice, type Point, type Sheet } from "./fracture.ts";

/** A forma de um vaso: o perfil dele, do pé à boca, e o que se sabe de cada ponto da parede. */
export type Clay = Sheet & {
  /** A altura em pé e o raio maior. */
  high: number;
  wide: number;
  /** A altura da folha onde o vaso é mais largo: é ali que ele bate. */
  belly: number;
  /** O raio no pé. */
  ring: number;
  /** Um ponto da parede. `deep` vai de 0, por fora, a 1, por dentro. */
  at(point: Point, deep?: number): { x: number; y: number; z: number };
  normal(point: Point): { x: number; y: number; z: number };
};

/** Perfis em pares de raio e altura, do pé à boca. */
const SHAPES: readonly (readonly (readonly [number, number])[])[] = [
  // Lua: quase uma bola, de boca curta.
  [[0.46, 0], [0.5, 0.1], [0.9, 0.5], [1.06, 1.02], [0.94, 1.56], [0.56, 1.92], [0.5, 2.04], [0.56, 2.16]],
  // Garrafa de gargalo fino.
  [[0.5, 0], [0.54, 0.1], [0.88, 0.48], [0.94, 0.94], [0.68, 1.4], [0.34, 1.78], [0.27, 2.14], [0.34, 2.42], [0.46, 2.54]],
  // Ombro alto.
  [[0.44, 0], [0.45, 0.1], [0.58, 0.6], [0.86, 1.3], [0.96, 1.72], [0.78, 2.06], [0.44, 2.22], [0.42, 2.32], [0.5, 2.42]],
  // Tigela funda, aberta.
  [[0.44, 0], [0.47, 0.13], [0.82, 0.32], [1.12, 0.78], [1.2, 1.26], [1.17, 1.62]],
  // Sino, que se abre na boca.
  [[0.52, 0], [0.56, 0.1], [0.86, 0.42], [0.9, 0.86], [0.66, 1.3], [0.56, 1.66], [0.68, 2.02], [0.94, 2.26]],
];
export const THICK = 0.085;

export function shapeOf(seed: number): Clay {
  const random = dice(seed * 7 + 3);
  const kind = SHAPES[seed % SHAPES.length];
  // Nenhum oleiro faz dois iguais.
  const [fat, tall] = [0.94 + random() * 0.12, 0.95 + random() * 0.1];
  const knots = kind.map(([r, h], at) => [r * fat * (at ? 1 + (random() - 0.5) * 0.05 : 1), h * tall] as const);
  const curve: (readonly [number, number])[] = [];
  const spline = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3);
  for (let at = 0; at < knots.length - 1; at++) {
    const [a, b, c, d] = [knots[Math.max(0, at - 1)], knots[at], knots[at + 1], knots[Math.min(knots.length - 1, at + 2)]];
    for (let step = 0; step < 24; step++) curve.push([spline(a[0], b[0], c[0], d[0], step / 24), spline(a[1], b[1], c[1], d[1], step / 24)]);
  }
  curve.push(knots[knots.length - 1]);
  const along = [0];
  for (let at = 1; at < curve.length; at++) along.push(along[at - 1] + Math.hypot(curve[at][0] - curve[at - 1][0], curve[at][1] - curve[at - 1][1]));
  const length = along[along.length - 1];
  const wide = Math.max(...curve.map(([r]) => r));
  const around = Math.PI * 2 * wide * 0.86;
  const spot = (y: number) => {
    const to = Math.min(length, Math.max(0, y));
    let [low, high] = [0, along.length - 1];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (along[middle] <= to) low = middle;
      else high = middle;
    }
    const part = (to - along[low]) / (along[high] - along[low] || 1);
    return { r: curve[low][0] + (curve[high][0] - curve[low][0]) * part, h: curve[low][1] + (curve[high][1] - curve[low][1]) * part };
  };
  const slope = (y: number) => {
    const [a, b] = [spot(y - 0.03), spot(y + 0.03)];
    const size = Math.hypot(b.r - a.r, b.h - a.h) || 1;
    return { out: (b.h - a.h) / size, up: -(b.r - a.r) / size };
  };
  return {
    around,
    tall: length,
    foot: length * (kind.length === 6 ? 0.2 : 0.17),
    high: knots[knots.length - 1][1],
    wide,
    ring: knots[0][0],
    belly: along[curve.findIndex(([r]) => r === wide)],
    at([x, y], deep = 0) {
      const { r, h } = spot(y);
      const { out, up } = slope(y);
      // A beirada da boca é mais fina que a parede.
      const thick = THICK * deep * (1 - 0.45 * Math.max(0, 1 - (length - y) / 0.2));
      const [turn, far] = [(x / around) * Math.PI * 2, Math.max(0.02, r - out * thick)];
      return { x: Math.sin(turn) * far, y: h - up * thick, z: Math.cos(turn) * far };
    },
    normal([x, y]) {
      const { out, up } = slope(y);
      const turn = (x / around) * Math.PI * 2;
      return { x: Math.sin(turn) * out, y: up, z: Math.cos(turn) * out };
    },
  };
}
