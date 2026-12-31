import { apply, sheet, turn, type Fold, type Paper, type Spot } from "./paper.ts";

export const BEASTS = ["dog", "cat", "fox", "fish", "whale", "swan"] as const;
export type BeastId = (typeof BEASTS)[number];

const go = (fromX: number, fromY: number, toX: number, toY: number): Exclude<Fold, "turn"> => ({ from: { x: fromX, y: fromY }, to: { x: toX, y: toY } });
/** A mesma dobra dos dois lados. */
const both = (fromX: number, fromY: number, toX: number, toY: number) => [go(fromX, fromY, toX, toY), go(-fromX, fromY, -toX, toY)];
const KITE = Math.SQRT2 - 1;

type Beast = {
  steps: readonly Exclude<Fold, "turn">[];
  /** O rosto fica no verso: ela se vira sozinha no fim. */
  back?: boolean;
  /** Quanto girar para ela ficar em pé, em radianos. */
  stand: number;
  /** Olhos e focinho, no lugar em que o papel terminou. */
  eyes: readonly Spot[];
  nose?: Spot;
  /** Vale só na posição em que está: de cabeça para baixo é outro bicho. */
  upright?: boolean;
};

export const RECIPES: Record<BeastId, Beast> = {
  // Orelhas caídas e a ponta de cima vira focinho.
  dog: { steps: [go(0, -1, 0, 1), ...both(1, 0, 0.5, 0.61), go(0, 1, 0, 0.56)], stand: 0, eyes: [{ x: -0.17, y: 0.36 }, { x: 0.17, y: 0.36 }], nose: { x: 0, y: 0.63 }, upright: true },
  // As mesmas orelhas, para cima, e o verso como rosto.
  cat: { steps: [go(0, 1, 0, -1), go(0, -1, 0, -0.08), go(0, -1, 0, -0.08), ...both(1, 0, 0.44, -0.77)], back: true, stand: 0, eyes: [{ x: -0.2, y: -0.29 }, { x: 0.2, y: -0.29 }], nose: { x: 0, y: -0.15 }, upright: true },
  // Orelhas altas e queixo fino.
  fox: { steps: [go(0, 1, 0, -1), go(0, -1, 0, -0.24), go(0, -1, 0, -0.24), ...both(1, 0, 0.38, -0.925)], back: true, stand: 0, eyes: [{ x: -0.19, y: -0.4 }, { x: 0.19, y: -0.4 }], nose: { x: 0, y: -0.06 }, upright: true },
  // Duas pontas que se cruzam fazem o rabo.
  fish: { steps: [go(1, 0, -1, 0), go(0, -1, 0.408, 0.133), go(0, 1, 0.408, -0.133)], stand: 0, eyes: [{ x: -0.6, y: -0.04 }] },
  // Uma pipa, dobrada ao meio, com a ponta para cima.
  whale: { steps: [go(1, 0, 0, KITE), go(-1, 0, 0, KITE), go(0, 1, 0, 0.2), go(1 - KITE, KITE, KITE - 1, KITE), go(0, -1, -0.44, -0.66)], stand: Math.PI / 2, eyes: [{ x: -0.2, y: 0.36 }] },
  // A mesma pipa, com um pescoço comprido e a cabeça na ponta.
  swan: { steps: [go(1, 0, 0, KITE), go(-1, 0, 0, KITE), go(1 - KITE, KITE, KITE - 1, KITE), go(0, -1, -0.8, -0.4), go(-0.8, -0.4, -0.56, -0.62)], stand: Math.PI / 2, eyes: [{ x: -0.552, y: -0.43 }] },
};

/** A folha depois de tantos passos, como quem dobra a vê. */
export const foldedOf = (id: BeastId, steps = RECIPES[id].steps.length): Paper => RECIPES[id].steps.slice(0, steps).reduce(apply, sheet());
/** O bicho pronto, com o rosto para cima. */
export const madeOf = (id: BeastId): Paper => (RECIPES[id].back ? turn(foldedOf(id)) : foldedOf(id));
