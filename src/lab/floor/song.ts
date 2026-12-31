import { BAR, stepSeconds } from "../audio/transport.ts";

/** Uma nota tocada pela pessoa: quando, por quanto tempo e com que força. */
export type Tap = { note: number; at: number; long: number; force: number };
export type Line = { step: number; note: number; long: number; force: number };
export type Chord = { /** Classe da fundamental, de 0 a 11. */ root: number; notes: number[]; name: string };
export type House = {
  bpm: number;
  tonic: number;
  minor: boolean;
  /** Quantos compassos tem a frase, antes de repetir. */
  bars: 2 | 4;
  line: Line[];
  chords: Chord[];
  /** Baixo e acordes: passo, distância da fundamental e duração. */
  bass: readonly (readonly [step: number, up: number, long: number])[];
  comp: readonly (readonly [step: number, long: number, force: number])[];
};

const mod = (value: number, by = 12) => ((value % by) + by) % by;

/* ── Tom ─────────────────────────────────────────────────────── */

// O peso de cada grau no ouvido, medido por Krumhansl e Kessler.
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
export function keyOf(taps: readonly Pick<Tap, "note" | "long" | "force">[]) {
  const heard = Array.from({ length: 12 }, () => 0);
  taps.forEach(({ note, long, force }, at) => (heard[mod(note)] += (0.3 + Math.min(1, long)) * (0.5 + force) * (at === 0 || at === taps.length - 1 ? 1.6 : 1)));
  let best = { tonic: 9, minor: true, fit: -Infinity };
  for (let tonic = 0; tonic < 12; tonic++) for (const minor of [true, false]) {
    const shape = minor ? MINOR : MAJOR;
    const mean = shape.reduce((sum, value) => sum + value, 0) / 12;
    const fit = heard.reduce((sum, value, pitch) => sum + value * (shape[mod(pitch - tonic)] - mean), 0) + (minor ? 0.02 : 0);
    if (fit > best.fit) best = { tonic, minor, fit };
  }
  return { tonic: best.tonic, minor: best.minor };
}

/* ── Tempo ───────────────────────────────────────────────────── */

const SLOWEST = 118;
const FASTEST = 126;
/** Quanto a frase pode esticar ou encolher para caber na batida. */
const STRETCH = [0.75, 1.35] as const;

/** Acha o andamento e o esticão em que a frase cai mais perto da régua, preferindo mexer pouco nela. */
export function fitOf(taps: readonly Pick<Tap, "at">[]) {
  const start = taps[0]?.at ?? 0;
  const spots = taps.map(({ at }) => at - start);
  let best = { bpm: 122, stretch: 1, cost: Infinity };
  for (let bpm = SLOWEST; bpm <= FASTEST; bpm++) {
    const step = stepSeconds(bpm);
    for (let turn = 0; turn <= 60; turn++) {
      const stretch = STRETCH[0] * (STRETCH[1] / STRETCH[0]) ** (turn / 60);
      const off = spots.reduce((sum, spot) => {
        const where = (spot * stretch) / step;
        const near = Math.round(where);
        return sum + (where - near) ** 2 * 4 + (near % 2 ? 0.1 : 0);
      }, 0);
      const cost = off / Math.max(1, spots.length) + Math.abs(Math.log(stretch)) * 0.35 + Math.abs(bpm - 122) * 0.002;
      if (cost < best.cost) best = { bpm, stretch, cost };
    }
  }
  return best;
}

function lineOf(taps: readonly Tap[]): { bpm: number; bars: 2 | 4; line: Line[] } {
  const { bpm, stretch } = fitOf(taps);
  const step = stepSeconds(bpm) / stretch;
  const start = taps[0].at;
  const all = taps.map(({ note, at, long, force }) => ({ note, force, step: Math.round((at - start) / step), long: Math.max(1, Math.round(long / step)) })).filter((one) => one.step < BAR * 4);
  const last = Math.max(...all.map((one) => one.step));
  // Frase de um compasso toca duas vezes: na segunda, o fim responde.
  const once = last < BAR;
  const line = once ? [...all, ...all.map((one) => ({ ...one, step: one.step + BAR }))] : all;
  const seen = new Set<string>();
  return { bpm, bars: last < BAR * 2 ? 2 : 4, line: line.filter(({ step: at, note }) => !seen.has(`${at}-${note}`) && seen.add(`${at}-${note}`)).sort((a, b) => a.step - b.step) };
}

/* ── Acordes ─────────────────────────────────────────────────── */

type Degree = { up: number; tones: readonly number[]; name: string; /** Gosto do estilo: quanto este grau aparece em house. */ taste: number };
const MINORS: Degree[] = [
  { up: 0, tones: [0, 3, 7, 10], name: "i", taste: 0.5 },
  { up: 3, tones: [0, 4, 7, 11], name: "III", taste: 0.2 },
  { up: 5, tones: [0, 3, 7, 10], name: "iv", taste: 0.35 },
  { up: 7, tones: [0, 3, 7, 10], name: "v", taste: 0.1 },
  { up: 8, tones: [0, 4, 7, 11], name: "VI", taste: 0.45 },
  { up: 10, tones: [0, 4, 7, 14], name: "VII", taste: 0.3 },
];
/** Com ajuda, os dois acordes que trombariam com alguma faixa saem abertos, sem a nota que briga. */
const KINDS = MINORS.map((degree) => (degree.up === 7 ? { ...degree, tones: [0, 3, 5, 10] } : degree.up === 10 ? { ...degree, tones: [0, 2, 7, 9] } : degree));
const MAJORS: Degree[] = [
  { up: 0, tones: [0, 4, 7, 11], name: "I", taste: 0.4 },
  { up: 2, tones: [0, 3, 7, 10], name: "ii", taste: 0.4 },
  { up: 4, tones: [0, 3, 7, 10], name: "iii", taste: 0.25 },
  { up: 5, tones: [0, 4, 7, 11], name: "IV", taste: 0.45 },
  { up: 7, tones: [0, 4, 7, 14], name: "V", taste: 0.15 },
  { up: 9, tones: [0, 3, 7, 10], name: "vi", taste: 0.45 },
];

/** Abre o acorde perto do anterior: a mão anda o mínimo. */
function voice(root: number, tones: readonly number[], before: readonly number[] | null) {
  const middle = before ? before.reduce((sum, note) => sum + note, 0) / before.length : 62;
  return tones
    .map((tone) => {
      const pitch = mod(root + tone);
      let note = pitch + 48;
      while (note < middle - 6) note += 12;
      return note;
    })
    .sort((a, b) => a - b);
}

/** Quatro acordes, um por compasso: cada um concorda com o que a frase canta ali e caminha para o seguinte. */
export function chordsOf(line: readonly Line[], bars: number, tonic: number, minor: boolean, kind = false): Chord[] {
  const degrees = kind ? KINDS : minor ? MINORS : MAJORS;
  const fits = Array.from({ length: 4 }, (_, bar) =>
    degrees.map(({ up, tones, taste }) => {
      let score = taste;
      for (const { step, note, long } of line) {
        if (Math.floor(step / BAR) !== bar % bars) continue;
        const place = tones.findIndex((tone) => mod(tonic + up + tone) === mod(note));
        const weight = Math.min(8, long) / 8 + (step % 4 === 0 ? 0.6 : 0.25);
        const sour = tones.some((tone) => mod(note - (tonic + up + tone)) === 1);
        score += weight * (place < 0 ? (sour ? -0.7 : -0.15) : [0.7, 1, 0.8, 0.75][place]);
      }
      // Começa em casa, ou perto dela, e termina querendo voltar.
      if (bar === 0) score += up === 0 ? 0.9 : 0.1;
      if (bar === 3) score += up === 0 ? -0.8 : up === 7 || up === 10 || up === 5 ? 0.45 : 0;
      return score;
    }),
  );
  let paths = degrees.map((_, at) => ({ score: fits[0][at], way: [at] }));
  for (let bar = 1; bar < 4; bar++)
    paths = degrees.map((degree, at) => {
      const from = paths
        .map(({ score, way }) => {
          const gap = mod(degree.up - degrees[way[way.length - 1]].up);
          return { way, score: score + (gap === 0 ? -1.4 : gap === 5 ? 0.45 : gap === 7 ? 0.25 : gap <= 4 || gap >= 8 ? 0.2 : 0) - (way.includes(at) ? 0.35 : 0) };
        })
        .reduce((best, one) => (one.score > best.score ? one : best));
      return { score: from.score + fits[bar][at], way: [...from.way, at] };
    });
  const { way } = paths.reduce((best, one) => (one.score > best.score ? one : best));
  let before: number[] | null = null;
  return way.map((at) => {
    const root = mod(tonic + degrees[at].up);
    before = voice(root, degrees[at].tones, before);
    return { root, notes: before, name: degrees[at].name };
  });
}

/* ── Levada ──────────────────────────────────────────────────── */

export const BASSES: readonly House["bass"][] = [
  // Entre os bumbos.
  [[2, 0, 1.6], [6, 0, 1.6], [10, 0, 1.6], [13, 7, 0.9], [14, 0, 1.6]],
  // Órgão saltado.
  [[0, 0, 1.4], [3, 0, 1], [6, 12, 1], [8, 0, 1.2], [11, 10, 1], [14, 12, 1]],
  // Notas longas que empurram o próximo acorde.
  [[0, 0, 5], [6, 0, 1], [7, 7, 2.4], [10, 0, 3], [14, 10, 1.6]],
];
export const COMPS: readonly House["comp"][] = [
  [[0, 2, 1], [3, 1.6, 0.8], [6, 1.6, 0.9], [10, 1.6, 0.8], [12, 2.6, 0.95]],
  [[2, 1.4, 0.9], [6, 1.4, 0.8], [10, 1.4, 0.9], [14, 1.4, 1]],
  [[0, 3, 1], [3, 2.4, 0.85], [7, 1.4, 0.75], [10, 3, 0.95], [15, 1.2, 0.7]],
];

/** A frase inteira vira uma música: o tom, o andamento, os acordes e a levada saem do que foi tocado. */
export function houseOf(taps: readonly Tap[], known?: { tonic: number; minor: boolean }): House {
  const { bpm, bars, line } = lineOf(taps);
  const { tonic, minor } = known ?? keyOf(taps);
  const chords = chordsOf(line, bars, tonic, minor, !!known);
  // Frase cheia pede acompanhamento com espaço; frase com pausas deixa a banda falar.
  const busy = line.length / bars;
  const push = line.filter(({ step }) => step % 4 !== 0).length / line.length;
  const bass = BASSES[busy > 9 ? 0 : push > 0.55 ? 2 : 1];
  const comp = COMPS[push > 0.6 ? 1 : busy > 7 ? 2 : 0];
  return { bpm, tonic, minor, bars, line, chords, bass, comp };
}

/* ── Estrutura ───────────────────────────────────────────────── */

export type Scene = {
  /** Quanto da pista já se ouve, de 0 (atrás da parede) a 1. */
  open: number;
  kick: boolean;
  hat: number;
  clap: boolean;
  bass: boolean;
  comp: number;
  pad: number;
  /** De 0 a 1: a subida antes de tudo entrar. */
  rise: number;
  /** A frase sobe uma oitava, dobrada. */
  high: boolean;
};
/** O compasso em que a pista chega inteira. */
export const DROP = 12;
/** Depois disso, a música dá voltas deste tamanho, para nunca ficar parada. */
export const TURN = 32;

const scene = (part: Partial<Scene>): Scene => ({ open: 1, kick: false, hat: 0, clap: false, bass: false, comp: 0, pad: 0, rise: 0, high: false, ...part });
export function sceneAt(bar: number): Scene {
  if (bar < 1) return scene({ open: 0 });
  if (bar < 2) return scene({ open: 0.08, kick: true });
  if (bar < 4) return scene({ open: 0.2 + (bar - 2) * 0.12, kick: true, hat: 0.5 });
  if (bar < 6) return scene({ open: 0.5 + (bar - 4) * 0.12, kick: true, hat: 0.7, bass: true });
  if (bar < 10) return scene({ open: 0.75 + (bar - 6) * 0.06, kick: true, hat: 1, bass: true, clap: true, comp: bar < 8 ? 0 : 0.7, pad: 0.4 });
  if (bar < DROP) return scene({ pad: 1, comp: 0.35, rise: (bar - 9) / 2 });
  const lap = (bar - DROP) % TURN;
  if (lap < 8) return scene({ kick: true, hat: 1, clap: true, bass: true, comp: 1, pad: 0.6 });
  if (lap < 16) return scene({ kick: true, hat: 1, clap: true, bass: true, comp: 1, pad: 0.7, high: true });
  if (lap < 22) return scene({ kick: true, hat: 0.7, bass: true, clap: lap >= 20, comp: 0, pad: 0.3 });
  if (lap < 28) return scene({ hat: lap < 24 ? 0 : 0.4, pad: 1, comp: 0.45, open: 0.8 });
  return scene({ pad: 1, comp: 0.6, clap: false, hat: 0.4, high: true, rise: (lap - 27) / 4 });
}

/** O quanto a sala já virou pista, de 0 a 1, em compassos com fração. */
export const turnAt = (bar: number) => {
  const part = Math.min(1, Math.max(0, bar / DROP));
  // Sobe devagar, segura na pausa e chega de vez na virada.
  return bar >= DROP ? 1 : part * part * (3 - 2 * part) * 0.86;
};

/* ── Ajuda ───────────────────────────────────────────────────── */

/** Os graus que nunca brigam entre si nem com os acordes. */
const KIND = [0, 3, 5, 7, 10];
export const KEYS = [9, 0, 2, 4, 7];
/** Com ajuda, cada faixa é uma nota que combina: de oitava em oitava, a partir do lá abaixo do dó central. */
export const kindNotes = (tonic: number, count: number, low = 57) => {
  const base = low + mod(tonic - low);
  return Array.from({ length: count }, (_, at) => base + KIND[at % 5] + Math.floor(at / 5) * 12);
};
const WHITES = [0, 2, 4, 5, 7, 9, 11];
/** Sem ajuda, o teclado inteiro: as brancas e, entre elas, as pretas. */
export const plainNotes = (count: number, from = 60) => Array.from({ length: count }, (_, at) => from + WHITES[at % 7] + Math.floor(at / 7) * 12);
export const hasBlack = (white: number) => ![4, 11].includes(mod(white));

/** A faixa que acende para uma nota qualquer: a mais próxima, na oitava que a tela mostra. */
export function laneOf(note: number, lanes: readonly number[]) {
  const [low, high] = [lanes[0], lanes[lanes.length - 1]];
  let folded = note;
  while (folded < low - 1) folded += 12;
  while (folded > high + 1) folded -= 12;
  return lanes.reduce((best, lane, at) => (Math.abs(lane - folded) < Math.abs(lanes[best] - folded) ? at : best), 0);
}
