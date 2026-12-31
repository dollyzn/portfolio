/** A mesa em números: quatro camadas, três versões de cada, tudo em fá menor e na mesma régua. */
export const BPM = 120;
export const LOOP = 64;
export const LAYERS = ["beat", "bass", "chords", "detail"] as const;
export type Layer = (typeof LAYERS)[number];
/** Zero é desligado; de 1 a 3, a versão. */
export type Take = 0 | 1 | 2 | 3;
export type Mix = Record<Layer, Take>;
export const SILENT: Mix = { beat: 0, bass: 0, chords: 0, detail: 0 };

/** Quatro acordes, um por compasso: fundamental do baixo e as notas da mão direita. */
export const CHORDS = [
  { root: 29, notes: [56, 60, 63, 67] },
  { root: 29, notes: [56, 58, 63, 67] },
  { root: 37, notes: [53, 56, 60, 63] },
  { root: 34, notes: [56, 60, 61, 65] },
] as const;

export type Hit = {
  step: number;
  /** Quantos passos soa: é também o tamanho do traço no disco. */
  long: number;
  loud: number;
  sound: string;
  /** A nota, onde há uma; no acorde, qual dos quatro. */
  note?: number;
};

const every = (bars: number, spots: readonly (readonly [spot: number, sound: string, loud: number, long?: number])[]): Hit[] =>
  Array.from({ length: LOOP / 16 / bars }, (_, lap) => spots.map(([spot, sound, loud, long = 1]) => ({ step: lap * bars * 16 + spot, sound, loud, long }))).flat();
const four = [0, 4, 8, 12].map((spot) => [spot, "kick", 0.95, 1.6] as const);

const BEATS: Hit[][] = [
  // Reto e macio.
  every(1, [...four, [2, "open", 0.34], [6, "open", 0.34], [10, "open", 0.34], [14, "open", 0.38], [4, "clap", 0.4], [12, "clap", 0.42], [3, "shaker", 0.2], [7, "shaker", 0.16], [11, "shaker", 0.2], [15, "shaker", 0.24]]),
  // Com madeira e couro em volta.
  every(2, [...four, ...four.map(([spot, sound, loud, long]) => [spot + 16, sound, loud, long] as const), [3, "conga", 0.5], [6, "tumba", 0.55], [10, "conga", 0.42], [11, "conga", 0.3], [14, "tumba", 0.5], [19, "conga", 0.5], [22, "tumba", 0.5], [25, "conga", 0.34], [27, "conga", 0.5], [30, "tumba", 0.6], [4, "rim", 0.4], [12, "rim", 0.42], [20, "rim", 0.4], [28, "rim", 0.42], [31, "rim", 0.24], ...Array.from({ length: 16 }, (_, at) => [at * 2 + 1, "shaker", at % 2 ? 0.26 : 0.16] as const), [2, "hat", 0.3], [10, "hat", 0.3], [18, "hat", 0.3], [26, "hat", 0.3]]),
  // Quebrado: o bumbo falta onde se espera.
  every(2, [[0, "kick", 0.95, 1.6], [7, "kick", 0.7, 1.4], [10, "kick", 0.9, 1.6], [16, "kick", 0.95, 1.6], [19, "kick", 0.6, 1.2], [23, "kick", 0.7, 1.4], [26, "kick", 0.9, 1.6], [4, "clap", 0.5], [12, "clap", 0.5], [20, "clap", 0.5], [28, "clap", 0.5], [15, "rim", 0.3], [30, "rim", 0.34], ...Array.from({ length: 16 }, (_, at) => [at * 2, "hat", at % 4 === 1 ? 0.42 : 0.24] as const), [14, "open", 0.3], [29, "hat", 0.24], [31, "hat", 0.3]]),
];

const SCALE = [5, 7, 8, 10, 0, 1, 3];
/** A sétima de um acorde maior cairia fora do tom: ali ela desce meio tom. */
const inside = (note: number) => (SCALE.includes(note % 12) ? note : note - 1);
const walk = (spots: readonly (readonly [spot: number, up: number, long: number, loud?: number])[]): Hit[] =>
  CHORDS.flatMap(({ root }, bar) => spots.map(([spot, up, long, loud = 0.9]) => ({ step: bar * 16 + spot, sound: "bass", loud, long, note: inside(root + up) })));
const BASSES: Hit[][] = [
  // Uma nota longa e a resposta.
  walk([[0, 0, 6], [7, 0, 1.4, 0.7], [10, 0, 4], [15, 7, 1, 0.6]]),
  // Entre os bumbos, com a oitava.
  walk([[2, 0, 1.7], [6, 0, 1.7], [9, 12, 0.9, 0.7], [10, 0, 1.7], [14, 12, 1.4, 0.8]]),
  // Rola sem parar.
  walk([[0, 0, 1.2], [3, 0, 1, 0.7], [4, 12, 0.8, 0.6], [6, 0, 1.2, 0.85], [8, 7, 0.9, 0.7], [11, 0, 1.2, 0.85], [12, 12, 0.8, 0.6], [14, 10, 1.4, 0.75]]),
];

const press = (sound: string, spots: readonly (readonly [spot: number, long: number, loud: number])[]): Hit[] =>
  CHORDS.flatMap((_, bar) => spots.map(([spot, long, loud]) => ({ step: bar * 16 + spot, sound, loud, long, note: bar })));
const PRESSES: Hit[][] = [
  // Um acorde escuro que o eco repete.
  press("dub", [[3, 2.6, 0.9], [11, 1.4, 0.5]]),
  // Órgão que dança.
  press("organ", [[0, 1.4, 0.8], [3, 1.4, 0.9], [6, 2, 0.75], [10, 1.4, 0.85], [13, 1.4, 0.6]]),
  // Um tapete que respira com o bumbo.
  press("pad", [[0, 16, 0.9]]),
];

const sing = (sound: string, notes: readonly (readonly [step: number, note: number, long: number, loud?: number])[]): Hit[] => notes.map(([step, note, long, loud = 0.8]) => ({ step, sound, loud, long, note }));
const DETAILS: Hit[][] = [
  // Gotas.
  sing("bell", [[2, 72, 2], [5, 75, 2], [8, 79, 3], [18, 72, 2], [21, 77, 2], [24, 75, 3], [34, 80, 2], [37, 79, 2], [40, 75, 3], [46, 72, 1.5, 0.5], [50, 72, 2], [53, 68, 2], [56, 72, 4]]),
  // Alguém canta sem dizer nada.
  sing("voice", [[6, 68, 3], [12, 67, 4, 0.7], [27, 63, 1.5, 0.6], [30, 65, 2, 0.7], [38, 68, 3], [44, 72, 4, 0.75], [59, 65, 2, 0.6], [62, 63, 2, 0.55]]),
  // Um fio de notas que sobe e desce.
  sing("pluck", CHORDS.flatMap(({ notes }, bar) => [0, 1, 2, 3, 2, 1, 3, 2].map((which, at) => [bar * 16 + at * 2 + (at % 2 ? 1 : 0), notes[which] + 12, 0.8, at % 3 ? 0.5 : 0.8] as const))),
];

export const TAKES: Record<Layer, Hit[][]> = { beat: BEATS, bass: BASSES, chords: PRESSES, detail: DETAILS };
export const hitsOf = (layer: Layer, take: Take) => (take ? TAKES[layer][take - 1] : []);
/** Cada toque no anel passa para a versão seguinte, e depois da última ele se cala. */
export const nextTake = (take: Take): Take => ((take + 1) % 4) as Take;

/* ── Filtro e subida ─────────────────────────────────────────── */

/** O filtro vai de -1, só o grave, a 1, só o agudo. No meio, passa tudo. */
export function cutsOf(turn: number) {
  const low = turn < -0.04 ? 16000 * (190 / 16000) ** ((-turn - 0.04) / 0.96) : 20000;
  const high = turn > 0.04 ? 25 * (2400 / 25) ** ((turn - 0.04) / 0.96) : 15;
  return { low, high };
}

/** A subida enche em oito compassos: palmas de quatro em quatro, depois de duas em duas, depois todas. */
export const FULL_RISE = 128;
export function rollAt(held: number) {
  const part = Math.min(1, held / FULL_RISE);
  return { every: part < 0.25 ? 4 : part < 0.6 ? 2 : 1, part };
}

/**
 * Quando a virada cai: no próximo compasso, com pelo menos um tempo de silêncio antes.
 * `step` é o próximo passo livre da agenda.
 */
export const dropAfter = (step: number) => {
  const bar = Math.ceil(step / 16) * 16;
  return bar - step >= 4 ? bar : bar + 16;
};
