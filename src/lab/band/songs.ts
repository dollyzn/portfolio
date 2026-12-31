export const PLAYERS = ["drums", "bass", "melody", "choir"] as const;
export type Player = (typeof PLAYERS)[number];
export const STYLES = ["disco", "baile", "samba", "sunday"] as const;
export type Style = (typeof STYLES)[number];

export type Hit = { at: number; kind: "kick" | "snare" | "hat"; loud: number };
/** Tempos em dezesseis avos, notas em números de piano. */
export type Note = { at: number; note: number; long: number; loud: number };
export type Song = { bpm: number; swing: number; hits: Hit[]; bass: Note[]; melody: Note[]; choir: Note[] };

/** Quatro compassos de dezesseis: depois a música volta ao começo. */
export const STEPS = 64;

/** Uma linha de bateria: `x` forte, `o` fraco, `.` nada. Repete até encher a música. */
const beat = (kind: Hit["kind"], line: string): Hit[] =>
  Array.from({ length: STEPS }, (_, at) => ({ at, kind, mark: line[at % line.length] }))
    .filter(({ mark }) => mark !== ".")
    .map(({ at, mark }) => ({ at, kind, loud: mark === "x" ? 1 : 0.5 }));

/** "tempo:nota:tamanho", com as notas pelo número. */
const tune = (line: string, loud = 1): Note[] =>
  line
    .trim()
    .split(/\s+/)
    .map((one) => one.split(":").map(Number))
    .map(([at, note, long]) => ({ at, note, long, loud }));
/** O mesmo desenho de baixo em cima da nota de cada compasso. */
const walk = (roots: number[], shape: [number, number, number, number?][]): Note[] => roots.flatMap((root, bar) => shape.map(([at, up, long, loud = 1]) => ({ at: bar * 16 + at, note: root + up, long, loud })));
const chords = (all: number[][], shape: [number, number][]): Note[] => all.flatMap((notes, bar) => shape.flatMap(([at, long]) => notes.map((note) => ({ at: bar * 16 + at, note, long, loud: 0.8 }))));

export const SONGS: Record<Style, Song> = {
  disco: {
    bpm: 118,
    swing: 0,
    hits: [...beat("kick", "x...x...x...x..."), ...beat("snare", "....x.......x..."), ...beat("hat", "o.x.o.x.o.x.o.xo")],
    bass: walk([45, 41, 48, 43], [[0, 0, 2], [2, 12, 1.5, 0.8], [4, 0, 2], [6, 12, 1.5, 0.8], [8, 0, 2], [10, 12, 1.5, 0.8], [12, 0, 1.5], [13, 0, 1], [14, 12, 1.5, 0.9]]),
    melody: tune("0:69:3 4:72:2 6:76:4 10:74:2 12:72:3 16:69:3 20:72:2 22:77:4 26:76:2 28:74:3 32:67:3 36:72:2 38:76:4 42:79:2 44:76:3 48:74:3 52:71:2 54:67:4 58:69:2 60:71:3"),
    choir: chords([[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]], [[2, 2], [6, 2], [10, 2], [14, 2]]),
  },
  baile: {
    bpm: 130,
    swing: 0,
    hits: [...beat("kick", "x.......x.x....."), ...beat("snare", "...x..x.....x..."), ...beat("hat", "..o...o...o...oo")],
    bass: walk([38, 38, 46, 36], [[0, 0, 3], [8, 0, 1.6], [10, 0, 3], [14, 12, 1.4, 0.7]]),
    melody: tune("0:74:1.4 2:74:1.4 3:77:1.4 6:74:2 8:72:1.4 10:74:3 16:74:1.4 18:74:1.4 19:77:1.4 22:79:2 24:77:1.4 26:74:3 32:74:1.4 34:74:1.4 35:77:1.4 38:74:2 40:72:1.4 42:70:3 48:72:1.4 50:72:1.4 51:76:1.4 54:79:2 56:76:1.4 58:72:2 61:73:2"),
    choir: chords([[62, 65, 69], [62, 65, 69], [58, 62, 65], [60, 64, 67]], [[3, 2.4], [6, 2], [12, 3]]),
  },
  samba: {
    bpm: 102,
    swing: 0.08,
    hits: [...beat("kick", "o.......x......."), ...beat("snare", "x.o.x.xo.o.x.xo."), ...beat("hat", "xoooxoooxoooxooo")],
    bass: walk([36, 45, 38, 43], [[0, 0, 3], [3, 7, 1, 0.7], [4, 7, 3], [7, 0, 1, 0.7], [8, 0, 3], [11, 7, 1, 0.7], [12, 7, 3]]),
    melody: tune("0:76:2 3:76:1.4 5:79:2.4 8:76:2 11:74:1.4 13:72:2.4 16:72:2 19:72:1.4 21:76:2.4 24:72:2 27:71:1.4 29:69:2.4 32:69:2 35:72:1.4 37:77:2.4 40:76:2 43:74:1.4 45:72:2.4 48:71:2 51:74:1.4 53:77:2.4 56:74:2 59:71:1.4 61:74:2.4"),
    choir: chords([[60, 64, 67], [60, 64, 69], [57, 62, 65], [59, 62, 65]], [[2, 1.4], [5, 1.4], [8, 1.4], [11, 1.4], [14, 1.4]]),
  },
  sunday: {
    bpm: 78,
    swing: 0.2,
    hits: [...beat("kick", "x......o..x....."), ...beat("snare", "....x.......x..."), ...beat("hat", "x.o.x.o.x.o.x.oo")],
    bass: walk([41, 40, 38, 36], [[0, 0, 6], [7, 0, 2, 0.7], [10, 7, 4]]),
    melody: tune("2:76:3 6:72:2 8:69:6 18:74:3 22:71:2 24:67:6 34:72:3 38:69:2 40:65:4 45:67:2 48:64:4 54:67:2 56:72:6"),
    choir: chords([[57, 60, 64], [55, 59, 62], [57, 60, 65], [55, 59, 64]], [[0, 7], [8, 6]]),
  },
};

/** Quanto dura um dezesseis avos, em segundos. */
export const stepOf = (bpm: number) => 60 / bpm / 4;
/** O segundo em que um tempo cai. Com balanço, os ímpares atrasam. */
export const timeOf = ({ bpm, swing }: Pick<Song, "bpm" | "swing">, at: number) => (at + (Math.floor(at) % 2 ? swing : 0)) * stepOf(bpm);
export const lengthOf = ({ bpm }: Pick<Song, "bpm">) => STEPS * stepOf(bpm);
