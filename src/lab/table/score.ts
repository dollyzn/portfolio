import { BAR } from "../audio/transport.ts";

/** As partes da música, na ordem em que os objetos as recebem. */
export const PARTS = ["kick", "bass", "chords", "hat", "piano", "clap", "organ", "voice"] as const;
export type Part = (typeof PARTS)[number];
export const BPM = 121;
export const SWING = 0.14;
/** Quantos objetos tocam ao mesmo tempo. */
export const MOST = 8;

/** Dó menor, em quatro compassos: Cm9, A♭maj9, Fm9, Gm7. */
export const CHORDS = [
  { root: 36, notes: [63, 67, 70, 74] },
  { root: 32, notes: [60, 63, 67, 70] },
  { root: 29, notes: [60, 63, 65, 67] },
  { root: 31, notes: [58, 62, 65, 70] },
] as const;
export const chordAt = (step: number) => Math.floor(step / BAR) % CHORDS.length;

export type Hit = { /** Qual som. */ sound: "kick" | "sub" | "bass" | "stab" | "pad" | "hat" | "open" | "shaker" | "clap" | "rim" | "piano" | "organ" | "voice"; note?: number; /** De 0 a 1. */ loud: number; /** Em passos. */ long?: number };
/** Um jeito de tocar: os passos do compasso, com força de 1 a 9. O ponto é silêncio. */
type Line = string;
const at = (line: Line, step: number) => (line[step % line.length] === "." ? 0 : Number(line[step % line.length]) / 9);

/** Quatro jeitos de tocar cada parte, da esquerda para a direita da mesa: do mais simples ao mais cheio. */
const LINES: Record<Exclude<Part, "bass" | "piano" | "organ">, readonly [Line, Line, Line, Line]> = {
  kick: ["9...9...9...9...", "9...9...9...9..4", "9...9...9..49...9...9..39...9.5.", "9.....9...9..4..9.....9...9.5..."],
  chords: ["9...............", "..8...6.......7.", "8..7..7....6....", "..7...7...7...76"],
  hat: ["..7...7...7...7.", "3.7.3.7.3.7.3.73", "5374537453745376", "6.7357.46.7357.7"],
  clap: ["....8.......8...", "....8.......8..3", "...7..7...7.7...", "....8..3....8.56"],
  voice: ["7...............................", "......7.........", "7.....5.........", "..6...5.....6..."],
};
/** O baixo fala em graus: 0 é a fundamental, 12 é a oitava, 10 e 7 são os de passagem. No acorde maior, o 10 vira 11. */
const BASS: readonly (readonly [step: number, up: number, long: number, loud: number])[][] = [
  [[0, 0, 6, 9], [10, 0, 4, 7]],
  [[2, 0, 2, 8], [6, 0, 2, 7], [10, 0, 2, 8], [14, 12, 2, 6]],
  [[0, 0, 3, 9], [3, 0, 2, 6], [6, 12, 2, 7], [9, 10, 2, 6], [11, 7, 3, 7]],
  [[0, 0, 1, 9], [2, 12, 1, 6], [3, 0, 2, 7], [6, 10, 2, 7], [8, 0, 1, 7], [10, 12, 2, 8], [13, 7, 1, 6], [14, 10, 2, 7]],
];
/** Os que cantam sobem e descem nas notas do acorde: o índice passa do fim e vira a oitava de cima. */
const PIANO: readonly (readonly [step: number, which: number, loud: number])[][] = [
  [[0, 2, 6], [6, 3, 5], [12, 1, 5]],
  [[0, 0, 6], [3, 2, 5], [6, 3, 6], [10, 4, 6], [14, 3, 5]],
  [[0, 4, 7], [2, 3, 5], [4, 2, 5], [7, 4, 6], [10, 5, 7], [12, 3, 5], [15, 2, 5]],
  [[0, 4, 7], [1, 5, 4], [3, 6, 7], [5, 5, 5], [6, 4, 6], [8, 3, 5], [10, 6, 7], [11, 5, 5], [13, 4, 6], [14, 3, 5]],
];
const ORGAN: typeof PIANO = [
  [[4, 3, 6]],
  [[3, 3, 7], [6, 3, 6], [11, 2, 6]],
  [[0, 3, 7], [3, 4, 6], [6, 3, 7], [9, 2, 6], [12, 3, 6]],
  [[2, 4, 7], [3, 4, 5], [5, 3, 6], [7, 4, 6], [10, 5, 7], [11, 4, 5], [13, 3, 6]],
];
const climb = (notes: readonly number[], which: number) => notes[which % notes.length] + 12 * Math.floor(which / notes.length);

export type Player = {
  part: Part;
  /** Da esquerda (-1) à direita (1): escolhe entre os quatro jeitos. */
  x: number;
  /** De perto (0) a longe (1): quem está longe soa mais no fundo da sala. */
  far: number;
};
export const styleOf = (x: number) => Math.max(0, Math.min(3, Math.floor(((x + 1) / 2) * 4)));

/** O que uma parte toca neste passo, sozinha. */
export function play(part: Part, style: number, step: number): Hit[] {
  const bar = step % BAR;
  const chord = CHORDS[chordAt(step)];
  if (part === "bass") return BASS[style].filter(([from]) => from === bar).map(([, up, long, loud]) => ({ sound: "bass", note: chord.root + (up === 10 && chord.root === 32 ? 11 : up), long, loud: loud / 9 }));
  if (part === "piano") return PIANO[style].filter(([from]) => from === bar).map(([, which, loud]) => ({ sound: "piano", note: climb(chord.notes, which) + 12, long: 3, loud: loud / 9 }));
  if (part === "organ") return ORGAN[style].filter(([from]) => from === bar).map(([, which, loud]) => ({ sound: "organ", note: climb(chord.notes, which), long: 2, loud: loud / 9 }));
  const loud = at(LINES[part][style], step);
  if (!loud) return [];
  if (part === "chords") return [{ sound: style ? "stab" : "pad", note: chordAt(step), loud }];
  if (part === "hat") return [{ sound: bar % 4 === 2 && style !== 2 ? "open" : style === 2 ? "shaker" : "hat", loud }];
  if (part === "clap") return [{ sound: style === 2 ? "rim" : "clap", loud }];
  if (part === "voice") return [{ sound: "voice", note: chord.notes[bar < 6 ? 2 : 1], loud }];
  return [{ sound: "kick", loud }];
}

/** Os sons curtos, que repetem uma frase como quem responde. */
const TALKS: Record<Part, (step: number, loud: number) => Hit> = {
  kick: (_, loud) => ({ sound: "kick", loud }),
  bass: (step, loud) => ({ sound: "bass", note: CHORDS[chordAt(step)].root + (step % 3 ? 12 : 0), long: 2, loud }),
  chords: (step, loud) => ({ sound: "stab", note: chordAt(step), loud }),
  hat: (step, loud) => ({ sound: step % 2 ? "hat" : "open", loud }),
  piano: (step, loud) => ({ sound: "piano", note: climb(CHORDS[chordAt(step)].notes, 3 + (step % 3)) + 12, long: 2, loud }),
  clap: (_, loud) => ({ sound: "rim", loud }),
  organ: (step, loud) => ({ sound: "organ", note: climb(CHORDS[chordAt(step)].notes, 2 + (step % 4)), long: 2, loud }),
  voice: (step, loud) => ({ sound: "voice", note: CHORDS[chordAt(step)].notes[step % 2 ? 2 : 1], loud }),
};
/**
 * Dois objetos perto um do outro conversam: na primeira metade do compasso fala o primeiro, e na segunda o
 * outro repete o ritmo dele com a própria voz. O bumbo não para nunca: quem conversa com ele entra nos vãos.
 */
export function talk(one: Player, two: Player, step: number): { one: Hit[]; two: Hit[] } {
  const [first, second] = PARTS.indexOf(one.part) <= PARTS.indexOf(two.part) ? [one, two] : [two, one];
  const half = BAR / 2;
  const bar = step % BAR;
  let said: [Hit[], Hit[]];
  if (first.part === "kick") said = [play("kick", styleOf(first.x), step), step % 4 === 2 || bar === 15 ? [TALKS[second.part](step, 0.8)] : []];
  else {
    // A frase é a primeira metade do que o primeiro toca. Vazia demais, ganha um empurrão.
    const phrase = (at: number) => (play(first.part, Math.max(1, styleOf(first.x)), step - bar + at)[0]?.loud ?? 0) || (at === 3 ? 0.5 : 0);
    said = bar < half ? [play(first.part, Math.max(1, styleOf(first.x)), step), []] : [[], phrase(bar - half) ? [TALKS[second.part](step, phrase(bar - half) * 0.95)] : []];
  }
  return first === one ? { one: said[0], two: said[1] } : { one: said[1], two: said[0] };
}

/** Quem conversa com quem: cada um com o mais próximo, e só um por vez. `near` diz a distância de borda a borda. */
export function pairs(count: number, near: (one: number, two: number) => number, reach: (one: number, two: number) => number): [number, number][] {
  const all: [number, number, number][] = [];
  for (let one = 0; one < count; one++) for (let two = one + 1; two < count; two++) if (near(one, two) < reach(one, two)) all.push([near(one, two), one, two]);
  const busy = new Set<number>();
  const found: [number, number][] = [];
  for (const [, one, two] of all.sort((a, b) => a[0] - b[0])) {
    if (busy.has(one) || busy.has(two)) continue;
    busy.add(one).add(two);
    found.push([one, two]);
  }
  return found;
}
/** O giro vira o filtro: no meio, aberto como nasceu; para a esquerda fecha, para a direita abre de vez. */
export const cutOf = (turn: number) => {
  const part = Math.max(-1, Math.min(1, Math.atan2(Math.sin(turn), Math.cos(turn)) / 2.4));
  return part < 0 ? 4200 * (190 / 4200) ** -part : 4200 * (15000 / 4200) ** part;
};
