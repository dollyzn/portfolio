/**
 * O "Cânone em ré", de Pachelbel (por volta de 1680, em domínio público): oito
 * acordes que se repetem enquanto a orquestra cresce em cima deles. Por isso
 * qualquer naipe pode aparecer a qualquer hora e continua soando certo.
 * O tempo é contado em semicolcheias.
 */
export const GROUPS = ["low", "violins", "winds", "brass"] as const;
export type Group = (typeof GROUPS)[number];
export type Voice = "bow" | "pluck" | "reed" | "horn" | "drum" | "crash" | "choir";
export type Note = { group: number; voice: Voice; /** Em semitons, no sistema MIDI. */ pitch: number; /** Em semicolcheias. */ length: number; /** De 0 a 1, o peso na mistura. */ weight: number };

/** Cada acorde dura uma mínima; oito deles dão uma volta. */
export const CHORD = 8;
export const ROUND = CHORD * 8;
/** Do começo calmo ao final: sete voltas. */
export const ROUNDS = 7;
export const END = ROUND * ROUNDS;

const BASS = [50, 45, 47, 42, 43, 38, 43, 45];
/** Três vozes no meio, que andam o mínimo possível de um acorde para o outro. */
const PADS = [[62, 66, 69], [61, 64, 69], [59, 62, 66], [57, 61, 66], [59, 62, 67], [57, 62, 66], [59, 62, 67], [61, 64, 67]];

type Line = { every: number; pitches: number[] };
const THEME: Line = { every: 8, pitches: [78, 76, 74, 73, 71, 69, 71, 73] };
const UNDER: Line = { every: 8, pitches: [74, 73, 71, 69, 67, 66, 67, 64] };
const WALK: Line = { every: 4, pitches: [74, 78, 81, 79, 78, 74, 78, 76, 74, 71, 74, 81, 79, 83, 81, 79] };
const FLOW: Line = { every: 2, pitches: [74, 73, 74, 62, 61, 69, 64, 66, 62, 74, 73, 71, 73, 78, 81, 83, 79, 78, 76, 79, 78, 76, 74, 73, 71, 69, 67, 66, 64, 67, 66, 64] };
/** A passagem famosa: colcheia e duas semicolcheias, e depois uma escada. */
const FIGURE = [2, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const RUNS = [
  [81, 78, 79, 81, 78, 79, 81, 69, 71, 73, 74, 76, 78, 79],
  [78, 74, 76, 78, 66, 67, 69, 71, 69, 67, 69, 66, 67, 69],
  [67, 71, 69, 67, 66, 64, 66, 64, 62, 64, 66, 67, 69, 71],
  [67, 71, 69, 71, 73, 74, 69, 71, 73, 74, 76, 78, 79, 81],
];

const on = ({ every, pitches }: Line, at: number) => (at % every === 0 ? pitches[at / every] : null);
function runAt(at: number) {
  const line = RUNS[Math.floor(at / 16)];
  let start = 0;
  for (let index = 0; index < FIGURE.length; start += FIGURE[index++]) if (start === at % 16) return { pitch: line[index], length: FIGURE[index] };
  return null;
}

/** A harpa sobe e desce o acorde, em colcheias. */
const ARP = [0, 1, 2, 3];

export const chordAt = (step: number) => {
  const at = Math.floor((step % ROUND) / CHORD);
  return { bass: BASS[at], pad: PADS[at] };
};

/** Tudo que começa nesta semicolcheia. */
export function notesAt(step: number): Note[] {
  const round = Math.floor(step / ROUND);
  if (step === END) return finale();
  if (step > END) return [];
  const at = step % ROUND;
  const { bass, pad } = chordAt(step);
  const found: Note[] = [];
  const add = (group: number, voice: Voice, pitch: number, length: number, weight: number) => found.push({ group, voice, pitch, length, weight });
  const sing = (line: Line, group: number, voice: Voice, weight: number, shift = 0) => {
    const pitch = on(line, at);
    if (pitch !== null) add(group, voice, pitch + shift, line.every, weight);
  };
  const start = at % CHORD === 0;

  // Graves: a mesma linha a peça inteira, cada vez mais movida.
  if (start) add(0, "bow", bass, CHORD, 0.9);
  if (start && round > 0) add(0, "bow", bass - 12, CHORD, 0.5);
  if (round >= 2 && at % CHORD === 4) add(0, "bow", bass + 12, 4, 0.5);
  if (round >= 4 && at % 2 === 0 && at % 4 !== 0) add(0, "pluck", bass + (at % CHORD === 2 ? 12 : 7), 2, 0.5);
  if (round < 2 && at % 4 === 0) add(0, "pluck", at % CHORD === 0 ? bass : bass + 12, 4, 0.6);

  // Violinos: do acorde parado à passagem famosa.
  if (start && round !== 4) for (const pitch of pad) add(1, "bow", pitch + (round >= 5 ? 12 : 0), CHORD, round === 0 ? 0.5 : 0.28);
  if (round === 1 || round === 2) sing(THEME, 1, "bow", 0.8);
  if (round === 2) sing(UNDER, 1, "bow", 0.55);
  if (round === 3) sing(FLOW, 1, "bow", 0.75);
  if (round === 4 || round === 5) {
    const run = runAt(at);
    if (run) add(1, "bow", run.pitch, run.length, 0.75);
    if (run && round === 5) add(1, "bow", run.pitch + 12, run.length, 0.35);
  }
  if (round === 6) sing(THEME, 1, "bow", 0.9, 12);

  // Madeiras e harpa.
  if (round < 6 && at % 2 === 0) {
    const turn = ARP[(at / 2) % 4];
    add(2, "pluck", (turn === 3 ? pad[0] + 12 : pad[turn]) + 12, 3, round === 0 ? 0.42 : 0.3);
  }
  if (round === 0) sing(UNDER, 2, "reed", 0.45);
  if (round === 1) sing(UNDER, 2, "reed", 0.5);
  if (round === 2) sing(WALK, 2, "reed", 0.7);
  if (round === 3) sing(THEME, 2, "reed", 0.7);
  if (round === 4) sing(WALK, 2, "reed", 0.55);
  if (round === 5) sing(FLOW, 2, "reed", 0.55, 12);
  if (round === 6) {
    const run = runAt(at);
    if (run) add(2, "reed", run.pitch + 12, run.length, 0.55);
  }

  // Metais: primeiro as trompas ao longe, no fim a fanfarra com tímpanos.
  if (start) for (const pitch of [pad[0], pad[2]]) add(3, "horn", pitch - (round < 5 ? 0 : 12), CHORD, round < 3 ? 0.4 : 0.32);
  if (round === 3) sing(UNDER, 3, "horn", 0.55, -12);
  if (round >= 4) sing(THEME, 3, "horn", round === 6 ? 0.8 : 0.65, round === 4 ? -12 : 0);
  if (round === 6) sing(UNDER, 3, "horn", 0.6);
  if (round >= 4 && start) add(3, "drum", bass > 45 ? bass - 12 : bass, 4, round === 4 ? 0.4 : 0.7);
  if (round >= 5 && at % CHORD === 6) add(3, "drum", bass > 45 ? bass - 12 : bass, 2, 0.4);
  if (round >= 5 && at === 0) add(3, "crash", 0, 8, 0.6);
  // O rufo que empurra para dentro do último acorde.
  if (round === 6 && at >= ROUND - 12) add(3, "drum", 45, 1, 0.25 + ((at - ROUND + 12) / 12) * 0.5);
  if (round >= 5 && start) for (const pitch of pad) add(2, "choir", pitch, CHORD, 0.3);
  return found;
}

/** O que entra a mais quando a mão pede tudo: mesmo no começo calmo, levantar a mão enche a sala. */
export function crownAt(step: number): Note[] {
  if (step % CHORD || step >= ROUND * 5) return [];
  const { bass, pad } = chordAt(step);
  return [
    { group: 3, voice: "drum", pitch: bass > 45 ? bass - 12 : bass, length: 4, weight: 0.6 },
    ...pad.map((pitch): Note => ({ group: 2, voice: "choir", pitch, length: CHORD, weight: 0.42 })),
    ...pad.map((pitch): Note => ({ group: 1, voice: "bow", pitch: pitch + 12, length: CHORD, weight: 0.4 })),
    { group: 3, voice: "horn", pitch: pad[1], length: CHORD, weight: 0.5 },
  ];
}

/** O último acorde, com todo mundo. */
function finale(): Note[] {
  const long = 34;
  const all = (group: number, voice: Voice, pitches: number[], weight: number) => pitches.map((pitch): Note => ({ group, voice, pitch, length: long, weight }));
  return [...all(0, "bow", [38, 50], 1), ...all(1, "bow", [74, 78, 81, 86], 0.6), ...all(2, "reed", [86, 90], 0.45), ...all(2, "choir", [62, 66, 69], 0.5), ...all(3, "horn", [57, 62, 66, 74], 0.6), ...all(3, "drum", [38], 1), ...all(3, "crash", [0], 1)];
}

/** Quanto cada parte da peça pede: começa baixinho e cresce até o fim. */
export const swellAt = (step: number) => 0.66 + 0.34 * Math.min(1, step / (ROUND * 5)) ** 1.3;
/** No fim a orquestra alarga antes do último acorde. */
export const paceAt = (step: number) => (step < END - 20 ? 1 : 1 - ((step - (END - 20)) / 20) * 0.42);
