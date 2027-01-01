export const WAYS = ["down", "side", "out"] as const;
export type Way = (typeof WAYS)[number];

/** Quantos quadros ficam guardados por segundo. Mais que isto a câmera nem entrega. */
export const RATE = 30;
/** Quantos segundos ficam guardados. */
export const LONG = 4;

/**
 * Quanto cada ponto da tela está atrasado, de 0 a 1: em cima é agora, embaixo é
 * antes. `x` e `y` vão de 0 a 1 a partir do canto de cima. O desenho faz a mesma conta na placa de vídeo.
 */
export function delayAt(way: Way, x: number, y: number) {
  if (way === "down") return y;
  if (way === "side") return x;
  return Math.min(1, Math.hypot(x - 0.5, y - 0.5) / Math.SQRT1_2);
}

/** A fila de quadros: cada novo entra no lugar do mais velho. */
export function createReel(size: number) {
  let head = -1;
  let filled = 0;
  return {
    size,
    get filled() {
      return filled;
    },
    /** Em qual gaveta vai o próximo quadro. */
    push() {
      head = (head + 1) % size;
      filled = Math.min(size, filled + 1);
      return head;
    },
    /** A gaveta de `back` quadros atrás. Antes de encher, repete o mais velho que existe. */
    at: (back: number) => (head - Math.min(Math.max(0, filled - 1), Math.round(back)) + size * 2) % size,
    get head() {
      return head;
    },
  };
}
