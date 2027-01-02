import type { Picture } from "./sheet.ts";

export type Spot = [x: number, y: number];
/** Leva um ponto do papel, de 0 a 1 em cada lado, para a imagem. */
export type Lens = (u: number, v: number) => Spot;

/** A perspectiva que leva o quadrado de lado 1 aos quatro cantos. */
export function lensOf([a, b, c, d]: readonly Spot[]) {
  const [dx1, dx2, dx3] = [b[0] - c[0], d[0] - c[0], a[0] - b[0] + c[0] - d[0]];
  const [dy1, dy2, dy3] = [b[1] - c[1], d[1] - c[1], a[1] - b[1] + c[1] - d[1]];
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  const table = [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1], g, h, 1];
  const at: Lens = (u, v) => {
    const deep = g * u + h * v + 1;
    return [(table[0] * u + table[1] * v + table[2]) / deep, (table[3] * u + table[4] * v + table[5]) / deep];
  };
  return { table, at };
}

export type Pose = { /** Em alturas da imagem. */ focal: number; /** Largura da folha para a altura dela. */ ratio: number; /** Onde ficam os quatro cantos no espaço, com a câmera na origem, olhando para -z. A folha tem altura 1. */ corners: [number, number, number][] };

/**
 * Onde a folha está no espaço, a partir dos quatro cantos dela na imagem. Serve para o
 * desenho se levantar do papel de verdade, no ângulo em que a pessoa segura o celular.
 */
export function poseOf(corners: readonly Spot[], width: number, height: number): Pose {
  const { table: m } = lensOf(corners.map(([x, y]) => [(x - width / 2) / height, (y - height / 2) / height] as Spot));
  const [one, two, move] = [0, 1, 2].map((side) => [m[side], m[side + 3], m[side + 6]]);
  // As duas beiradas da folha são perpendiculares: isso diz a lente. De frente não dá para saber, e vale uma comum.
  const square = -(one[0] * two[0] + one[1] * two[1]) / (one[2] * two[2]);
  const guess = Math.sqrt(square);
  const focal = Number.isFinite(guess) && guess > 0.6 && guess < 2.4 ? guess : 1.15;
  const real = ([x, y, z]: number[]) => [x / focal, y / focal, z] as const;
  const [a, b, t] = [real(one), real(two), real(move)];
  const size = Math.hypot(...b);
  const ratio = Math.min(2.4, Math.max(0.42, Math.hypot(...a) / size));
  const spot = (u: number, v: number): [number, number, number] => [(a[0] * u + b[0] * v + t[0]) / size, -(a[1] * u + b[1] * v + t[1]) / size, -(a[2] * u + b[2] * v + t[2]) / size];
  return { focal, ratio, corners: [spot(0, 0), spot(1, 0), spot(1, 1), spot(0, 1)] };
}

/** A folha vista de frente, sem a perspectiva. */
export function flatten({ data, width, height }: Picture, corners: readonly Spot[], ratio: number, tall: number): Picture {
  const { at } = lensOf(corners);
  const fit = Math.min(1, tall / Math.max(tall, tall * ratio));
  const [w, h] = [Math.max(16, Math.round(tall * ratio * fit)), Math.max(16, Math.round(tall * fit))];
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [u, v] = at((x + 0.5) / w, (y + 0.5) / h);
      const [fx, fy] = [Math.min(width - 1.001, Math.max(0, u - 0.5)), Math.min(height - 1.001, Math.max(0, v - 0.5))];
      const [ix, iy] = [fx | 0, fy | 0];
      const [px, py] = [fx - ix, fy - iy];
      const from = (iy * width + ix) * 4;
      const to = (y * w + x) * 4;
      for (let side = 0; side < 3; side++) out[to + side] = (data[from + side] * (1 - px) + data[from + 4 + side] * px) * (1 - py) + (data[from + width * 4 + side] * (1 - px) + data[from + width * 4 + 4 + side] * px) * py;
      out[to + 3] = 255;
    }
  return { data: out, width: w, height: h };
}
