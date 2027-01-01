import type { Heard, Kind } from "./hear.ts";
import { stepOf, stepsOf, type Chord, type Drum, type Song, type Style } from "./songs.ts";

/** Sorte com semente: o mesmo som, na mesma versão, dá sempre a mesma música. */
export function createDice(seed: number, version = 0) {
  let state = seed >>> 0 || 1;
  const roll = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mix = Math.imul(state ^ (state >>> 15), 1 | state);
    mix = (mix + Math.imul(mix ^ (mix >>> 7), 61 | mix)) ^ mix;
    return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296;
  };
  // Outra versão anda uma casa em cada lista: nunca cai de novo na mesma escolha.
  return { roll, pick: <T>(from: readonly T[]): T => from[(Math.floor(roll() * from.length) + version) % from.length] };
}
const seedOf = ({ bits, seconds, bright, note }: Heard) => Math.round(bits.reduce((sum, { from, to, note: own }) => sum * 31 + from * 97 + to * 53 + (own ?? 7) * 11, seconds * 100) + bright * 991 + (note ?? 0) * 17);

/** Que música combina com cada som. A pessoa pode trocar. */
export function styleFor({ kind, bits, loud, bright, range, rise }: Heard): Style {
  const likes: Record<Kind, Style> = { clap: bits.length > 3 ? "samba" : "baile", knock: "deep", whistle: "waltz", held: loud > 0.7 && bright > 0.5 ? "piano" : "slow", talk: "samba", bell: "piano", air: "deep" };
  // A fala muda de música com o jeito: pergunta e exclamação sobem, frase reta e grave desce.
  if (kind === "talk") return rise > 3 || (loud > 0.6 && bits.length < 3) ? "piano" : range < 3.5 ? "deep" : "samba";
  return likes[kind];
}

/** A faixa de andamento de cada estilo, e o tamanho da peça. */
const SHAPES: Record<Style, { slowest: number; fastest: number; swing: number; bar: number; bars: number }> = {
  deep: { slowest: 117, fastest: 123, swing: 0.12, bar: 16, bars: 16 },
  piano: { slowest: 125, fastest: 130, swing: 0, bar: 16, bars: 16 },
  slow: { slowest: 64, fastest: 80, swing: 0.1, bar: 16, bars: 8 },
  samba: { slowest: 92, fastest: 108, swing: 0.07, bar: 16, bars: 12 },
  baile: { slowest: 132, fastest: 142, swing: 0, bar: 16, bars: 16 },
  waltz: { slowest: 144, fastest: 178, swing: 0, bar: 12, bars: 24 },
};

/** O ritmo que a pessoa fez, dobrado ou cortado ao meio até caber no estilo. Som de um pedaço só usa o próprio tamanho. */
export function tempoOf({ bits, seconds }: Heard, style: Style, turn = 0) {
  const { slowest, fastest } = SHAPES[style];
  const gaps = bits.slice(1).map(({ from }, at) => from - bits[at].from).toSorted((a, b) => a - b);
  let bpm = 60 / Math.max(0.05, gaps.length ? gaps[gaps.length >> 1] : seconds);
  while (bpm < slowest * 0.75) bpm *= 2;
  while (bpm > fastest * 1.34) bpm /= 2;
  // Dentro da faixa vale como veio. Fora dela, a distância vira lugar na faixa: sons diferentes não caem todos na borda.
  if (bpm < slowest || bpm > fastest) bpm = slowest + ((Math.abs(bpm * 7.3) % 1) * 0.8 + 0.1) * (fastest - slowest);
  const span = fastest - slowest;
  return Math.round(slowest + ((bpm - slowest + turn * span * 0.38) % (span + 0.001)));
}

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
type Shape = readonly [root: number, sign: string, ...notes: number[]];
const m7 = (root: number): Shape => [root, "m7", 0, 3, 7, 10];
const m9 = (root: number): Shape => [root, "m9", 0, 3, 7, 10, 14];
const maj7 = (root: number): Shape => [root, "maj7", 0, 4, 7, 11];
const maj9 = (root: number): Shape => [root, "maj9", 0, 4, 7, 11, 14];
const dom = (root: number): Shape => [root, "7", 0, 4, 7, 10];
const maj = (root: number): Shape => [root, "", 0, 4, 7];
const min = (root: number): Shape => [root, "m", 0, 3, 7];
const add9 = (root: number): Shape => [root, "add9", 0, 4, 7, 14];

/** Sequências comuns de cada estilo, em semitons a partir da casa. Uma por compasso. */
const WALKS: Record<Style, { minor: Shape[][]; major: Shape[][] }> = {
  deep: {
    minor: [[m9(0), m9(0), maj7(8), m7(7)], [m9(0), m9(5)], [maj9(8), m7(7), m9(0), m9(0)], [m9(5), m7(7), maj7(8), m9(0)], [m9(0), maj9(3), m9(5), maj7(8)]],
    major: [[m9(9), maj9(5), m7(4), m9(9)], [maj9(5), m7(4), m9(2), m9(9)], [m9(2), m7(9)]],
  },
  piano: {
    minor: [[min(0), maj(8), maj(3), maj(10)], [min(0), maj(10), maj(8), maj(10)], [maj(8), maj(10), min(0), min(0)], [min(0), min(5), maj(8), maj(10)]],
    major: [[maj(0), maj(7), min(9), maj(5)], [maj(5), maj(7), min(9), maj(0)], [min(9), maj(5), maj(0), maj(7)], [maj(0), min(4), maj(5), maj(7)], [add9(5), maj(0), maj(7), min(9)]],
  },
  slow: {
    minor: [[m9(0), maj7(8), maj9(3), dom(10)], [m7(0), m7(5), maj7(8), m7(7)], [maj9(8), m7(7), m9(5), m9(0)]],
    major: [[maj9(0), m7(9), m9(2), dom(7)], [maj9(5), m7(4), m9(2), maj9(0)], [maj7(0), m7(4), maj9(5), m7(5)]],
  },
  samba: {
    minor: [[m7(0), m7(5), dom(7), m7(0)], [m7(0), dom(10), maj7(3), dom(7)], [m7(5), dom(7), m7(0), dom(0)]],
    major: [[maj7(0), dom(9), m7(2), dom(7)], [m7(2), dom(7), m7(4), dom(9)], [maj7(0), m7(9), m7(2), dom(7)], [maj7(5), m7(5), maj7(0), dom(7)]],
  },
  baile: {
    minor: [[min(0), min(0), min(0), maj(8)], [min(0), maj(10)], [min(0), min(0), maj(1), min(0)], [min(0), min(5), min(0), maj(7)]],
    major: [[min(9), min(9), min(9), maj(5)], [min(9), maj(7)]],
  },
  waltz: {
    minor: [[min(0), min(5), dom(7), min(0), min(5), maj(3), dom(7), min(0)], [min(0), dom(7), min(0), dom(0), min(5), min(0), dom(7), min(0)]],
    major: [[maj(0), maj(0), m7(2), dom(7), m7(2), dom(7), maj(0), dom(7)], [maj(0), min(9), min(2), dom(7), min(4), maj(5), dom(7), maj(0)], [maj(0), dom(9), min(2), dom(7), maj(0), maj(5), dom(7), maj(0)]],
  },
};

/** Uma linha de bateria: `x` forte, `o` fraco, `.` nada. */
const LINES: Record<Style, Partial<Record<Drum, string[]>>> = {
  deep: { kick: ["x...x...x...x..."], snare: ["....x.......x...", "....x.......x..o"], open: ["..x...x...x...x."], hat: ["o..oo..oo..oo..o", "o.o.o.o.o.o.o.oo"], tick: ["...o......o..o..", "......o...o....o"] },
  piano: { kick: ["x...x...x...x..."], snare: ["....x.......x..."], open: ["..x...x...x...x."], hat: ["oooooooooooooooo", "o.ooo.ooo.ooo.oo"] },
  slow: { kick: ["x.........o.....", "x......o........"], snare: ["....o.......o...", "........o......."], hat: ["o.o.o.o.o.o.o.o.", "o...o.o.o...o.oo"] },
  samba: { kick: ["o.......x.......", "o......ox......."], hat: ["xooxxooxxooxxoox"], tick: ["x.x.xx.x.x.x.xx.", "x.xx.x.x.xx.x.x.", ".x.x.xx.x.x.xx.x"], snare: ["....o.......o..o"] },
  baile: { kick: ["x.......x.x.....", "x...x...x.x....."], snare: ["...x..x.....x...", "...x..x....x..x."], tick: ["..o..o.o..o..o.o", "o.oo..o.o.oo..o."], hat: ["..o...o...o...o."] },
  waltz: { kick: ["x..........."], hat: ["....o...o...", "....o...o.o."], tick: ["........o..."] },
};
/** Onde os acordes batem, em cada estilo: tempo e tamanho. */
const STABS: Record<Style, [number, number][][]> = {
  deep: [[[3, 1.5], [6, 1.5], [11, 1.5]], [[2, 1.5], [5, 1.5], [10, 3]], [[0, 1.5], [3, 1.5], [10, 1.5], [13, 1.5]]],
  piano: [[[0, 2.6], [3, 2.6], [6, 2], [8, 1.6], [11, 2.6], [14, 1.8]], [[0, 1.8], [2, 1.8], [5, 2.6], [8, 1.8], [10, 1.8], [13, 2.6]], [[0, 2.6], [3, 2.6], [6, 3.6], [10, 1.8], [12, 1.8], [14, 1.8]]],
  slow: [[[0, 15]], [[0, 9], [10, 5]]],
  samba: [[[0, 1.6], [3, 1.6], [6, 1.6], [10, 1.6], [13, 1.6]], [[2, 1.6], [5, 1.6], [8, 1.4], [11, 1.6], [14, 1.6]]],
  baile: [[[0, 1.6], [6, 1.6]], [[3, 1.2], [6, 1.2], [12, 1.2]]],
  waltz: [[[4, 2.4], [8, 2.4]]],
};
const BASSES: Record<Style, [at: number, up: number, long: number, loud?: number][][]> = {
  deep: [[[0, 0, 2.6], [3, 0, 1.2, 0.7], [6, 0, 2.6], [10, 7, 1.4, 0.8], [13, 12, 1.4, 0.8]], [[2, 0, 1.6], [6, 0, 1.6], [7, 12, 1, 0.7], [10, 0, 3], [14, 10, 1.6, 0.7]]],
  piano: [[2, 6, 10, 14].map((at) => [at, 0, 1.7] as [number, number, number]), [[2, 0, 1.6], [4, 0, 1], [6, 12, 1.6], [10, 0, 1.6], [12, 0, 1], [14, 12, 1.6]]],
  slow: [[[0, 0, 9], [10, 7, 5, 0.7]], [[0, 0, 13]]],
  samba: [[[0, 0, 2.6], [3, 7, 1, 0.7], [4, 7, 3], [7, 0, 1, 0.7], [8, 0, 2.6], [11, 7, 1, 0.7], [12, 7, 3]]],
  baile: [[[0, 0, 3], [8, 0, 1.6], [10, 0, 3.4]], [[0, 0, 5], [6, 0, 1.4], [10, 0, 5]]],
  waltz: [[[0, 0, 3.6]]],
};
/** O desenho de uma melodia para quem deu uma nota só, em tempos e tamanhos. */
const PHRASES: Record<Style, [number, number][][]> = {
  deep: [[[0, 3], [6, 2], [10, 4]], [[4, 2], [7, 2], [12, 3]]],
  piano: [[[0, 3], [3, 3], [6, 2], [8, 6]], [[2, 2], [4, 2], [7, 3], [12, 4]]],
  slow: [[[0, 7], [8, 4], [12, 3]], [[2, 5], [8, 7]], [[0, 12]]],
  samba: [[[0, 1.6], [3, 1.6], [5, 2.6], [10, 1.6], [13, 2.4]], [[2, 1.6], [4, 1.6], [7, 3], [12, 3]]],
  baile: [[[0, 1.4], [2, 1.4], [3, 1.4], [6, 2], [10, 1.4], [12, 2]], [[0, 1.4], [3, 1.4], [6, 1.4], [8, 1.4], [11, 1.4], [14, 1.4]]],
  waltz: [[[0, 7], [8, 3.6]], [[0, 3.6], [4, 3.6], [8, 3.6]], [[0, 11]]],
};

/** O que cada compasso faz. "alone" é a pessoa sozinha, "light" é a entrada, "still" tira o chão, "rise" empurra. */
type Scene = "alone" | "light" | "full" | "still" | "rise" | "peak";
const plan = (text: string) => text.split(" ").flatMap((part) => Array<Scene>(Number(part.slice(1)) || 1).fill(({ a: "alone", l: "light", f: "full", s: "still", r: "rise", p: "peak" } as const)[part[0] as "a"]));
const PLANS: Record<Style, string[]> = {
  deep: ["a1 l3 f4 s2 r2 p4", "a1 l1 f6 s3 r1 p4"],
  piano: ["a1 l1 f4 s4 r2 p4", "a1 s3 r2 p4 s1 r1 p4"],
  slow: ["a1 l3 f2 p2", "a1 l2 f2 s1 p2"],
  samba: ["a1 l3 f4 s1 p3", "a1 l1 f5 s1 r1 p3"],
  baile: ["a1 r1 p6 s1 r1 p6", "a1 l2 r1 p5 s2 r1 p4"],
  waltz: ["a2 l6 f8 p8", "a2 l6 f7 s1 p8"],
};
/** Quem toca em cada cena. */
const PLAYS: Record<Scene, { drums: Drum[]; bass: boolean; choir: number }> = {
  alone: { drums: [], bass: false, choir: 0 },
  light: { drums: ["kick", "hat", "tick"], bass: false, choir: 0.7 },
  full: { drums: ["kick", "snare", "hat", "tick", "own"], bass: true, choir: 0.85 },
  still: { drums: [], bass: false, choir: 1 },
  rise: { drums: ["snare", "own"], bass: false, choir: 1 },
  peak: { drums: ["kick", "snare", "hat", "open", "tick", "own"], bass: true, choir: 1 },
};

const mod = (value: number, by: number) => ((value % by) + by) % by;
/** A nota mais perto de `from` que pertence a este grupo de doze. */
const nearest = (from: number, classes: readonly number[]) => {
  let best = Math.round(from);
  let least = Infinity;
  for (let note = Math.floor(from) - 7; note <= from + 7; note++) if (classes.includes(mod(note, 12)) && Math.abs(note - from) < least) [best, least] = [note, Math.abs(note - from)];
  return best;
};
/** Sobe ou desce de oitava até caber. */
const fold = (note: number, low: number) => low + mod(note - low, 12);

/** Do som para a música: tom, andamento, acordes, bateria, melodia e estrutura saem do que foi ouvido. */
export function compose(heard: Heard, style: Style = styleFor(heard), version = 0): Song {
  const dice = createDice(seedOf(heard), version);
  const { bits } = heard;
  const { swing, bar } = SHAPES[style];
  const bpm = tempoOf(heard, style, version);
  const step = stepOf(bpm);

  // A nota da pessoa vira a casa. Sem nota, quem decide é o brilho: som escuro, tom grave.
  const home = heard.note === null ? 36 + Math.round(heard.bright * 29 + heard.seconds * 13) : heard.note;
  // Sobe ou é brilhante: maior. Desce, é escuro ou baixinho: menor.
  const mood = heard.bright - 0.38 + heard.rise * 0.05 + (heard.loud - 0.5) * 0.3 + (dice.roll() - 0.5) * 0.1 + (version % 2 ? 0.16 : 0);
  const minor = style === "baile" || style === "deep" ? true : mood < 0;
  const key = mod(Math.round(home) + (version % 3 === 2 ? 5 : 0), 12);
  const walk = dice.pick(WALKS[style][minor ? "minor" : "major"]);
  const scale = (minor ? MINOR : MAJOR).map((up) => mod(key + up, 12));

  const scenes = plan(dice.pick(PLANS[style]));
  // Quem gravou mais que um compasso se apresenta por inteiro antes de a banda entrar.
  const opening = Math.max(1, Math.min(4, Math.ceil(heard.seconds / (bar * step) - 0.05)));
  while (scenes.filter((scene, at) => scene === "alone" && at < opening).length < opening) scenes.unshift("alone");
  const bars = scenes.length;
  const song: Song = { style, bpm, swing, bar, bars, key, minor, chords: [], hits: [], bass: [], choir: [], melody: [], alone: scenes.flatMap((scene, at) => (scene === "alone" ? [at] : [])) };
  const total = stepsOf(song);

  const span = style === "slow" && walk.length === 4 && dice.roll() > 0.6 ? 0.5 : 1;
  for (let at = 0; at < bars / span; at++) {
    const [up, sign, ...notes] = walk[at % walk.length];
    const root = mod(key + up, 12);
    song.chords.push({ at: at * bar * span, long: bar * span, root, sign, notes: notes.map((note) => root + note) });
  }
  const chordAt = (at: number): Chord => song.chords[Math.min(song.chords.length - 1, Math.floor(mod(at, total) / (bar * span)))];

  // O ritmo de quem gravou, na grade: é ele que a percussão da pessoa repete.
  const start = bits[0].from;
  const rhythm = bits.map(({ from, loud }) => ({ at: Math.round((from - start) / step), loud })).filter(({ at }, index, all) => index === 0 || at > all[index - 1].at);
  const reach = Math.max(1, Math.ceil((rhythm.at(-1)!.at + 1) / bar)) * bar;
  const stab = dice.pick(STABS[style]);
  const low = dice.pick(BASSES[style]);
  const kit = Object.fromEntries(Object.entries(LINES[style]).map(([drum, lines]) => [drum, dice.pick(lines!)])) as Partial<Record<Drum, string>>;
  // Som forte pede mais bateria; sussurro tira o que é enfeite.
  const busy = heard.loud > 0.25 || style === "samba" ? 1 : 0.6;

  scenes.forEach((scene, index) => {
    const from = index * bar;
    const plays = PLAYS[scene];
    const turning = scenes[index + 1] !== scene && index + 1 < bars;
    for (const drum of plays.drums) {
      if (drum === "own") continue;
      if (scene === "rise" && drum === "snare") {
        // A subida: cada compasso dobra as batidas do anterior.
        const every = scenes[index + 1] === "rise" ? 4 : 2;
        for (let at = 0; at < bar; at += at >= bar / 2 && every === 2 ? 1 : every) song.hits.push({ at: from + at, kind: "snare", loud: 0.3 + (at / bar) * 0.5 });
        continue;
      }
      const line = kit[drum];
      if (!line) continue;
      [...line].forEach((mark, at) => {
        if (mark === "." || (scene === "light" && drum === "kick" && style === "baile")) return;
        // Antes de uma virada, o último tempo respira.
        if (turning && drum === "kick" && at >= bar - 4 && scene !== "light") return;
        const loud = (mark === "x" ? 1 : 0.5) * (scene === "light" ? 0.75 : 1) * (drum === "hat" || drum === "tick" ? busy : 1);
        song.hits.push({ at: from + at, kind: drum, loud });
      });
    }
    if (plays.drums.includes("own"))
      // Palma e batida viram instrumento de percussão, no ritmo em que vieram.
      for (const { at, loud } of rhythm) for (let turn = 0; turn < bar; turn += reach) if (mod(from, reach) === 0 || reach === bar) if (at + turn < reach) song.hits.push({ at: from + turn + at, kind: "own", loud: (scene === "rise" ? 0.55 : 0.8) * loud });
    if (scene === "alone") return;
    if (plays.bass || (style === "waltz" && scene === "light"))
      for (const [at, up, long, loud = 1] of low) {
        const { root, notes } = chordAt(from + at);
        // A quinta do acorde de verdade: no meio-diminuto ou no menor ela muda.
        const above = up === 7 ? notes[2] - notes[0] : up === 10 ? (notes[3] ?? notes[0] + 12) - notes[0] : up;
        const base = fold(root, style === "waltz" ? 38 : style === "samba" ? 36 : 33);
        song.bass.push({ at: from + at, note: base + (style === "waltz" && index % 2 ? notes[2] - notes[0] : above), long, loud });
      }
    const shape: [number, number][] = scene === "still" && style !== "samba" ? [[0, bar - 1]] : stab;
    for (const [at, long] of shape) {
      const { notes } = chordAt(from + at);
      // As vozes ficam no meio do teclado e andam pouco de um acorde para o outro.
      const placed = [...new Set(notes.slice(notes.length > 4 ? 1 : 0).map((note) => fold(note, style === "piano" ? 57 : style === "waltz" ? 59 : 54)))].toSorted((a, b) => a - b);
      for (const note of placed) song.choir.push({ at: from + at, note, long, loud: plays.choir });
      if (style === "piano" && scene === "peak") song.choir.push({ at: from + at, note: placed[0] + 12, long, loud: 0.8 });
    }
  });

  lead(song, scenes, heard, dice, { reach, scale, chordAt });
  if (scenes.at(-1) === "peak") song.hits.push(...[13, 14, 15].filter((at) => at < bar).map((at) => ({ at: total - bar + at, kind: "snare" as const, loud: 0.5 })));
  song.hits = song.hits.filter(({ at }) => at < total).toSorted((a, b) => a.at - b.at);
  return song;
}

type Around = { reach: number; scale: readonly number[]; chordAt(at: number): Chord };
/** A pessoa: abre sozinha com a gravação inteira, e depois o que ela fez vira o tema. */
function lead(song: Song, scenes: readonly Scene[], heard: Heard, dice: ReturnType<typeof createDice>, { reach, scale, chordAt }: Around) {
  const { bits, kind } = heard;
  const { bar, melody } = song;
  const step = stepOf(song.bpm);
  const total = stepsOf(song);
  const start = bits[0].from;
  const whole = (at: number, loud = 1) => melody.push({ at, long: heard.seconds / step, bit: 0, note: null, loud, whole: true });
  whole(0);
  const many = bits.length > 1;
  const sung = kind === "held" || kind === "bell" || (kind === "whistle" && !many);
  const phrases = PHRASES[song.style];
  const [call, answer] = [dice.pick(phrases), dice.pick(phrases)];
  // De um lado para o outro do acorde, no desenho que a altura da pessoa fez.
  const turns = Array.from({ length: 6 }, () => Math.floor(dice.roll() * 3));
  const longest = bits.reduce((most, bit, at) => (bit.to - bit.from > bits[most].to - bits[most].from ? at : most), 0);

  for (let index = song.alone.length; index < scenes.length; index++) {
    const scene = scenes[index];
    const from = index * bar;
    const odd = (index - song.alone.length) % 2 === 1;
    if (scene === "still" && scenes[index - 1] !== "still") {
      // No respiro a gravação volta inteira, sem mexer em nada.
      whole(from);
      index += Math.max(0, Math.ceil(heard.seconds / step / bar) - 1);
      continue;
    }
    if (scene === "rise") {
      // O começo do som, picado cada vez mais miúdo.
      const every = scenes[index + 1] === "rise" ? 4 : 2;
      for (let at = 0; at < bar; at += at >= bar / 2 && every === 2 ? 1 : every) melody.push({ at: from + at, long: 1, bit: 0, note: bits[0].note === null ? null : nearest(bits[0].note, chordAt(from + at).notes.map((note) => mod(note, 12))), loud: 0.5 + (at / bar) * 0.4 });
      continue;
    }
    if (scene === "light" && odd && song.style !== "waltz") continue;
    if (sung) {
      // Uma nota só: a banda canta com ela, na altura em que ela veio.
      const home = heard.note ?? 60;
      (odd ? answer : call).forEach(([at, long], turn) => {
        const tones = chordAt(from + at).notes.map((note) => mod(note, 12));
        const close = nearest(home, tones);
        const path = [close, nearest(close + 3.4, tones), nearest(close - 3.4, tones)];
        melody.push({ at: from + at, long, bit: longest, note: path[turn === 0 ? 0 : turns[(turn + (odd ? 3 : 0)) % turns.length]], loud: turn ? 0.85 : 1, sung: true });
      });
      continue;
    }
    if (many) {
      // O tema é o que a pessoa fez, no ritmo em que fez: só a altura encosta na escala.
      if (reach > bar && (index - song.alone.length) % (reach / bar) !== 0) continue;
      let last = -1;
      bits.forEach(({ from: begin, to, note, loud }, bit) => {
        const at = Math.max(last + 1, Math.round((begin - start) / step));
        last = at;
        if (from + at >= total) return;
        const close = note === null ? null : nearest(note, bit % 2 ? scale : chordAt(from + at).notes.map((one) => mod(one, 12)));
        melody.push({ at: from + at, long: (to - begin) / step + 0.4, bit, note: close, loud });
      });
      // Tema curto ganha resposta no mesmo compasso.
      const free = Math.ceil(last / 4) * 4 + 4;
      if (reach === bar && free <= bar - 4 && scene === "peak") bits.slice(0, 3).forEach(({ from: begin, to, note, loud }, bit) => {
        const at = free + Math.round((begin - start) / step);
        if (at < bar) melody.push({ at: from + at, long: (to - begin) / step, bit, note: note === null ? null : nearest(note + 5, chordAt(from + at).notes.map((one) => mod(one, 12))), loud: loud * 0.75 });
      });
      continue;
    }
    // Uma palma ou uma sílaba só: ela responde ao acorde, em ritmo de estilo.
    (odd ? answer : call).forEach(([at, long], turn) => {
      const { note } = bits[0];
      const close = note === null ? null : nearest(note + [0, 4, -4][turns[turn % turns.length]], chordAt(from + at).notes.map((one) => mod(one, 12)));
      melody.push({ at: from + at, long: Math.max(long, 1.5), bit: 0, note: close, loud: turn ? 0.75 : 1 });
    });
  }
  song.melody = melody.filter(({ at }) => at < total).toSorted((a, b) => a.at - b.at);
}
