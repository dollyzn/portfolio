import { blur } from "./weigh.ts";

/** Um traço: x, y, x, y, com um ponto por passo. */
export type Stroke = Float32Array;

/** Para onde corre a imagem em cada ponto: ao longo do fio de cabelo, da borda do rosto, da dobra da roupa. */
export function flowOf(light: Float32Array, width: number, height: number) {
  const soft = blur(light, width, height, 1);
  const [xx, yy, xy] = [0, 1, 2].map(() => new Float32Array(light.length));
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const at = y * width + x;
      const [dx, dy] = [soft[at + 1] - soft[at - 1], soft[at + width] - soft[at - width]];
      xx[at] = dx * dx;
      yy[at] = dy * dy;
      xy[at] = dx * dy;
    }
  const [near, far] = [Math.max(1, Math.round(width * 0.006)), Math.max(3, Math.round(width * 0.03))];
  const [a, b, c, d, e, f] = [blur(xx, width, height, near), blur(yy, width, height, near), blur(xy, width, height, near), blur(xx, width, height, far), blur(yy, width, height, far), blur(xy, width, height, far)];
  const angle = new Float32Array(light.length);
  // Onde a imagem é lisa, vale a direção da vizinhança.
  for (let at = 0; at < angle.length; at++) angle[at] = 0.5 * Math.atan2(2 * (c[at] + f[at] * 0.2), a[at] - b[at] + (d[at] - e[at]) * 0.2) + Math.PI / 2;
  return angle;
}

type Look = { /** A distância entre traços onde há mais e menos tinta, em pontos. */ tight: number; loose: number; /** Abaixo deste peso, papel em branco. */ least: number };
export const LOOKS = {
  least: { tight: 4.6, loose: 13, least: 0.3 },
  loose: { tight: 2.9, loose: 9, least: 0.17 },
  rich: { tight: 2.35, loose: 7.4, least: 0.135 },
  full: { tight: 1.6, loose: 5.2, least: 0.09 },
} as const satisfies Record<string, Look>;
export type LookId = keyof typeof LOOKS;

/** Quem já passou por cada quadradinho, para um traço novo saber que chegou perto demais. */
function createCrowd(width: number, height: number) {
  const cell = 3;
  const [across, down] = [Math.ceil(width / cell), Math.ceil(height / cell)];
  const cells: number[][] = Array.from({ length: across * down }, () => []);
  return {
    add(x: number, y: number) {
      cells[Math.min(down - 1, Math.max(0, Math.floor(y / cell))) * across + Math.min(across - 1, Math.max(0, Math.floor(x / cell)))].push(x, y);
    },
    close(x: number, y: number, far: number) {
      const reach = far * far;
      const [left, right] = [Math.max(0, Math.floor((x - far) / cell)), Math.min(across - 1, Math.floor((x + far) / cell))];
      for (let row = Math.max(0, Math.floor((y - far) / cell)); row <= Math.min(down - 1, Math.floor((y + far) / cell)); row++)
        for (let column = left; column <= right; column++) {
          const spots = cells[row * across + column];
          for (let at = 0; at < spots.length; at += 2) if ((spots[at] - x) ** 2 + (spots[at + 1] - y) ** 2 < reach) return true;
        }
      return false;
    },
  };
}

/** Risca a folha: começa onde a tinta é mais necessária e segue a direção da imagem até o papel ficar claro. `first` são os traços que têm que existir, como os olhos. */
export function strokesOf({ weights, light, width, height }: { weights: Float32Array; light: Float32Array; width: number; height: number }, { tight, loose, least }: Look, first: readonly Stroke[] = []): Stroke[] {
  const flow = flowOf(light, width, height);
  const crowd = createCrowd(width, height);
  const read = (x: number, y: number) => {
    const [column, row] = [Math.floor(x), Math.floor(y)];
    return column < 1 || row < 1 || column >= width - 1 || row >= height - 1 ? -1 : row * width + column;
  };
  const gapAt = (weight: number) => loose + (tight - loose) * Math.min(1, weight * 1.15) ** 0.55;
  const out: Stroke[] = [];
  const keep = (stroke: Stroke) => {
    out.push(stroke);
    for (let at = 0; at < stroke.length; at += 2) crowd.add(stroke[at], stroke[at + 1]);
  };
  first.forEach(keep);

  const STEP = 1.25;
  const walk = (x: number, y: number, sign: number) => {
    const path: number[] = [];
    let at = read(x, y);
    let way = flow[at] + (sign > 0 ? 0 : Math.PI);
    for (let step = 0; step < 90; step++) {
      let turn = flow[at] - way;
      // A direção não tem sentido: escolhe o que continua o movimento.
      turn -= Math.PI * Math.round(turn / Math.PI);
      if (Math.abs(turn) > 1.15) break;
      way += turn * 0.55;
      x += Math.cos(way) * STEP;
      y += Math.sin(way) * STEP;
      at = read(x, y);
      if (at < 0 || weights[at] < least * 0.75 || crowd.close(x, y, gapAt(weights[at]) * 0.62)) break;
      path.push(x, y);
    }
    return path;
  };
  // Do mais escuro para o mais claro, em faixas: ordenar tudo não muda o desenho.
  const bands: number[][] = Array.from({ length: 24 }, () => []);
  for (let y = 2; y < height - 2; y += 2)
    for (let x = 2 + ((y >> 1) % 2); x < width - 2; x += 2) {
      const weight = weights[y * width + x];
      if (weight >= least) bands[Math.min(23, Math.floor(weight * 24))].push(x, y);
    }
  for (let band = 23; band >= 0; band--)
    for (let at = 0; at < bands[band].length; at += 2) {
      const [x, y] = [bands[band][at], bands[band][at + 1]];
      const gap = gapAt(weights[y * width + x]);
      if (crowd.close(x, y, gap)) continue;
      const [ahead, back] = [walk(x, y, 1), walk(x, y, -1)];
      if (ahead.length + back.length < Math.max(10, gap * 2.2)) continue;
      const stroke = new Float32Array(back.length + 2 + ahead.length);
      for (let spot = 0; spot < back.length; spot += 2) [stroke[back.length - 2 - spot], stroke[back.length - 1 - spot]] = [back[spot], back[spot + 1]];
      stroke.set([x, y], back.length);
      stroke.set(ahead, back.length + 2);
      keep(stroke);
    }
  return out;
}
