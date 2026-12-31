const TEMPI = [
  [58, "Largo"],
  [76, "Adagio"],
  [98, "Andante"],
  [122, "Moderato"],
  [156, "Allegro"],
  [184, "Vivace"],
  [212, "Presto"],
  [Infinity, "Prestissimo"],
] as const;
const DYNAMICS = ["pp", "p", "mp", "mf", "f", "ff"] as const;

/** Tempos por minuto: do mais lento ao mais rápido que a música aguenta. */
export const SLOWEST = 44;
export const FASTEST = 232;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export const tempoName = (bpm: number) => TEMPI.find(([limit]) => bpm < limit)![1];
export const dynamicName = (volume: number) => DYNAMICS[Math.min(DYNAMICS.length - 1, Math.floor(clamp(volume) * DYNAMICS.length))];

/** De 0 a 1 para tempos por minuto. Em proporção, como o ouvido percebe. */
export const tempoAt = (part: number) => SLOWEST * (FASTEST / SLOWEST) ** clamp(part);
export const partOf = (bpm: number) => clamp(Math.log(bpm / SLOWEST) / Math.log(FASTEST / SLOWEST));

/** A mão no alto pede forte. As bordas da imagem ficam de fora: ali o modelo perde a mão. */
export const volumeAt = (y: number) => clamp((0.86 - y) / 0.66);

/** O quanto a mão precisa descer, em alturas da imagem, para valer como um tempo. */
const DROP = 0.045;

/**
 * Lê o andamento na mão que rege. Cada vez que ela desce e volta a subir é um
 * tempo, e o intervalo entre eles dá a velocidade. Parada, a música segue no
 * último andamento, como uma orquestra.
 */
export function createBeat() {
  let top = Infinity;
  let bottom = -Infinity;
  let falling = false;
  let beat = 0;
  let gaps: number[] = [];
  /** `y` cresce para baixo; `at` em ms. Devolve os tempos por minuto quando um tempo é marcado. */
  return (y: number, at: number): number | null => {
    if (!falling) {
      top = Math.min(top, y);
      if (y - top > DROP) {
        falling = true;
        bottom = y;
      }
      return null;
    }
    bottom = Math.max(bottom, y);
    if (bottom - y < DROP * 0.5) return null;
    falling = false;
    top = y;
    const gap = at - beat;
    beat = at;
    // Pausa longa: é outro começo, e não um tempo muito lento.
    if (gap > (60_000 / SLOWEST) * 1.25) {
      gaps = [];
      return null;
    }
    if (gap < (60_000 / FASTEST) * 0.8) return null;
    gaps = [...gaps, gap].slice(-3);
    const middle = gaps.toSorted((a, b) => a - b)[Math.floor(gaps.length / 2)];
    return Math.min(FASTEST, Math.max(SLOWEST, 60_000 / middle));
  };
}

export type Spot = { x: number; y: number };

/** O meio da palma: o pulso e a base dos quatro dedos. Treme menos que qualquer ponta. */
export function palmOf(hand: readonly Spot[]): Spot {
  const base = [0, 5, 9, 13, 17].map((at) => hand[at]);
  return { x: base.reduce((sum, { x }) => sum + x, 0) / 5, y: base.reduce((sum, { y }) => sum + y, 0) / 5 };
}

/** Quem é quem, já espelhado: a da direita da tela rege, a da esquerda dá o volume. */
export function sidesOf(palms: readonly Spot[]): { volume?: Spot; tempo?: Spot } {
  const [left, right] = palms.map(({ x, y }) => ({ x: 1 - x, y })).toSorted((a, b) => a.x - b.x);
  if (!left) return {};
  if (right) return { volume: left, tempo: right };
  return left.x < 0.5 ? { volume: left } : { tempo: left };
}
