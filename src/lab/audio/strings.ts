/**
 * O piano gravado: nota, camada (0 fraca, 1 forte), começo e duração de cada trecho em
 * `public/lab/piano/piano.mp3`. São 17 notas em duas forças; as outras saem da vizinha mais próxima.
 */
export const REEL: readonly (readonly [note: number, layer: 0 | 1, from: number, long: number])[] = [
  [33, 0, 0.06, 6.4], [33, 1, 6.56, 6.4], [39, 0, 13.06, 6], [39, 1, 19.16, 6], [45, 0, 25.26, 5.6], [45, 1, 30.96, 5.6],
  [48, 0, 36.66, 5.4], [48, 1, 42.16, 5.4], [51, 0, 47.66, 5.2], [51, 1, 52.96, 5.2], [54, 0, 58.26, 5], [54, 1, 63.36, 5],
  [57, 0, 68.46, 4.8], [57, 1, 73.36, 4.8], [60, 0, 78.26, 4.6], [60, 1, 82.96, 4.6], [63, 0, 87.66, 4.4], [63, 1, 92.16, 4.4],
  [66, 0, 96.66, 4.2], [66, 1, 100.96, 4.2], [69, 0, 105.26, 4], [69, 1, 109.36, 4], [72, 0, 113.46, 3.8], [72, 1, 117.36, 3.8],
  [75, 0, 121.26, 3.6], [75, 1, 124.96, 3.6], [78, 0, 128.66, 3.4], [78, 1, 132.16, 3.4], [81, 0, 135.66, 3.2], [81, 1, 138.96, 3.2],
  [87, 0, 142.26, 2.8], [87, 1, 145.16, 2.8], [93, 0, 148.06, 2.4], [93, 1, 150.56, 2.4],
];
/** O acerto de afinação de cada nota gravada, em centésimos de semitom, do próprio conjunto. */
const CENTS: Record<number, number> = { 33: -9, 39: -11, 45: -4, 48: 0, 51: -6, 54: -3, 57: -3, 60: -6, 63: -3, 66: 0, 69: -4, 72: -8, 75: -8, 78: -5, 81: -7, 87: -12, 93: -12 };
const NOTES = Object.keys(CENTS).map(Number);

export const LOWEST = 28;
export const HIGHEST = 100;
/** Acima disto, o piano de verdade não tem abafador: a nota soa até morrer. */
export const FREE = 89;

/** Como tocar uma nota: qual gravação, em que velocidade, com que volume e que brilho. `force` vai de 0 a 1. */
export function strokeOf(note: number, force: number) {
  const hit = Math.min(1, Math.max(0.04, force));
  const near = NOTES.reduce((best, one) => (Math.abs(one - note) < Math.abs(best - note) ? one : best));
  const layer = hit < 0.56 ? 0 : 1;
  return {
    key: `${near}-${layer}`,
    rate: 2 ** ((note - near + (CENTS[near] ?? 0) / 100) / 12),
    // A gravação fraca já vem no mesmo volume da forte: quem faz a força é esta curva.
    volume: 0.1 + 0.9 * hit ** 1.7,
    /** O martelo leve toca escuro; o pesado abre tudo. */
    bright: Math.min(16000, 900 * 2 ** (hit * 4.2) + note * 12),
  };
}
