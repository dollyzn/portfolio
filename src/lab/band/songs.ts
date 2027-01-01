export const PLAYERS = ["drums", "bass", "melody", "choir"] as const;
export type Player = (typeof PLAYERS)[number];
export const STYLES = ["deep", "piano", "slow", "samba", "baile", "waltz"] as const;
export type Style = (typeof STYLES)[number];

/** Tempos em dezesseis avos a partir do começo, notas em números de piano. */
export type Drum = "kick" | "snare" | "hat" | "open" | "tick" | "own";
export type Hit = { at: number; kind: Drum; loud: number };
export type Note = { at: number; note: number; long: number; loud: number };
/** Um pedaço do som da pessoa. Com `note`, sobe ou desce até ela; com `sung`, a nota se sustenta. `whole` é a gravação inteira, intocada. */
export type Chop = { at: number; long: number; bit: number; note: number | null; loud: number; sung?: boolean; whole?: boolean };
export type Chord = { at: number; long: number; root: number; /** Como se escreve: "m7", "maj7". */ sign: string; notes: number[] };
export type Song = {
  style: Style;
  bpm: number;
  swing: number;
  /** Quantos dezesseis avos cabem em um compasso: 16, ou 12 na valsa. */
  bar: number;
  bars: number;
  /** A nota que é a casa, de 0 a 11, e se a escala é menor. */
  key: number;
  minor: boolean;
  chords: Chord[];
  hits: Hit[];
  bass: Note[];
  choir: Note[];
  melody: Chop[];
  /** Os compassos em que a pessoa fica sozinha. */
  alone: number[];
};

export const stepsOf = ({ bar, bars }: Pick<Song, "bar" | "bars">) => bar * bars;
/** Quanto dura um dezesseis avos, em segundos. */
export const stepOf = (bpm: number) => 60 / bpm / 4;
/** O segundo em que um tempo cai. Com balanço, os ímpares atrasam. */
export const timeOf = ({ bpm, swing }: Pick<Song, "bpm" | "swing">, at: number) => (at + (Math.floor(at) % 2 ? swing : 0)) * stepOf(bpm);
export const lengthOf = (song: Pick<Song, "bpm" | "bar" | "bars">) => stepsOf(song) * stepOf(song.bpm);
