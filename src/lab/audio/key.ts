export const mod = (value: number, by = 12) => ((value % by) + by) % by;

// O peso de cada grau no ouvido, medido por Krumhansl e Kessler.
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
export function keyOf(taps: readonly { note: number; long: number; force: number }[]) {
  const heard = Array.from({ length: 12 }, () => 0);
  taps.forEach(({ note, long, force }, at) => (heard[mod(note)] += (0.3 + Math.min(1, long)) * (0.5 + force) * (at === 0 || at === taps.length - 1 ? 1.6 : 1)));
  let best = { tonic: 9, minor: true, fit: -Infinity };
  for (let tonic = 0; tonic < 12; tonic++) for (const minor of [true, false]) {
    const shape = minor ? MINOR : MAJOR;
    const mean = shape.reduce((sum, value) => sum + value, 0) / 12;
    const fit = heard.reduce((sum, value, pitch) => sum + value * (shape[mod(pitch - tonic)] - mean), 0) + (minor ? 0.02 : 0);
    if (fit > best.fit) best = { tonic, minor, fit };
  }
  return { tonic: best.tonic, minor: best.minor };
}
