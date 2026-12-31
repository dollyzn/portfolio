import { BPM } from "./baton.ts";
import { crownAt, notesAt, paceAt, type Note, type Voice } from "./score.ts";

/** Notas do mesmo naipe, da mesma voz e do mesmo tamanho que começam juntas: soam como uma coisa só, e são preparadas assim. */
export type Block = { key: string; group: number; voice: Voice; weight: number; seconds: number; notes: Note[] };
type Chord = { bass: number; pad: number[] };

/** Quanto dura uma semicolcheia no andamento da peça. */
const secondsAt = (step: number) => 15 / (BPM * paceAt(step));

export function blocksOf(notes: readonly Note[], sixteenth: (note: Note) => number): Block[] {
  const found = new Map<string, Block>();
  for (const note of notes) {
    const { group, voice, length, weight } = note;
    const id = [group, voice, length, weight].join(" ");
    const block = found.get(id);
    if (block) block.notes.push(note);
    else found.set(id, { key: "", group, voice, weight, seconds: length * sixteenth(note), notes: [note] });
  }
  return [...found.values()].map((block) => {
    // Tambor, prato e corda beliscada soam o que soam: o tamanho não muda o trecho.
    const fixed = ["drum", "crash", "pluck"].includes(block.voice);
    const key = [block.voice, fixed ? "" : block.seconds.toFixed(1), ...block.notes.map(({ pitch }) => pitch).sort((a, b) => a - b)].join(" ");
    return { ...block, key };
  });
}

/** O que começa nesta semicolcheia. `full` é a mão pedindo tudo. */
export const blocksAt = (step: number, full: boolean) => blocksOf(full ? [...notesAt(step), ...crownAt(step)] : notesAt(step), () => secondsAt(step));

/** As notas que ficam enquanto a mão está fechada: naipe e altura. */
export const FERMATA = ({ bass, pad }: Chord): [group: number, pitch: number][] => [
  [0, bass],
  [1, pad[1] + 12],
  [1, pad[2] + 12],
  [2, pad[0] + 24],
  [3, pad[0]],
  [3, pad[2]],
];
/** O tamanho da semicolcheia no ataque de quem solta. */
export const hitsAt = 0.19;
export const ATTACK = ({ bass, pad }: Chord, power: number): Note[] => [
  { group: 0, voice: "bow", pitch: bass, length: 5, weight: 1 },
  ...pad.map((pitch): Note => ({ group: 1, voice: "bow", pitch: pitch + 12, length: 5, weight: 0.8 })),
  ...pad.map((pitch): Note => ({ group: 3, voice: "horn", pitch, length: 5, weight: 0.9 })),
  { group: 2, voice: "pluck", pitch: pad[0] + 24, length: 4, weight: 0.8 },
  { group: 3, voice: "drum", pitch: 38, length: 4, weight: 0.6 + power * 0.4 },
  { group: 3, voice: "crash", pitch: 0, length: 4, weight: 0.3 + power * 0.5 },
];
