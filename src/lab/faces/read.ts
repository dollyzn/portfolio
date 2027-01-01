/** O que uma careta vira: tudo que o instrumento e o bicho precisam saber. */
export type Pose = {
  /** De 0 a 1. */
  mouth: number;
  /** Boca esticada é 1, e de bico, -1. */
  wide: number;
  /** De -1 (franzida) a 1 (lá em cima). */
  brow: number;
  /** De -1 (para a esquerda da tela) a 1 (para a direita). */
  tilt: number;
  /** De 0 a 1, o olho esquerdo e o direito da tela. */
  lids: [number, number];
};
export const REST: Pose = { mouth: 0, wide: 0, brow: 0, tilt: 0, lids: [0, 0] };

/** A leitura crua da câmera, com as medidas do modelo. */
export type Raw = { jaw: number; smile: number; pucker: number; up: number; down: number; left: number; right: number; /** Em radianos. */ roll: number };

/** As seis duplas que o modelo devolve, com nome. */
export const rawOf = ([jaw, lips, frown, eyes, roll]: readonly { x: number; y: number }[]): Raw => ({ jaw: jaw.x, smile: jaw.y, pucker: lips.x, up: lips.y, down: frown.x, left: eyes.x, right: eyes.y, roll: roll.x });

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
/** Quantas leituras formam o rosto parado de cada pessoa. */
const FIRST = 10;
const middleOf = (list: number[]) => list.toSorted((a, b) => a - b)[list.length >> 1];

/**
 * Aprende o rosto parado de cada um. Sobrancelha alta de nascença, óculos ou o celular torto
 * não podem tocar sozinhos: tudo é medido a partir do normal da pessoa.
 */
export function createReading() {
  let first: { jaw: number; brow: number; roll: number; smile: number }[] = [];
  let rest: { jaw: number; brow: number; roll: number; smile: number } | null = null;
  let last = 0;
  return {
    get ready() {
      return !!rest;
    },
    /** `at` em ms. Vazio enquanto aprende. */
    see(raw: Raw, at: number): Pose | null {
      const now = { jaw: raw.jaw, brow: raw.up - raw.down * 0.8, roll: raw.roll, smile: raw.smile };
      const seconds = clamp((at - last) / 1000, 0, 0.3);
      last = at;
      if (!rest) {
        first.push(now);
        if (first.length < FIRST) return null;
        const mid = (key: keyof typeof now) => middleOf(first.map((one) => one[key]));
        rest = { jaw: Math.min(0.12, mid("jaw")), brow: mid("brow"), roll: clamp(mid("roll"), -0.35, 0.35), smile: Math.min(0.4, mid("smile")) };
        first = [];
      }
      const away = now.brow - rest.brow;
      const brow = clamp(away / (away > 0 ? 0.42 : 0.26), -1, 1);
      // O normal acompanha devagar, e só quando a pessoa está perto dele.
      if (Math.abs(brow) < 0.3) rest.brow += away * (1 - Math.exp(-seconds / 8));
      if (now.jaw < rest.jaw) rest.jaw = now.jaw;
      const turn = now.roll - rest.roll;
      return {
        mouth: clamp((now.jaw - rest.jaw - 0.035) / 0.42),
        wide: clamp((now.smile - rest.smile) / 0.5) - clamp((raw.pucker - 0.25) / 0.6),
        brow,
        // Um pouco de cabeça torta é normal: só conta a partir de uns cinco graus.
        tilt: clamp((Math.abs(turn) - 0.085) / 0.3) * Math.sign(turn),
        lids: [clamp((raw.left - 0.2) / 0.45), clamp((raw.right - 0.2) / 0.45)],
      };
    },
    forget() {
      rest = null;
      first = [];
    },
  };
}

/** Sete notas do mi menor de cinco sons, da sobrancelha franzida à erguida. */
export const NOTES = [52, 55, 57, 59, 62, 64, 67] as const;
/** Que nota a sobrancelha pede. Perto da divisa fica na de antes, para não tremer entre duas. */
export function noteOf(brow: number, before: number) {
  const spot = ((clamp(brow, -1, 1) + 1) / 2) * (NOTES.length - 1);
  return Math.abs(spot - before) < 0.68 ? before : Math.round(spot);
}

/** Onde o filtro da voz abre, em Hz: as duas ressonâncias que fazem o ouvido ouvir uma vogal. */
export function vowelOf({ mouth, wide }: Pick<Pose, "mouth" | "wide">) {
  const first = 270 + 560 * mouth ** 0.8 - Math.max(0, wide) * 90 * mouth;
  const second = 900 + 320 * mouth + (wide > 0 ? 1050 * wide : 380 * wide) * (1 - mouth * 0.35);
  return { first, second, cut: 380 * (6400 / 380) ** mouth };
}
