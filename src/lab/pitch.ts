export const hertzOf = (note: number) => 440 * 2 ** ((note - 69) / 12);
export const noteOf = (hertz: number) => 69 + 12 * Math.log2(hertz / 440);

type Range = { low?: number; high?: number; /** De 0 a 1: abaixo disto é ruído, e não nota. */ sure?: number };

/**
 * A altura de um trecho de som, em hertz, ou vazio se não houver uma. Compara o
 * trecho com ele mesmo atrasado: na nota, os dois batem (método de McLeod).
 */
export function pitchOf(samples: Float32Array, rate: number, { low = 70, high = 1200, sure = 0.82 }: Range = {}): number | null {
  const longest = Math.min(Math.floor(rate / low), samples.length >> 1);
  const shortest = Math.max(2, Math.floor(rate / high));
  const width = samples.length - longest;
  const match = new Float32Array(longest + 1);
  let energy = 0;
  for (let at = 0; at < width; at++) energy += samples[at] ** 2;
  if (energy / width < 1e-6) return null;
  let late = energy;
  for (let shift = 1; shift <= longest; shift++) {
    late += samples[width + shift - 1] ** 2 - samples[shift - 1] ** 2;
    if (shift < shortest - 1) continue;
    let sum = 0;
    for (let at = 0; at < width; at++) sum += samples[at] * samples[at + shift];
    match[shift] = (2 * sum) / (energy + late + 1e-12);
  }
  // O primeiro pico quase tão alto quanto o maior: assim não cai uma oitava.
  let best = 0;
  const peaks: number[] = [];
  for (let shift = shortest; shift < longest; shift++) {
    if (match[shift] <= 0 || match[shift] < match[shift - 1] || match[shift] <= match[shift + 1]) continue;
    peaks.push(shift);
    best = Math.max(best, match[shift]);
  }
  if (best < sure) return null;
  const shift = peaks.find((peak) => match[peak] >= best * 0.93)!;
  const [before, peak, after] = [match[shift - 1], match[shift], match[shift + 1]];
  const bend = before + after - 2 * peak;
  return rate / (shift + (bend ? (before - after) / (2 * bend) : 0));
}
