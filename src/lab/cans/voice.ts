/**
 * A voz que cabe em recados pequenos: 16 mil amostras por segundo, quatro bits cada
 * (IMA ADPCM), em pedaços que se abrem sozinhos. Dez segundos pesam uns 80 KB.
 */
export const RATE = 16_000;
/** O máximo de uma fala, em segundos. */
export const LONGEST = 10;
/** Amostras em cada pedaço: um quarto de segundo. */
export const PIECE = 4000;
export const PIECES = (LONGEST * RATE) / PIECE;
/** Medidas de volume por segundo, para o desenho do fio. */
export const LEVELS = 50;

const STEPS: number[] = [];
for (let at = 0, size = 7; at < 89; at++, size = Math.min(32767, size * 1.1)) STEPS.push(Math.floor(size));
const SHIFT = [-1, -1, -1, -1, 2, 4, 6, 8];
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

type State = { value: number; index: number };
/** O mesmo passo serve para quem escreve e para quem lê: os dois erram igual. */
function follow(state: State, code: number) {
  const step = STEPS[state.index];
  let move = step >> 3;
  if (code & 4) move += step;
  if (code & 2) move += step >> 1;
  if (code & 1) move += step >> 2;
  state.value = clamp(state.value + (code & 8 ? -move : move), -32768, 32767);
  state.index = clamp(state.index + SHIFT[code & 7], 0, 88);
}

export function pack(data: Float32Array): string {
  const state: State = { value: Math.round(clamp(data[0] ?? 0, -1, 1) * 32767), index: 30 };
  const bytes = new Uint8Array(3 + Math.ceil(data.length / 2));
  bytes.set([state.value & 255, (state.value >> 8) & 255, state.index]);
  data.forEach((sample, at) => {
    const gap = Math.round(clamp(sample, -1, 1) * 32767) - state.value;
    const code = (gap < 0 ? 8 : 0) | Math.min(7, Math.floor((Math.abs(gap) * 4) / STEPS[state.index]));
    follow(state, code);
    bytes[3 + (at >> 1)] |= at & 1 ? code << 4 : code;
  });
  return btoa(String.fromCharCode(...bytes));
}

/** Devolve vazio para o que não for um pedaço de voz. */
export function unpack(text: string): Float32Array | null {
  let raw: string;
  try {
    raw = atob(text);
  } catch {
    return null;
  }
  const size = (raw.length - 3) * 2;
  if (size < 2 || size > PIECE) return null;
  const state: State = { value: ((raw.charCodeAt(0) | (raw.charCodeAt(1) << 8)) << 16) >> 16, index: Math.min(88, raw.charCodeAt(2)) };
  return Float32Array.from({ length: size }, (_, at) => {
    const byte = raw.charCodeAt(3 + (at >> 1));
    follow(state, at & 1 ? byte >> 4 : byte & 15);
    return state.value / 32768;
  });
}

/** Passa o som do microfone para 16 mil amostras, sem o grave do vento nem o agudo que viraria apito. */
export function createSieve(rate: number) {
  const ratio = rate / RATE;
  const [high, low] = [Math.exp((-2 * Math.PI * 110) / rate), 1 - Math.exp((-2 * Math.PI * 6800) / rate)];
  let [was, flat, one, two, last, phase] = [0, 0, 0, 0, 0, 0];
  return (block: Float32Array) => {
    const out: number[] = [];
    for (const sample of block) {
      flat = high * (flat + sample - was);
      was = sample;
      one += low * (flat - one);
      two += low * (one - two);
      phase++;
      while (phase >= ratio) {
        phase -= ratio;
        out.push(two + (last - two) * Math.min(1, phase));
      }
      last = two;
    }
    return out;
  };
}

/** O volume de cada cinquentésimo de segundo, de 0 a 1, com o mais forte em 1. */
export function levelsOf(data: Float32Array, rate = RATE) {
  const size = Math.round(rate / LEVELS);
  const levels = Array.from({ length: Math.ceil(data.length / size) }, (_, at) => {
    const part = data.subarray(at * size, (at + 1) * size);
    return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / part.length);
  });
  const top = Math.max(0.004, ...levels);
  return levels.map((value) => value / top);
}

/** Quem fala baixo ou longe do microfone também chega. O silêncio não vira chiado. */
export function gainOf(data: Float32Array) {
  const size = RATE / LEVELS;
  const loud: number[] = [];
  for (let at = 0; at + size <= data.length; at += size) loud.push(Math.sqrt(data.subarray(at, at + size).reduce((sum, value) => sum + value * value, 0) / size));
  loud.sort((a, b) => b - a);
  const voice = loud[Math.floor(loud.length * 0.12)] ?? 0;
  const peak = data.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  return voice < 0.003 ? 1 : Math.min(14, 0.2 / voice, 2.4 / peak);
}

/** O pedaço final da fala, depois da última pausa: é o que um eco repete. */
export function lastWord(data: Float32Array): [from: number, to: number] {
  const levels = levelsOf(data);
  const loud = (at: number) => levels[at] > 0.22;
  let end = levels.length - 1;
  while (end > 0 && !loud(end)) end--;
  let from = end;
  for (let quiet = 0; from > 0 && end - from < 0.9 * LEVELS && (quiet < 5 || end - from < 9); from--) quiet = loud(from) ? 0 : quiet + 1;
  const size = RATE / LEVELS;
  return [from * size, Math.min(data.length, (end + 3) * size)];
}

/** O eco do papagaio: a fala mais aguda e apressada, e a última palavra outra vez, e outra. */
export function parrotOf(data: Float32Array) {
  const gain = gainOf(data);
  const [from, to] = lastWord(data);
  const gap = Math.round(RATE * 0.16);
  const takes = [
    { part: data, rate: 1.3, loud: 1 },
    { part: data.subarray(from, to), rate: 1.42, loud: 0.72 },
    { part: data.subarray(from, to), rate: 1.52, loud: 0.42 },
  ];
  const out = new Float32Array(takes.reduce((sum, { part, rate }) => sum + Math.floor(part.length / rate) + gap, 0));
  let at = 0;
  for (const { part, rate, loud } of takes) {
    const size = Math.floor(part.length / rate);
    for (let step = 0; step < size; step++) {
      const place = step * rate;
      const left = Math.floor(place);
      const value = part[left] + ((part[left + 1] ?? 0) - part[left]) * (place - left);
      // A garganta dele raspa.
      const rasp = 0.8 + 0.2 * Math.sin((step / RATE) * 2 * Math.PI * 58);
      const edge = Math.min(1, step / 120, (size - step) / 300);
      out[at + step] = Math.tanh(value * gain * 1.5) * rasp * loud * edge;
    }
    at += size + gap;
  }
  return out;
}

/** Junta os pedaços de uma fala e ajeita o começo, o fim e o volume. */
export function join(parts: readonly Float32Array[], gain = 1) {
  const all = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  const edge = Math.min(all.length >> 1, 400);
  for (let step = 0; step < all.length; step++) all[step] = Math.tanh(all[step] * gain) * Math.min(1, step / edge, (all.length - 1 - step) / edge);
  return all;
}
