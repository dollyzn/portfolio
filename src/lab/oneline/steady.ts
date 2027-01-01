import type { Point } from "../senses/reader";

const LIDS = [[159, 145, 33, 133], [386, 374, 263, 362]] as const;
const OVAL = [10, 284, 454, 397, 152, 172, 234, 54];
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** O quanto os olhos estão abertos, pela altura sobre a largura. */
export const openOf = (face: readonly Point[]) => LIDS.reduce((sum, [top, low, out, into]) => sum + gap(face[top], face[low]) / (gap(face[out], face[into]) || 1), 0) / 2;

const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

/**
 * Um rosto só a partir de vários quadros seguidos: os de olho fechado saem, e cada ponto
 * fica no meio dos que sobraram. O resultado vai para o lugar em que o rosto está no último.
 */
export function steady(frames: readonly (readonly Point[])[], last: readonly Point[]): Point[] {
  const open = frames.map(openOf);
  const best = Math.max(openOf(last), ...open);
  const good = frames.filter((_, at) => open[at] > best * 0.82);
  if (!good.length) return [...last];
  const center = (face: readonly Point[]) => OVAL.reduce((sum, at) => ({ x: sum.x + face[at].x / OVAL.length, y: sum.y + face[at].y / OVAL.length }), { x: 0, y: 0 });
  const goal = center(last);
  const moves = good.map((face) => {
    const from = center(face);
    return { x: goal.x - from.x, y: goal.y - from.y };
  });
  return last.map((_, at) => ({
    x: middle(good.map((face, which) => face[at].x + moves[which].x)),
    y: middle(good.map((face, which) => face[at].y + moves[which].y)),
    z: middle(good.map((face) => face[at].z ?? 0)),
  }));
}

/** A distância focal de uma câmera de celular ou notebook, em lados maiores da imagem. */
const LENS = 0.95;

/** De perto, a câmera aumenta o que está na frente: o nariz cresce. Isto devolve o rosto como se visto de mais longe. */
export function unlens(face: readonly Point[], width: number, height: number): Point[] {
  const reach = (LENS * Math.max(width, height)) / width;
  const rim = OVAL.reduce((sum, at) => sum + (face[at].z ?? 0), 0) / OVAL.length;
  const middle = { x: (face[234].x + face[454].x) / 2, y: (face[10].y + face[152].y) / 2 };
  return face.map(({ x, y, z = 0 }) => {
    const size = 1 + Math.max(-0.25, Math.min(0.1, (z - rim) / reach)) * 0.85;
    return { x: middle.x + (x - middle.x) * size, y: middle.y + (y - middle.y) * size, z };
  });
}

export type Advice = "near" | "far" | "dark" | "side" | "ready";
/** O que dizer para a foto sair boa. `light` é o claro médio de cada metade do rosto, de 0 a 1. */
export function adviceOf(face: readonly Point[], light: readonly [number, number] | null): Advice {
  const tall = gap(face[10], face[152]);
  if (tall > 0.66) return "near";
  if (tall < 0.24) return "far";
  if (!light) return "ready";
  if (Math.max(...light) < 0.2) return "dark";
  if (Math.abs(light[0] - light[1]) > 0.3) return "side";
  return "ready";
}
