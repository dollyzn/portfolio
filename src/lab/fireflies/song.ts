import { BAR, type Layer } from "./swarm.ts";

export type Voice = "kick" | "frog" | "cricket" | "open" | "shaker" | "bass" | "organ" | "blade" | "pad";
/** Um som da música. `long` em semicolcheias. */
export type Hit = { voice: Voice; loud: number; /** Em MIDI. */ note?: number; long?: number; /** Qual acorde, para quem toca o acorde inteiro. */ chord?: number };

/** Fá menor, quatro compassos que dão a volta. */
export const CHORDS = [
  { root: 41, notes: [56, 60, 63, 67] },
  { root: 34, notes: [56, 60, 61, 65] },
  { root: 37, notes: [56, 60, 63, 65] },
  { root: 36, notes: [55, 58, 60, 63] },
] as const;
/** A nota que cada vaga-lume pisca sozinho, antes de achar os outros. Juntas, são o acorde de casa. */
export const CALLS = [72, 75, 79, 84, 87, 80] as const;
export const TWISTS = 3;

/** Passo, quanto sobe da raiz, quanto dura. */
const BASS: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 0, 2.5], [3, 0, 1.5], [6, 12, 1.2], [10, 0, 2], [13, 7, 1.5]],
  [[2, 0, 2], [6, 0, 2], [10, 12, 1.5], [14, 7, 1.8]],
  [[0, 0, 1.4], [3, 12, 1], [7, 0, 2], [10, 7, 1], [11, 12, 1], [14, 0, 1.6]],
];
/** Passo, duração, força. */
const COMP: readonly (readonly (readonly [number, number, number])[])[] = [
  [[3, 1.5, 0.9], [10, 2.4, 1]],
  [[2, 1.2, 0.85], [5, 1, 0.6], [11, 2.6, 1]],
  [[0, 1, 0.7], [3, 1, 0.9], [6, 2.2, 1], [14, 1.2, 0.7]],
];
/** Passo em dois compassos e a nota. Só fá, lá bemol, si bemol, dó e mi bemol: cai bem em qualquer dos quatro acordes. */
const KEYS: readonly (readonly (readonly [number, number, number])[])[] = [
  [[2, 72, 0.8], [5, 75, 0.9], [8, 77, 1], [14, 75, 0.7], [18, 72, 0.9], [21, 70, 0.7], [24, 68, 1]],
  [[0, 84, 0.9], [3, 80, 0.7], [6, 82, 0.9], [11, 77, 0.8], [16, 80, 1], [22, 75, 0.7], [27, 77, 0.9]],
  [[4, 77, 0.7], [6, 80, 0.8], [7, 82, 0.9], [12, 84, 1], [19, 82, 0.8], [23, 80, 0.7], [26, 77, 0.9], [30, 75, 0.6]],
];

/** O que uma parte toca em um passo. O mesmo passo dá sempre o mesmo som, em qualquer aparelho. */
export function hitsOf(layer: Layer, step: number, twist = 0): Hit[] {
  const bar = Math.floor(step / BAR);
  const spot = ((step % BAR) + BAR) % BAR;
  const which = ((bar % CHORDS.length) + CHORDS.length) % CHORDS.length;
  const chord = CHORDS[which];
  const way = ((twist % TWISTS) + TWISTS) % TWISTS;
  // De dezesseis em dezesseis compassos, o último segura o bumbo para o próximo entrar maior.
  const breath = bar % 16 === 15 && spot >= 8;
  switch (layer) {
    case "drums": {
      const hits: Hit[] = [];
      if (spot % 4 === 0 && !breath) hits.push({ voice: "kick", loud: 1 });
      if (spot === 4 || spot === 12) hits.push({ voice: "frog", loud: 0.62 });
      if ((way === 1 && spot === 15) || (way === 2 && (spot === 7 || spot === 14))) hits.push({ voice: "frog", loud: 0.3, note: 5 });
      return hits;
    }
    case "hats": {
      const hits: Hit[] = [{ voice: "shaker", loud: [0.4, 0.2, 0.5, 0.28][spot % 4] }];
      if (spot % 4 === 2) hits.push({ voice: "open", loud: 0.55 });
      if ([[3, 11], [6, 14], [1, 7, 11]][way].includes(spot)) hits.push({ voice: "cricket", loud: 0.5 });
      return hits;
    }
    case "bass":
      return BASS[way].filter(([at]) => at === spot).map(([, up, long]) => ({ voice: "bass", loud: 1, note: chord.root + up, long }));
    case "chords":
      return COMP[way].filter(([at]) => at === spot).map(([, long, loud]) => ({ voice: "organ", loud, long, chord: which }));
    case "keys": {
      // Fala em dois compassos e escuta nos outros dois, menos no jeito mais falante.
      if (way !== 2 && bar % 4 >= 2) return [];
      const where = (((bar % 2) + 2) % 2) * BAR + spot;
      return KEYS[way].filter(([at]) => at === where).map(([, note, loud]) => ({ voice: "blade", loud, note, long: 3 }));
    }
    case "pad":
      return spot === 0 ? [{ voice: "pad", loud: 1, long: BAR, chord: which }] : [];
  }
}
