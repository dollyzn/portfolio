import { pitchOf } from "../pitch.ts";

/** O maior trecho que se grava, em segundos. */
export const LONGEST = 3.2;
const PEAK = 0.9;

const loudness = (samples: Float32Array, from = 0, to = samples.length) => {
  let sum = 0;
  for (let at = from; at < to; at++) sum += samples[at] ** 2;
  return Math.sqrt(sum / Math.max(1, to - from));
};

/** Espera um som, grava enquanto ele dura e para sozinho no silêncio. Guarda um pouco de antes, para não cortar o começo. */
export function createCapture(rate: number) {
  let floor = 0;
  let warm = 0;
  let quiet = 0;
  let level = 0;
  let state: "waiting" | "hearing" | "done" = "waiting";
  const kept: Float32Array[] = [];
  const seconds = () => kept.reduce((sum, { length }) => sum + length, 0) / rate;
  return {
    get state() {
      return state;
    },
    /** De 0 a 1, para as bocas acompanharem. */
    get level() {
      return level;
    },
    feed(block: Float32Array) {
      if (state === "done") return;
      const loud = loudness(block);
      const time = block.length / rate;
      level = Math.min(1, loud * 5);
      kept.push(block);
      // O ruído da sala vale de régua: em lugar barulhento, precisa de um som mais forte.
      const start = Math.max(0.018, floor * 3.2);
      if (state === "waiting") {
        warm += time;
        if (warm > 0.25 && loud > start) state = "hearing";
        else {
          // Com teto: quem já chega falando não pode virar o silêncio da sala.
          floor = Math.min(0.03, floor + (loud - floor) * (loud < floor ? 0.3 : 0.06));
          while (seconds() > 0.12) kept.shift();
        }
        return;
      }
      quiet = loud < start * 0.6 ? quiet + time : 0;
      if (quiet > 0.42 || seconds() > LONGEST + 0.12) state = "done";
    },
    get samples() {
      const all = new Float32Array(kept.reduce((sum, { length }) => sum + length, 0));
      let at = 0;
      for (const block of kept) {
        all.set(block, at);
        at += block.length;
      }
      return all;
    },
  };
}

/** O maior pico: diz se foi sussurro ou grito, antes de o volume ser igualado. */
export const peakOf = (samples: Float32Array) => samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);

/** Tira o silêncio das pontas e deixa o som no mesmo volume, venha de onde vier. */
export function trim(samples: Float32Array, rate: number) {
  const peak = peakOf(samples);
  if (peak < 1e-4) return new Float32Array(Math.round(rate * 0.1));
  let [from, to] = [0, samples.length - 1];
  while (from < to && Math.abs(samples[from]) < peak * 0.06) from++;
  while (to > from && Math.abs(samples[to]) < peak * 0.04) to--;
  from = Math.max(0, from - Math.round(rate * 0.004));
  const out = samples.slice(from, Math.min(to + 1, from + Math.round(rate * LONGEST)));
  const fade = Math.min(out.length >> 2, Math.round(rate * 0.012));
  for (let at = 0; at < out.length; at++) out[at] = (out[at] / peak) * PEAK * Math.min(1, (at + 1) / (fade / 6), (out.length - at) / fade);
  return out;
}

/** Um som sem nota, como uma palma, passa por cordas afinadas e sai cantando. */
export function ring(samples: Float32Array, rate: number, hertz: number) {
  const out = new Float32Array(samples.length + Math.round(rate * 0.7));
  for (const [harmonic, part] of [[1, 1], [2, 0.6], [3, 0.42], [4, 0.2], [6, 0.12]]) {
    const angle = (2 * Math.PI * hertz * harmonic) / rate;
    const keep = Math.exp(-1 / (rate * (0.34 / Math.sqrt(harmonic))));
    let [one, two] = [0, 0];
    for (let at = 0; at < out.length; at++) {
      const value = (samples[at] ?? 0) * (1 - keep) * 8 + 2 * keep * Math.cos(angle) * one - keep * keep * two;
      two = one;
      one = value;
      out[at] += value * part;
    }
  }
  for (let at = 0; at < samples.length; at++) out[at] += samples[at] * 0.12;
  return out;
}

const middleOf = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];

/**
 * Um afinador: a voz de verdade escorrega, e uma nota que escorrega soa desafinada.
 * Lê a altura a cada centésimo de segundo e relê o som mais rápido ou mais devagar
 * até ela ficar parada. Vazio se o som não tiver altura.
 */
export function flatten(samples: Float32Array, rate: number): { samples: Float32Array; hertz: number } | null {
  const window = Math.min(samples.length, Math.round(rate * 0.045));
  const hop = Math.round(rate * 0.01);
  const heard: { at: number; hertz: number }[] = [];
  for (let from = 0; from + window <= samples.length; from += hop) {
    const part = samples.subarray(from, from + window);
    if (loudness(part) < 0.03) continue;
    const hertz = pitchOf(part, rate, { low: 75, high: 1000, sure: 0.8 });
    if (hertz) heard.push({ at: from + window / 2, hertz });
  }
  const voiced = (heard.length * hop) / samples.length;
  if (heard.length < 3 || voiced < 0.25) return null;
  const middle = middleOf(heard.map(({ hertz }) => hertz));
  // Um pulo de oitava é engano da leitura, e não da voz.
  const track = heard.map(({ at, hertz }) => ({ at, hertz: hertz * 2 ** -Math.round(Math.log2(hertz / middle)) }));
  const smooth = track.map(({ at }, index) => ({ at, hertz: middleOf(track.slice(Math.max(0, index - 1), index + 2).map(({ hertz }) => hertz)) }));
  const out: number[] = [];
  let next = 0;
  for (let read = 0; read < samples.length - 1; ) {
    const whole = Math.floor(read);
    out.push(samples[whole] + (samples[whole + 1] - samples[whole]) * (read - whole));
    while (next < smooth.length && smooth[next].at < read) next++;
    const [before, after] = [smooth[Math.max(0, next - 1)], smooth[Math.min(smooth.length - 1, next)]];
    const part = after.at > before.at ? Math.min(1, Math.max(0, (read - before.at) / (after.at - before.at))) : 0;
    read += Math.min(2, Math.max(0.5, middle / (before.hertz + (after.hertz - before.hertz) * part)));
  }
  return { samples: Float32Array.from(out), hertz: middle };
}

export type Voice = {
  /** O som como veio, para a bateria. */
  raw: Float32Array<ArrayBuffer>;
  /** O som com nota, para o que canta. */
  sung: Float32Array<ArrayBuffer>;
  rate: number;
  hertz: number;
  /** O pedaço, em segundos, que pode repetir sem estalo para segurar a nota. */
  from: number;
  to: number;
};

/** Transforma qualquer som em um instrumento. */
export function voiceOf(samples: Float32Array, rate: number): Voice {
  const raw = trim(samples, rate);
  const flat = flatten(raw, rate);
  const sung = Float32Array.from(flat ? trim(flat.samples, rate) : trim(ring(raw, rate, 261.63), rate));
  const window = Math.min(sung.length, Math.round(rate * 0.05));
  let tone = flat?.hertz ?? 261.63;
  let strongest = 0;
  let spot = 0;
  // O laço fica no trecho mais forte que tem a nota, e a afinação final é a dele.
  if (flat)
    for (let from = 0; from + window <= sung.length; from += window >> 1) {
      const part = sung.subarray(from, from + window);
      const loud = loudness(part);
      if (loud <= strongest * 1.05) continue;
      const found = pitchOf(part, rate, { low: 75, high: 1000, sure: 0.8 });
      if (found && Math.abs(Math.log2(found / flat.hertz)) < 0.12) [tone, strongest, spot] = [found, loud, from];
    }

  // O laço: onde a nota foi medida, um número inteiro de voltas da onda, com a emenda misturada.
  const period = rate / tone;
  const start = Math.min(flat ? Math.max(spot, Math.round(period * 2)) : Math.round(sung.length * 0.16), Math.floor(sung.length * 0.7));
  const loop = Math.max(1, Math.min(Math.round((flat ? 0.09 : 0.16) * tone), Math.floor((sung.length - start) / period) - 1));
  const length = Math.max(8, Math.round(loop * period));
  const blend = Math.min(Math.round(length * 0.35), start);
  const end = Math.min(sung.length, start + length);
  const before = sung.slice(start - blend, start);
  for (let at = 0; at < blend; at++) {
    const part = (at + 1) / blend;
    const place = end - blend + at;
    sung[place] += (before[at] - sung[place]) * part;
  }
  return { raw, sung, rate, hertz: tone, from: start / rate, to: end / rate };
}

/** Os sons para quem não tem microfone, feitos na hora por contas. */
export const READY = ["meow", "aah", "glass", "kiss", "knock"] as const;
export type Ready = (typeof READY)[number];

export function readySound(kind: Ready, rate = 44100): Float32Array {
  const long = { meow: 0.72, aah: 0.7, glass: 0.9, kiss: 0.24, knock: 0.95 }[kind];
  const out = new Float32Array(Math.round(rate * long));
  let phase = 0;
  let seed = 11;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  /** Uma garganta: pulsos com brilho nos formantes da vogal. */
  const throat = (hertz: number, formants: number[]) => {
    phase += hertz / rate;
    let sum = 0;
    for (let harmonic = 1; harmonic < 26; harmonic++) {
      const at = hertz * harmonic;
      if (at > 5200) break;
      const shine = formants.reduce((most, formant, order) => most + Math.exp(-(((at - formant) / (110 + order * 70)) ** 2)) / (1 + order * 0.8), 0.045);
      sum += Math.sin(phase * harmonic * Math.PI * 2) * shine * harmonic ** -0.25;
    }
    return sum;
  };
  for (let at = 0; at < out.length; at++) {
    const time = at / rate;
    const part = time / long;
    if (kind === "meow") {
      const mouth = Math.sin(Math.min(1, part * 1.15) * Math.PI);
      out[at] = throat(560 + Math.sin(Math.min(1, part * 1.6) * Math.PI) * 190 - part * 90, [420 + mouth * 850, 1500 + mouth * 900, 3300]) * mouth ** 0.7;
    } else if (kind === "aah") out[at] = throat(233 * (1 + Math.sin(time * 34) * 0.006), [760, 1240, 2650]) * Math.min(1, part * 14, (1 - part) * 5);
    else if (kind === "glass") for (const [ratio, loud, fall] of [[1, 1, 3.6], [3, 0.42, 6], [6, 0.26, 11], [10, 0.16, 22]]) out[at] += Math.sin(time * Math.PI * 2 * 880 * ratio) * loud * Math.exp(-time * fall);
    else if (kind === "knock")
      // O nó do dedo na porta: madeira que responde grave e morre logo.
      for (const start of [0, 0.23, 0.7]) {
        const since = time - start;
        if (since > 0) out[at] += (Math.sin(since * Math.PI * 2 * 148) + 0.5 * Math.sin(since * Math.PI * 2 * 334) + noise() * 0.35 * Math.exp(-since * 500)) * Math.min(1, since / 0.0008) * Math.exp(-since * 34);
      }
    else {
      phase += (500 + part * 2300) / rate;
      out[at] = Math.sin(phase * Math.PI * 2) * Math.max(0, part - 0.35) ** 1.4 * (part < 0.93 ? 1 : (1 - part) * 14) + noise() * 0.12 * part ** 2;
    }
  }
  return out;
}
