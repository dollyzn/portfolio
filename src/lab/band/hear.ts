import { noteOf, pitchOf } from "../pitch.ts";

/** Um pedaço do som: uma sílaba, uma palma, uma nota. Tempos em segundos. */
export type Bit = { from: number; to: number; /** Número de piano, com fração. Vazio em som sem altura. */ note: number | null; /** De 0 a 1, comparado ao mais forte. */ loud: number };
export const KINDS = ["clap", "knock", "whistle", "held", "talk", "bell", "air"] as const;
export type Kind = (typeof KINDS)[number];
/** O que dá para dizer de um som qualquer. Tudo que a banda toca sai daqui. */
export type Heard = {
  kind: Kind;
  seconds: number;
  bits: Bit[];
  /** A altura que manda, ou vazio. */
  note: number | null;
  /** De grave e abafado a agudo e brilhante. */
  bright: number;
  /** De nota limpa a chiado. */
  noise: number;
  /** De sussurro a grito, antes de o volume ser igualado. */
  loud: number;
  /** Quantos semitons a altura passeia. */
  range: number;
  /** Se a altura termina acima ou abaixo de onde começou, em semitons. */
  rise: number;
};

const HOP = 0.01;
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const middleOf = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1];

/** `samples` já sem o silêncio das pontas e com o volume igualado; `loud` é o pico de antes. */
export function hear(samples: Float32Array, rate: number, loud = 0.5): Heard {
  const hop = Math.round(rate * HOP);
  const frames = Math.max(1, Math.floor(samples.length / hop));
  const level: number[] = [];
  let [energy, change] = [0, 0];
  for (let frame = 0; frame < frames; frame++) {
    let sum = 0;
    for (let at = frame * hop; at < (frame + 1) * hop; at++) {
      sum += samples[at] ** 2;
      if (at) change += (samples[at] - samples[at - 1]) ** 2;
    }
    energy += sum;
    level.push(Math.sqrt(sum / hop));
  }
  const top = Math.max(...level, 1e-6);
  // A frequência média do som, tirada de quanto a onda muda de uma amostra para a outra.
  const centre = (rate / (2 * Math.PI)) * Math.sqrt(change / Math.max(1e-9, energy));
  const bright = clamp(Math.log2(centre / 200) / Math.log2(14000 / 200));

  const pitches = level.map((loudness, frame) => {
    if (loudness < top * 0.12) return null;
    const window = Math.round(rate * 0.04);
    const from = Math.min(frame * hop, samples.length - window);
    const hertz = from >= 0 ? pitchOf(samples.subarray(from, from + window), rate, { low: 75, high: 3200, sure: 0.8 }) : null;
    return hertz && noteOf(hertz);
  });
  const sounding = level.filter((loudness) => loudness > top * 0.12).length;
  const voiced = pitches.filter((note) => note !== null).length / Math.max(1, sounding);

  // Um pedaço começa quando o som volta a subir de verdade, ou quando a nota muda e fica.
  const starts: number[] = [];
  let valley = 0;
  let peak = 0;
  level.forEach((loudness, frame) => {
    const last = starts.at(-1) ?? -99;
    if (loudness > Math.max(top * 0.16, valley * 1.8) && frame - last > 8) {
      starts.push(frame);
      peak = valley = loudness;
      return;
    }
    peak = Math.max(peak, loudness);
    valley = loudness < peak * 0.72 ? Math.min(valley, loudness) : peak;
  });
  if (!starts.length) starts.push(0);
  const soft = pitches.map((_, frame) => {
    const near = pitches.slice(Math.max(0, frame - 2), frame + 3).filter((note): note is number => note !== null);
    return near.length > 2 ? middleOf(near) : null;
  });
  const cuts: number[] = [];
  starts.forEach((start, index) => {
    cuts.push(start);
    const stop = starts[index + 1] ?? frames;
    let home: number | null = null;
    let from = start;
    for (let frame = start; frame < stop; frame++) {
      const note = soft[frame];
      if (note === null) continue;
      home ??= note;
      const [later, after] = [soft[frame + 4], soft[frame + 7]];
      if (Math.abs(note - home) > 1.4 && frame - from > 10 && stop - frame > 9 && later != null && after != null && Math.abs(later - after) < 0.8) {
        cuts.push(frame);
        [home, from] = [later, frame];
      }
    }
  });
  const all = cuts.slice(0, 12).map((start, index): Bit => {
    let stop = cuts[index + 1] ?? frames;
    const own = level.slice(start, stop);
    const strong = Math.max(...own);
    while (stop > start + 3 && level[stop - 1] < strong * 0.1) stop--;
    const notes = pitches.slice(start, stop).filter((note): note is number => note !== null);
    return { from: (start * hop) / rate, to: Math.min(samples.length, stop * hop) / rate, note: notes.length >= Math.max(3, (stop - start) * 0.3) ? middleOf(notes) : null, loud: strong / top };
  });
  // Um resto de sala não é uma sílaba.
  const bits = all.filter(({ from, to, loud: strong }) => strong > 0.2 && to - from > 0.03);
  if (!bits.length) bits.push(all[0]);

  const notes = soft.filter((note): note is number => note !== null);
  const steady = bits.filter(({ note }) => note !== null).toSorted((a, b) => (b.to - b.from) * b.loud - (a.to - a.from) * a.loud)[0];
  const inside = notes.toSorted((a, b) => a - b).slice(Math.floor(notes.length * 0.08), Math.ceil(notes.length * 0.92));
  const range = inside.length > 4 ? inside.at(-1)! - inside[0] : 0;
  const tenth = Math.max(1, notes.length >> 3);
  const rise = notes.length > 8 ? middleOf(notes.slice(-tenth)) - middleOf(notes.slice(0, tenth)) : 0;
  const seconds = samples.length / rate;
  // Quanto do volume sobra no fim do maior pedaço: pancada e sino caem, voz segura.
  const long = bits.reduce((most, bit) => (bit.to - bit.from > most.to - most.from ? bit : most));
  const [first, last] = [long.from, (long.from + long.to * 3) / 4].map((from) => Math.round(from / HOP));
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  const hold = mean(level.slice(last, Math.round(long.to / HOP))) / Math.max(1e-6, mean(level.slice(first, first + Math.max(2, Math.round((long.to - long.from) * 25)))));
  const length = mean(bits.map(({ from, to }) => to - from));

  let kind: Kind;
  const pure = notes.length > 0 && centre < 440 * 2 ** ((middleOf(notes) - 69) / 12) * 1.5;
  if (length < 0.2 && (voiced < 0.5 || hold < 0.4)) kind = centre > 1100 ? "clap" : "knock";
  else if (voiced < 0.35) kind = length < 0.3 && hold < 0.45 ? (centre > 1100 ? "clap" : "knock") : "air";
  else if (hold < 0.35 && range < 1.5) kind = "bell";
  else if (pure && middleOf(notes) > 72) kind = "whistle";
  else if (range < 2.6 && long.to - long.from > 0.38 && long.to - long.from > seconds * 0.6) kind = "held";
  else kind = "talk";
  const pitched = kind !== "clap" && kind !== "knock" && kind !== "air";
  return { kind, seconds, bits: pitched ? bits : bits.map((bit) => ({ ...bit, note: null })), note: pitched ? (steady?.note ?? null) : null, bright, noise: clamp(1 - voiced), loud: clamp(loud), range, rise };
}
