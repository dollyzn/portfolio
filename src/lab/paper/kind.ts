import type { Found } from "./sheet.ts";

/** Os jeitos de se mover. */
export const GAITS = ["walk", "fly", "swim", "crawl", "hop", "roll"] as const;
export type Gait = (typeof GAITS)[number];
/** O lado do quadradinho que a rede olha. */
export const SIDE = 32;

/** O desenho encolhido para a rede: uma camada com a tinta e outra com a silhueta, no meio do quadro. */
export function shrink(ink: ArrayLike<number>, body: ArrayLike<number>, width: number, height: number) {
  let [left, right, top, bottom] = [width, 0, height, 0];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (body[y * width + x]) [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  const long = Math.max(right - left, bottom - top, 1) + 1;
  const scale = (SIDE - 2) / long;
  const [dx, dy] = [SIDE / 2 - ((left + right + 1) / 2) * scale, SIDE / 2 - ((top + bottom + 1) / 2) * scale];
  const out = new Float32Array(SIDE * SIDE * 2);
  const seen = scale * scale;
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      const at = y * width + x;
      if (!ink[at] && !body[at]) continue;
      const to = Math.min(SIDE - 1, Math.max(0, ((y + 0.5) * scale + dy) | 0)) * SIDE + Math.min(SIDE - 1, Math.max(0, ((x + 0.5) * scale + dx) | 0));
      if (ink[at]) out[to] += seen;
      if (body[at]) out[SIDE * SIDE + to] += seen;
    }
  // Traço grosso ou fino, perto ou longe: a rede vê a mesma força.
  let most = 0;
  for (let at = 0; at < SIDE * SIDE; at++) most = Math.max(most, out[at]);
  for (let at = 0; at < SIDE * SIDE; at++) [out[at], out[SIDE * SIDE + at]] = [Math.min(1, (out[at] / (most || 1)) * 1.6), Math.min(1, out[SIDE * SIDE + at])];
  return out;
}
export const glance = ({ ink, body, box }: Found) => shrink(ink, body, box.w, box.h);

/** O que a rede aprendeu, em 8 bits, e a escala e o desvio de cada saída. */
export type Brain = { w: string; l: [scales: number[], shifts: number[]][] };
/** Três olhadas cada vez mais largas e duas contas no fim. */
const LAYERS = [[2, 16], [16, 32], [32, 48]] as const;

/** Monta a rede. São uns cinquenta mil pesos: cabe em qualquer celular, sem baixar modelo. */
export function wireBrain({ w, l }: Brain) {
  const bytes = Int8Array.from(atob(w), (letter) => letter.charCodeAt(0));
  let from = 0;
  const take = (inputs: number, outputs: number, which: number) => {
    const [scales, shifts] = l[which];
    const weights = Float32Array.from({ length: inputs * outputs }, (_, at) => bytes[from + at] * scales[(at / inputs) | 0]);
    from += inputs * outputs;
    return { weights, shifts };
  };
  const folds = LAYERS.map(([ins, outs], at) => take(ins * 9, outs, at));
  const dense = [take(768, 40, 3), take(40, 5, 4)];
  /** As chances de andar, voar, nadar, se arrastar e pular. */
  return (input: Float32Array): number[] => {
    let [now, side] = [input, SIDE];
    LAYERS.forEach(([ins, outs], which) => {
      const { weights, shifts } = folds[which];
      const half = side / 2;
      const next = new Float32Array(outs * half * half);
      for (let out = 0; out < outs; out++)
        for (let y = 0; y < half; y++)
          for (let x = 0; x < half; x++) {
            let sum = shifts[out];
            for (let into = 0; into < ins; into++)
              for (let dy = 0; dy < 3; dy++) {
                const sy = y * 2 + dy - 1;
                if (sy < 0 || sy >= side) continue;
                for (let dx = 0; dx < 3; dx++) {
                  const sx = x * 2 + dx - 1;
                  if (sx >= 0 && sx < side) sum += now[(into * side + sy) * side + sx] * weights[((out * ins + into) * 3 + dy) * 3 + dx];
                }
              }
            next[(out * half + y) * half + x] = Math.max(0, sum);
          }
      [now, side] = [next, half];
    });
    dense.forEach(({ weights, shifts }, which) => {
      const size = now.length;
      now = Float32Array.from(shifts, (shift, out) => {
        let sum = shift;
        for (let at = 0; at < size; at++) sum += now[at] * weights[out * size + at];
        return which ? sum : Math.max(0, sum);
      });
    });
    const top = Math.max(...now);
    const all = Array.from(now, (value) => Math.exp(value - top));
    const sum = all.reduce((total, one) => total + one, 0);
    return all.map((one) => one / sum);
  };
}
