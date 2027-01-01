import { hertzOf } from "../pitch.ts";
import type { Drum, Style } from "./songs.ts";

/** Os instrumentos que acompanham, feitos por contas. Cada estilo tem os seus. */
const TAU = Math.PI * 2;
export const createNoise = (seed = 23) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

/** Um filtro comum de segunda ordem, por amostra. `high` tira os graves; sem ele, tira os agudos. */
export function createFilter(rate: number, frequency: number, high = false, q = 0.7) {
  let [b0, b1, a1, a2] = [0, 0, 0, 0];
  const tune = (to: number) => {
    const angle = (TAU * Math.min(to, rate * 0.45)) / rate;
    const [cos, soft] = [Math.cos(angle), Math.sin(angle) / (2 * q)];
    const side = high ? (1 + cos) / 2 : (1 - cos) / 2;
    [b0, b1, a1, a2] = [side / (1 + soft), (high ? -2 : 2) * (side / (1 + soft)), (-2 * cos) / (1 + soft), (1 - soft) / (1 + soft)];
  };
  tune(frequency);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  const run = (value: number) => {
    const out = b0 * value + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = value;
    y2 = y1;
    y1 = out;
    return out;
  };
  return Object.assign(run, { tune });
}
/** Serra sem o chiado metálico das altas: a quina é arredondada na passagem. */
export function createSaw(hertz: number, rate: number, phase = 0) {
  const step = hertz / rate;
  return () => {
    phase += step;
    if (phase >= 1) phase -= 1;
    let value = phase * 2 - 1;
    if (phase < step) value -= -((phase / step - 1) ** 2);
    else if (phase > 1 - step) value -= ((phase - 1) / step + 1) ** 2;
    return value;
  };
}
/** Fica em 1 enquanto a nota dura e desce depois, sem degrau. */
export const holdOf = (time: number, hold: number, fall: number) => (time < hold ? 1 : Math.exp((-6.5 * (time - hold)) / fall));
const make = (rate: number, seconds: number, each: (time: number, at: number) => number) => {
  const out = new Float32Array(Math.round(rate * seconds));
  const fade = Math.min(out.length >> 2, Math.round(rate * 0.006));
  for (let at = 0; at < out.length; at++) out[at] = each(at / rate, at) * Math.min(1, (out.length - at) / fade);
  return out;
};

/** Pele grave: cai de uma altura para outra. */
function skin(rate: number, { from, to, fall, long, click = 0.2, drive = 1 }: { from: number; to: number; fall: number; long: number; click?: number; drive?: number }) {
  let phase = 0;
  const noise = createNoise();
  return make(rate, long * 1.5, (time) => {
    phase += (to + (from - to) * Math.exp(-time / fall)) / rate;
    return (Math.tanh(Math.sin(phase * TAU) * drive) / Math.tanh(drive)) * holdOf(time, long * 0.25, long * 1.1) * Math.min(1, time / 0.0012) + noise() * click * Math.exp(-time * 420);
  });
}
/** Chiado com um filtro de cada lado. */
function puff(rate: number, { low, high, attack = 0.0008, long, times = [0] }: { low: number; high: number; attack?: number; long: number; times?: number[] }) {
  const [noise, bottom, top] = [createNoise(low), createFilter(rate, low, true), createFilter(rate, high)];
  return make(rate, long * 1.6 + times.at(-1)!, (time) => {
    const last = times.findLast((start) => start <= time) ?? 0;
    const since = time - last;
    return top(bottom(noise())) * 2.2 * Math.min(1, since / attack) * Math.exp((-4.6 * since) / (last === times.at(-1) ? long : 0.012));
  });
}
const both = (one: Float32Array, two: Float32Array, part: number) => Float32Array.from({ length: Math.max(one.length, two.length) }, (_, at) => (one[at] ?? 0) + (two[at] ?? 0) * part);
/** Madeira ou metal curto. */
const tick = (rate: number, hertz: number, long: number, sides = [1, 2.71]) => make(rate, long * 2, (time) => sides.reduce((sum, ratio, at) => sum + (Math.sin(time * TAU * hertz * ratio) * Math.exp((-5 * time * (1 + at * 0.7)) / long)) / (1 + at), 0) * Math.min(1, time / 0.0006));

const clap = (rate: number, long = 0.16) => puff(rate, { low: 900, high: 5200, long, times: [0, 0.011, 0.021] });
const KITS: Record<Style, (rate: number) => Partial<Record<Drum, Float32Array>>> = {
  deep: (rate) => ({ kick: skin(rate, { from: 150, to: 47, fall: 0.032, long: 0.3, click: 0.1 }), snare: clap(rate, 0.13), hat: puff(rate, { low: 8200, high: 15000, long: 0.03 }), open: puff(rate, { low: 7200, high: 14000, attack: 0.004, long: 0.13 }), tick: tick(rate, 1650, 0.03) }),
  piano: (rate) => ({ kick: skin(rate, { from: 230, to: 52, fall: 0.026, long: 0.26, click: 0.35, drive: 1.8 }), snare: both(clap(rate, 0.2), skin(rate, { from: 260, to: 185, fall: 0.03, long: 0.1, click: 0 }), 0.4), hat: puff(rate, { low: 9000, high: 16000, long: 0.024 }), open: puff(rate, { low: 6800, high: 15000, long: 0.17 }) }),
  slow: (rate) => ({ kick: skin(rate, { from: 95, to: 49, fall: 0.04, long: 0.34, click: 0.04 }), snare: puff(rate, { low: 1500, high: 6500, attack: 0.02, long: 0.24 }), hat: puff(rate, { low: 5200, high: 11000, attack: 0.008, long: 0.06 }) }),
  samba: (rate) => ({ kick: skin(rate, { from: 82, to: 61, fall: 0.05, long: 0.42, click: 0.08 }), snare: tick(rate, 520, 0.05, [1, 1.52, 2.3]), hat: puff(rate, { low: 5600, high: 12000, attack: 0.012, long: 0.055 }), tick: tick(rate, 760, 0.045, [1, 1.8, 2.94]) }),
  baile: (rate) => ({ kick: skin(rate, { from: 210, to: 44, fall: 0.05, long: 0.36, click: 0.4, drive: 3 }), snare: both(skin(rate, { from: 420, to: 235, fall: 0.03, long: 0.13, click: 0.5, drive: 2 }), clap(rate, 0.09), 0.7), hat: puff(rate, { low: 7600, high: 14000, long: 0.03 }), tick: skin(rate, { from: 520, to: 350, fall: 0.02, long: 0.09, click: 0.2, drive: 1.5 }) }),
  waltz: (rate) => ({ kick: skin(rate, { from: 100, to: 58, fall: 0.03, long: 0.22, click: 0.06 }), hat: puff(rate, { low: 3800, high: 9500, attack: 0.006, long: 0.07 }), tick: tick(rate, 2350, 0.2, [1, 2.76, 5.4]) }),
};
export const kitOf = (style: Style, rate: number) => KITS[style](rate);

type Voice = (rate: number, note: number, hold: number, loud: number) => Float32Array;

/** Corda de martelo: parciais um pouco esticados, os agudos somem antes, e a força abre o brilho. */
const hammer: Voice = (rate, note, hold, loud) => {
  const base = hertzOf(note);
  const stretch = 0.00035;
  const parts = Array.from({ length: Math.min(14, Math.floor(7500 / base)) }, (_, index) => {
    const order = index + 1;
    const hertz = base * order * Math.sqrt(1 + stretch * order * order);
    return { angle: (TAU * hertz) / rate, loud: (order % 7 === 0 ? 0.3 : 1) * order ** (-1.35 + loud * 0.35), fall: 0.9 + order * 0.55 + base / 420 };
  });
  const noise = createNoise(note);
  const dull = createFilter(rate, 1800);
  return make(rate, hold + 0.18, (time, at) => {
    let sum = dull(noise()) * 0.5 * Math.exp(-time * 90);
    for (const { angle, loud: part, fall } of parts) sum += Math.sin(at * angle) * part * (0.72 * Math.exp(-time * fall * 2.2) + 0.28 * Math.exp(-time * fall * 0.5));
    return sum * 0.4 * Math.min(1, time / 0.002) * holdOf(time, hold, 0.16);
  });
};
/** Piano elétrico: um seno que treme o outro, com o tinido no ataque. */
const reeds: Voice = (rate, note, hold, loud) => {
  const angle = (TAU * hertzOf(note)) / rate;
  return make(rate, hold + 0.5, (time, at) => {
    const body = Math.sin(at * angle + Math.sin(at * angle) * (0.5 + loud) * Math.exp(-time * 1.8));
    const bell = Math.sin(at * angle + Math.sin(at * angle * 14) * 0.25 * Math.exp(-time * 9)) * 0.35;
    return (body + bell) * 0.5 * Math.exp(-time * 0.7) * (1 + Math.sin(time * TAU * 4.2) * 0.07) * Math.min(1, time / 0.004) * holdOf(time, hold, 0.45);
  });
};
/** Corda dedilhada: um sopro de chiado preso em um laço, que se amacia a cada volta. */
const nylon: Voice = (rate, note, hold) => {
  const period = rate / hertzOf(note);
  const size = Math.floor(period - 0.5);
  const slip = period - 0.5 - size;
  const noise = createNoise(note * 7);
  const soft = createFilter(rate, 2600);
  const line = Float32Array.from({ length: size + 1 }, () => soft(noise()) * 1.6);
  let [at, before] = [0, 0];
  const keep = 0.996 - Math.max(0, note - 60) * 0.00012;
  return make(rate, hold + 0.35, (time) => {
    const next = (at + 1) % line.length;
    const value = line[at] * slip + line[next] * (1 - slip);
    line[at] = ((value + before) / 2) * keep;
    before = value;
    at = next;
    return value * holdOf(time, hold, 0.3);
  });
};
/** Acorde de sintetizador: serras quase iguais atrás de um filtro que fecha. */
const stab =
  (open: number, shut: number, pace: number, spread: number): Voice =>
  (rate, note, hold, loud) => {
    const saws = [-spread, 0, spread].map((cents, index) => createSaw(hertzOf(note + cents / 100), rate, index * 0.31));
    const tone = createFilter(rate, open, false, 1.1);
    return make(rate, hold + 0.22, (time, at) => {
      if (at % 24 === 0) tone.tune(shut + (open - shut) * (0.4 + loud * 0.6) * Math.exp(-time * pace));
      return tone(saws.reduce((sum, saw) => sum + saw(), 0) / 3) * Math.min(1, time / 0.004) * holdOf(time, hold, 0.2);
    });
  };
/** Fole: palhetas dobradas que batem uma na outra. */
const bellows: Voice = (rate, note, hold) => {
  const saws = [-7, 7].map((cents, index) => createSaw(hertzOf(note + cents / 100), rate, index * 0.4));
  const [tone, thin] = [createFilter(rate, 2400), createFilter(rate, 260, true)];
  return make(rate, hold + 0.12, (time) => thin(tone(saws[0]() + saws[1]())) * 0.42 * Math.min(1, time / 0.03) * holdOf(time, hold, 0.1));
};
export const CHORDS: Record<Style, Voice> = { deep: stab(1500, 380, 9, 9), piano: hammer, slow: reeds, samba: nylon, baile: stab(3800, 900, 14, 5), waltz: bellows };

const round =
  (second: number, drive: number, long = 0): Voice =>
  (rate, note, hold) => {
    const angle = (TAU * hertzOf(note)) / rate;
    return make(rate, hold + 0.09 + long, (time, at) => (Math.tanh((Math.sin(at * angle) + Math.sin(at * angle * 2) * second * Math.exp(-time * 5)) * drive) / Math.tanh(drive)) * Math.min(1, time / 0.004) * holdOf(time, hold, 0.08 + long) * (long ? Math.exp(-time * 2.2) : 1));
  };
const pluckBass: Voice = (rate, note, hold) => {
  const saw = createSaw(hertzOf(note), rate);
  const angle = (TAU * hertzOf(note)) / rate;
  const tone = createFilter(rate, 900, false, 1.2);
  return make(rate, hold + 0.08, (time, at) => {
    if (at % 24 === 0) tone.tune(260 + 1100 * Math.exp(-time * 18));
    return (tone(saw()) * 0.7 + Math.sin(at * angle) * 0.6) * Math.min(1, time / 0.003) * holdOf(time, hold, 0.07);
  });
};
const upright: Voice = (rate, note, hold, loud) => both(nylon(rate, note, hold, loud), round(0.2, 1)(rate, note, hold, loud), 0.7);
export const BASS: Record<Style, Voice> = { deep: round(0.45, 1.4), piano: pluckBass, slow: round(0.15, 1), samba: upright, baile: round(0.3, 2.8, 0.25), waltz: upright };

/** Uma sala pequena: quatro ecos que se misturam. Entra mono, sai em dois lados. Roda o fim da peça antes, para o laço não ter emenda. */
export function roomOf(input: Float32Array, rate: number, seconds: number, dull: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const lines = [0.0297, 0.0371, 0.0411, 0.0437].map((time) => new Float32Array(Math.round(time * rate)));
  const keeps = lines.map(({ length }) => 10 ** ((-3 * length) / rate / seconds));
  const heads = [0, 0, 0, 0];
  const softs = [0, 0, 0, 0];
  const [left, right] = [new Float32Array(input.length), new Float32Array(input.length)];
  const lead = Math.min(input.length, Math.round(rate * seconds));
  for (let at = -lead; at < input.length; at++) {
    const value = input[at < 0 ? at + input.length : at];
    const outs = [0, 1, 2, 3].map((line) => lines[line][heads[line]]);
    const mean = (outs[0] + outs[1] + outs[2] + outs[3]) / 2;
    for (let line = 0; line < 4; line++) {
      softs[line] += ((outs[line] - mean) * keeps[line] - softs[line]) * dull;
      lines[line][heads[line]] = value + softs[line];
      heads[line] = (heads[line] + 1) % lines[line].length;
    }
    if (at < 0) continue;
    left[at] = outs[0] + outs[2] * 0.7;
    right[at] = outs[1] + outs[3] * 0.7;
  }
  return [left, right];
}
