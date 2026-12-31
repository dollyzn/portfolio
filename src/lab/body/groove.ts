import type { Strike } from "./moves.ts";

/** Um afro house em ré menor. O balanço vem do chocalho e do tambor grave, e não do bumbo. */
export const BPM = 114;
export const SWING = 0.2;
/** Quatro compassos, um acorde em cada. */
export const LOOP = 64;
export const CHORDS = [
  { root: 38, notes: [57, 62, 65, 72] },
  { root: 34, notes: [58, 62, 65, 69] },
  { root: 36, notes: [55, 60, 64, 69] },
  { root: 33, notes: [57, 60, 64, 67] },
] as const;
/** Ré menor de cinco notas: qualquer golpe combina com qualquer acorde. */
export const SCALE = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77] as const;

export type Note = { sound: string; loud: number; note?: number };
const SHAKE = [0.5, 0.2, 0.32, 0.44];
const CONGAS: Record<number, readonly [string, number]> = { 3: ["conga", 0.6], 6: ["tumba", 0.75], 7: ["tumba", 0.4], 11: ["conga", 0.5], 14: ["tumba", 0.7], 19: ["conga", 0.6], 22: ["tumba", 0.75], 25: ["conga", 0.35], 26: ["conga", 0.55], 30: ["tumba", 0.75], 31: ["tumba", 0.45] };
/** O tambor de tronco faz o baixo: fala, cala e escorrega. */
const LOG: Record<number, readonly [up: number, loud: number]> = { 0: [0, 0.9], 3: [0, 0.7], 6: [0, 0.95], 10: [7, 0.7], 11: [12, 0.6], 14: [0, 0.8] };
/** A madeira toca de três em três por cima do quatro: é o que faz o pé procurar o chão. */
const WOOD: Record<number, readonly [which: number, loud: number]> = { 0: [5, 0.8], 3: [7, 0.6], 6: [8, 0.75], 9: [7, 0.55], 12: [6, 0.7], 14: [5, 0.5], 18: [5, 0.6], 21: [8, 0.75], 24: [9, 0.8], 27: [8, 0.55], 30: [7, 0.6] };
const CLIMATE: Record<number, readonly [which: number, loud: number]> = { 4: [8, 0.5], 10: [9, 0.35], 23: [7, 0.45], 36: [10, 0.45], 42: [8, 0.35], 55: [6, 0.4] };
const CALLS: Record<number, readonly [note: number, loud: number]> = { 6: [69, 0.8], 9: [72, 0.7], 12: [69, 0.75], 38: [67, 0.8], 41: [69, 0.7], 44: [65, 0.75] };

/** O que soa neste passo com tantas camadas. O clima nunca sai. */
export function notesAt(step: number, level: number): Note[] {
  const spot = step % LOOP;
  const [bar, two] = [spot % 16, spot % 32];
  const out: Note[] = [];
  const add = (sound: string, loud: number, note?: number) => void out.push({ sound, loud, note });
  if (level < 2 && CLIMATE[spot]) add("drop", CLIMATE[spot][1], SCALE[CLIMATE[spot][0]]);
  if (level >= 1) {
    add("shaker", SHAKE[spot % 4] * (spot % 8 === 4 ? 1.25 : 1));
    if (bar === 4 || bar === 12) add("rim", 0.5);
    if (level >= 2 && WOOD[two]) add("wood", WOOD[two][1] * (level >= 3 ? 1 : 0.8), SCALE[WOOD[two][0]]);
  }
  if (level >= 2) {
    if (spot % 4 === 0) add("kick", 0.92);
    if (CONGAS[two]) add(...CONGAS[two]);
  }
  if (level >= 3) {
    if (LOG[bar]) add("log", LOG[bar][1], CHORDS[spot >> 4].root + LOG[bar][0]);
    if (bar === 4 || bar === 12) add("clap", 0.55);
  }
  if (level >= 4) {
    if (spot % 4 === 2) add("open", 0.42);
    if (CALLS[spot]) add("call", CALLS[spot][1], CALLS[spot][0]);
  }
  return out;
}

/** A nota de um golpe: quanto mais alta a mão, mais aguda. */
export function strikeNote({ height, side }: Strike) {
  const at = Math.round(height * (SCALE.length - 1));
  return SCALE[Math.min(SCALE.length - 1, Math.max(0, at + (side < 0 ? -1 : 0)))];
}

/** O repique com os braços no alto: aperta e sobe, até dois compassos. */
export function rollAt(held: number) {
  const part = Math.min(1, held / 32);
  return { part, every: held < 8 ? 4 : held < 20 ? 2 : 1 };
}
/** Menos que isto, em passos, foi só um aceno. */
export const WAVE = 10;
/** Baixou os braços: a virada cai no tempo seguinte, com espaço para um respiro. */
export const dropAfter = (step: number) => Math.ceil((step + 2) / 4) * 4;
/** Quanto a festa dura depois da virada, em passos. */
export const PARTY = 64;
