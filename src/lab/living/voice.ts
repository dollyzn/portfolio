import { gainOf, lastWord, RATE } from "../cans/voice.ts";

/** Medidas da boca por segundo. */
export const LIPS = 50;
/** O quanto a boca abre e o quanto estica, de 0 a 1, em cada cinquentésimo de segundo. */
export type Lips = { open: Float32Array; wide: Float32Array };
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));

/** Coisa pequena fala fino e coisa grande fala grosso: `size` vai de 0 a 1. */
export const pitchOf = (size: number) => 1.62 * (0.66 / 1.62) ** clamp(size);

/** Estica a fala no tempo sem mudar a nota: cola pedaços parecidos um no outro. */
export function stretch(data: Float32Array, by: number) {
  const [grain, hop, slack] = [640, 320, 200];
  const out = new Float32Array(Math.max(1, Math.round(data.length * by)));
  const weight = new Float32Array(out.length);
  let last = 0;
  for (let at = 0; at < out.length; at += hop) {
    const want = Math.round(at / by);
    let from = want;
    if (at) {
      let best = -Infinity;
      // O pedaço que melhor continua o anterior: assim a onda não quebra na emenda.
      for (let shift = -slack; shift <= slack; shift += 4) {
        const start = want + shift;
        if (start < 0 || start + grain > data.length) continue;
        let score = 0;
        for (let step = 0; step < hop; step += 4) score += data[start + step] * (data[last + hop + step] ?? 0);
        if (score > best) [best, from] = [score, start];
      }
    }
    last = from;
    for (let step = 0; step < grain && at + step < out.length; step++) {
      const shape = 0.5 - 0.5 * Math.cos((2 * Math.PI * (step + 0.5)) / grain);
      out[at + step] += (data[from + step] ?? 0) * shape;
      weight[at + step] += shape;
    }
  }
  for (let at = 0; at < out.length; at++) out[at] /= Math.max(0.08, weight[at]);
  return out;
}

/** Mais fino ou mais grosso, e mais curto ou mais longo na mesma conta. */
function bend(data: Float32Array, pitch: number) {
  const out = new Float32Array(Math.max(1, Math.floor(data.length / pitch)));
  for (let at = 0; at < out.length; at++) {
    const place = at * pitch;
    const left = Math.floor(place);
    out[at] = data[left] + ((data[left + 1] ?? 0) - data[left]) * (place - left);
  }
  return out;
}

/** O oco do objeto: a voz bate lá dentro e volta. Quanto maior, mais longe a parede. */
function hollow(data: Float32Array, size: number) {
  const gaps = [1.9, 2.7, 4.1].map((ms) => Math.round(((ms * (0.55 + size * 1.5)) / 1000) * RATE));
  const tail = Math.round(RATE * 0.12);
  const out = new Float32Array(data.length + tail);
  const rings = gaps.map((gap) => ({ line: new Float32Array(gap), at: 0 }));
  for (let at = 0; at < out.length; at++) {
    const dry = data[at] ?? 0;
    let wet = 0;
    for (const ring of rings) {
      const back = ring.line[ring.at];
      wet += back;
      ring.line[ring.at] = dry + back * 0.62;
      ring.at = (ring.at + 1) % ring.line.length;
    }
    out[at] = dry * 0.72 + wet * 0.16;
  }
  return out;
}

const finish = (data: Float32Array, top = 0.85) => {
  const peak = data.reduce((most, value) => Math.max(most, Math.abs(value)), 0.05);
  const edge = Math.min(data.length >> 1, 160);
  return data.map((value, at) => (value / peak) * top * Math.min(1, at / edge, (data.length - 1 - at) / edge));
};

/** A voz da pessoa na garganta do objeto. Vazio quando não há fala. */
export function borrow(data: Float32Array, size: number) {
  const gain = gainOf(data);
  const [, to] = lastWord(data);
  let from = 0;
  const loud = data.reduce((most, value) => Math.max(most, Math.abs(value)), 0) * 0.08;
  while (from < to && Math.abs(data[from]) < loud) from += 8;
  const said = data.subarray(Math.max(0, from - RATE * 0.05), to);
  if (said.length < RATE * 0.12 || loud < 0.0006) return null;
  const pitch = pitchOf(size);
  const even = bend(stretch(said.map((value) => Math.tanh(value * gain)), pitch * (1.06 - 0.12 * (pitch - 0.66))), pitch);
  return finish(hollow(even, size));
}

/** Lê da própria fala o desenho da boca: o volume abre, e o brilho estica. */
export function lipsOf(data: Float32Array): Lips {
  const size = RATE / LIPS;
  const count = Math.max(1, Math.ceil(data.length / size));
  const [open, wide] = [new Float32Array(count), new Float32Array(count)];
  let top = 0.02;
  for (let at = 0; at < count; at++) {
    let [power, turns] = [0, 0];
    for (let step = at * size; step < Math.min(data.length, (at + 1) * size); step++) {
      power += data[step] ** 2;
      if (step && data[step] > 0 !== data[step - 1] > 0) turns++;
    }
    open[at] = Math.sqrt(power / size);
    top = Math.max(top, open[at]);
    wide[at] = clamp((turns / size) * 5 - 0.25);
  }
  let [soft, flat] = [0, 0.5];
  for (let at = 0; at < count; at++) {
    const goal = clamp((open[at] / top) * 1.25 - 0.06) ** 0.8;
    soft += (goal - soft) * (goal > soft ? 0.75 : 0.45);
    flat += (wide[at] - flat) * 0.35;
    [open[at], wide[at]] = [soft, flat];
  }
  return { open, wide };
}

/** Graves de cada vogal, em Hz: é o que faz um "a" ser um "a". */
const VOWELS = { a: [780, 1250, 2600], e: [480, 1900, 2600], i: [300, 2250, 3000], o: [470, 850, 2500], u: [320, 700, 2400] } as const;
type Vowel = keyof typeof VOWELS;
type Sound = { vowel: Vowel; to?: Vowel; /** Em segundos. */ long: number; /** A nota do começo e do fim, em relação à voz dele. */ note: [number, number]; /** O estalo de consoante na frente. */ pop?: number; rest?: number; loud?: number };
export type Mood = "hello" | "laugh" | "chat" | "ouch" | "dizzy" | "yawn" | "bye";

export const dice = (seed: number) => {
  let value = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
};

function scriptOf(mood: Mood, next: () => number): Sound[] {
  const any = (list: readonly Vowel[]) => list[Math.floor(next() * list.length)];
  if (mood === "hello") return [{ vowel: "o", long: 0.1, note: [0.95, 1.1], pop: 0.4, rest: 0.05 }, { vowel: "o", to: "i", long: 0.34, note: [1.1, 1.55] }];
  if (mood === "laugh") {
    const vowel = any(["a", "e", "i", "o"]);
    return Array.from({ length: 4 + Math.floor(next() * 3) }, (_, at) => ({ vowel, long: 0.085, note: [1.35 - at * 0.07, 1.15 - at * 0.07], pop: 0.5, rest: 0.055, loud: 1 - at * 0.09 }));
  }
  if (mood === "ouch") return [{ vowel: "a", to: "i", long: 0.26, note: [1.5, 1.15], pop: 0.2 }];
  if (mood === "dizzy") return [{ vowel: "u", to: "o", long: 0.4, note: [1.1, 0.8] }, { vowel: "o", to: "a", long: 0.4, note: [0.8, 1.05] }, { vowel: "a", to: "u", long: 0.5, note: [1.05, 0.7] }];
  if (mood === "yawn") return [{ vowel: "u", to: "a", long: 0.55, note: [0.9, 1.2] }, { vowel: "a", to: "u", long: 0.75, note: [1.2, 0.65], loud: 0.7 }];
  if (mood === "bye") return [{ vowel: "a", long: 0.14, note: [1.2, 1.1], pop: 0.5, rest: 0.03 }, { vowel: "u", long: 0.3, note: [1.05, 0.8], pop: 0.5 }];
  // Conversa: uma frase sem palavras, com pergunta ou afirmação no fim.
  const size = 4 + Math.floor(next() * 5);
  const asks = next() < 0.45;
  return Array.from({ length: size }, (_, at) => {
    const note = 1.12 - (at / size) * 0.22 + (next() - 0.5) * 0.24;
    const end = at === size - 1;
    return { vowel: any(["a", "e", "i", "o", "u"]), long: end ? 0.22 : 0.08 + next() * 0.07, note: [note, end ? note * (asks ? 1.4 : 0.75) : note * (0.95 + next() * 0.1)], pop: next() < 0.8 ? 0.3 + next() * 0.5 : 0, rest: next() < 0.18 ? 0.09 : 0.018 };
  });
}

/** A voz própria de quem não tem palavras: uma corda e três ressonâncias, calculadas aqui. */
export function babble(mood: Mood, seed: number, size: number) {
  const next = dice(seed);
  const script = scriptOf(mood, next);
  const pitch = pitchOf(size);
  const base = 205 * pitch;
  const throat = pitch ** 0.45;
  const out: number[] = [];
  const state = [0, 0, 0, 0, 0, 0];
  let [phase, dull, forms] = [0, 0, [500, 1400, 2600]];
  for (const { vowel, to = vowel, long, note, pop = 0, rest = 0, loud = 1 } of script) {
    const [start, size] = [out.length, Math.round(long * RATE)];
    if (pop) for (let step = 0; step < RATE * 0.018; step++) out.push((next() * 2 - 1) * pop * 0.1 * (1 - step / (RATE * 0.018)));
    for (let step = 0; step < size; step++) {
      const part = step / size;
      const wave = 1 + 0.012 * Math.sin((out.length / RATE) * 2 * Math.PI * 5.4);
      phase = (phase + (base * (note[0] + (note[1] - note[0]) * part) * wave) / RATE) % 1;
      // A corda: dente de serra sem o zumbido, com um fio de ar.
      dull += ((1 - 2 * phase) * 0.8 + (next() * 2 - 1) * 0.05 - dull) * 0.42;
      const goal = VOWELS[part < 0.45 ? vowel : to];
      forms = forms.map((value, at) => value + (goal[at] * throat - value) * 0.0035);
      let sum = 0;
      for (let at = 0; at < 3; at++) {
        const width = [70, 100, 160][at];
        const pull = Math.exp((-Math.PI * width) / RATE);
        const value = dull * (1 - pull) * [1, 0.8, 0.45][at] * 2 + 2 * pull * Math.cos((2 * Math.PI * Math.min(7000, forms[at])) / RATE) * state[at * 2] - pull * pull * state[at * 2 + 1];
        state[at * 2 + 1] = state[at * 2];
        state[at * 2] = value;
        sum += value;
      }
      out.push(sum * loud * Math.min(1, step / 220, (size - step) / 420));
    }
    for (let step = 0; step < rest * RATE; step++) out.push(0);
    if (out.length === start) out.push(0);
  }
  return finish(hollow(Float32Array.from(out), size), mood === "yawn" ? 0.55 : 0.75);
}
