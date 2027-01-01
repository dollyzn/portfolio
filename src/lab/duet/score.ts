/** As duas metades do piano. A grave toca acordes inteiros, e a aguda, uma nota por tecla. */
export type Half = "low" | "high";
export const otherOf = (half: Half): Half => (half === "low" ? "high" : "low");

/** Um passo é uma semicolcheia, em ms. */
export const STEP = 125;
export const BAR = 16;
/** Quanto as semicolcheias ímpares atrasam, em ms. */
export const SWING = 20;

/** Tudo em dó maior e lá menor: os acordes usam as sete notas, e a melodia, cinco. Nada briga com nada. */
export const KEYS: Record<Half, readonly (readonly number[])[]> = {
  low: [
    [38, 53, 57, 60, 64],
    [40, 55, 59, 62, 67],
    [41, 57, 60, 64, 67],
    [43, 57, 59, 62, 64],
    [45, 55, 59, 60, 64],
    [48, 55, 59, 62, 64],
  ],
  high: [[69], [72], [74], [76], [79], [81], [84], [86], [88], [91]],
};
/** As notas da melodia que descansam em cima de cada acorde, de 0 a 11. */
export const RESTS: readonly (readonly number[])[] = [
  [2, 9, 0, 4],
  [4, 7, 2],
  [9, 0, 4, 7],
  [7, 2, 9],
  [9, 0, 4, 7],
  [0, 4, 7, 2],
];
/** A nota do baixo de cada acorde, sempre na região em que a caixa do celular ainda fala. */
export const ROOTS = [38, 40, 41, 43, 33, 36] as const;
export const HOME = 4;

/** Uma nota tocada por quem quer que seja. */
export type Stroke = { key: number; force: number };
