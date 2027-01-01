import { hertzOf } from "../pitch.ts";
import { createFilter, createNoise, createSaw } from "../band/kit.ts";
import type { Recipe } from "./bank.ts";

/** Os sons de pista, todos feitos por contas. Cada função desenha uma batida inteira. */
const TAU = Math.PI * 2;
/** O fim encosta no zero, para nada terminar com um estalo. */
const draw = (rate: number, seconds: number, each: (time: number, at: number) => number) => {
  const out = new Float32Array(Math.round(rate * seconds));
  const fade = Math.min(out.length >> 2, Math.round(rate * 0.008));
  for (let at = 0; at < out.length; at++) out[at] = each(at / rate, at) * Math.min(1, (out.length - at) / fade);
  return out;
};
const level = (sound: Float32Array, to: number) => {
  let peak = 0;
  for (const value of sound) peak = Math.max(peak, Math.abs(value));
  return peak ? sound.map((value) => (value / peak) * to) : sound;
};

/** O bumbo: um golpe que cai para o grave e um peito que segura. */
export const kick =
  ({ from = 190, to = 47, fall = 0.03, long = 0.34, click = 0.25, drive = 1.7 } = {}): Recipe =>
  (rate) => {
    let phase = 0;
    const noise = createNoise(3);
    const dull = createFilter(rate, 3800);
    return level(
      draw(rate, long * 1.35, (time) => {
        phase += (to + (from - to) * Math.exp(-time / fall) + 34 * Math.exp(-time / 0.11)) / rate;
        const body = Math.tanh(Math.sin(phase * TAU) * drive) / Math.tanh(drive);
        return body * Math.min(1, time / 0.0008) * Math.exp(-((time / long) ** 2.4) * 2.6) + dull(noise()) * click * Math.exp(-time * 260);
      }),
      0.95,
    );
  };
/** Palmas: quatro mãos que não batem juntas e a sala atrás. */
export const clap =
  ({ tone = 1250, long = 0.2, seed = 11 } = {}): Recipe =>
  (rate) => {
    const [noise, low, high] = [createNoise(seed), createFilter(rate, tone * 0.62, true, 0.9), createFilter(rate, tone * 4.4)];
    const times = [0, 0.0095, 0.0205, 0.0285];
    return level(
      draw(rate, long * 2.2, (time) => {
        const last = times.findLast((start) => start <= time) ?? 0;
        const since = time - last;
        const shape = last === times[3] ? 0.75 * Math.exp((-4.2 * since) / long) + 0.25 * Math.exp((-1.9 * since) / long) : Math.exp(-since * 420);
        return high(low(noise())) * shape;
      }),
      0.8,
    );
  };
/** Prato: seis ondas quadradas que não combinam, mais ar, tudo acima dos médios. */
export const hat =
  ({ long = 0.035, low = 7600, seed = 7, soft = 0.0004 } = {}): Recipe =>
  (rate) => {
    const [noise, cut, trim] = [createNoise(seed), createFilter(rate, low, true, 0.8), createFilter(rate, 13500)];
    const tones = [2050, 3037, 3690, 5210, 5920, 8010].map((hertz) => hertz * (1 + seed * 0.0021));
    return level(
      draw(rate, long * 2.4, (time) => {
        const metal = tones.reduce((sum, hertz) => sum + Math.sign(Math.sin(time * TAU * hertz)), 0) / 6;
        return trim(cut(metal * 0.6 + noise() * 0.7)) * Math.min(1, time / soft) * Math.exp((-4.2 * time) / long);
      }),
      0.7,
    );
  };
export const shaker =
  ({ long = 0.07, seed = 19 } = {}): Recipe =>
  (rate) => {
    const [noise, low, high] = [createNoise(seed), createFilter(rate, 4800, true), createFilter(rate, 11000)];
    return level(draw(rate, long * 1.9, (time) => high(low(noise())) * Math.min(1, time / (long * 0.35)) * Math.exp((-3.6 * time) / long)), 0.6);
  };
/** Madeira, metal ou couro pequeno: poucos modos, cada um com sua queda. */
export const knock =
  (modes: readonly (readonly [hertz: number, loud: number, fall: number])[], { drop = 0, noise: grit = 0, long = 0.3 } = {}): Recipe =>
  (rate) => {
    const noise = createNoise(29);
    const phases = modes.map(() => 0);
    return level(
      draw(rate, long, (time) => {
        const slide = 1 + drop * Math.exp(-time * 38);
        return modes.reduce((sum, [hertz, loud, fall], at) => {
          phases[at] += (hertz * slide) / rate;
          return sum + Math.sin(phases[at] * TAU) * loud * Math.exp(-time / fall);
        }, noise() * grit * Math.exp(-time * 190)) * Math.min(1, time / 0.0007);
      }),
      0.8,
    );
  };
/** O baixo da pista: redondo embaixo, com um estalo de órgão em cima. */
export const bass =
  (note: number, { long = 1.1, bite = 0.55, drive = 1.5, sub = 1 } = {}): Recipe =>
  (rate) => {
    const angle = (TAU * hertzOf(note)) / rate;
    const saw = createSaw(hertzOf(note), rate);
    const tone = createFilter(rate, 900, false, 1.4);
    return level(
      draw(rate, long, (time, at) => {
        if (at % 32 === 0) tone.tune(170 + 1500 * Math.exp(-time * 15));
        const wave = Math.sin(at * angle) * sub + Math.sin(at * angle * 2) * 0.35 * Math.exp(-time * 4) + Math.sin(at * angle * 3) * 0.2 * Math.exp(-time * 9) + tone(saw()) * bite;
        return (Math.tanh(wave * drive) / Math.tanh(drive * 1.6)) * Math.min(1, time / 0.004) * Math.exp(-time * 1.1);
      }),
      0.85,
    );
  };
/** Acorde de sintetizador: serras quase iguais, com o filtro que fecha depois do ataque. Sai em dois lados. */
export const stab =
  (notes: readonly number[], { open = 2600, shut = 420, pace = 9, long = 0.9, fall = 3.4, spread = 9, q = 1.3 } = {}): Recipe =>
  (rate) => {
    const side = (lean: number) => {
      const saws = notes.flatMap((note, index) => [-1, 1].map((sign) => createSaw(hertzOf(note + ((sign + lean * 0.5) * spread) / 100), rate, (index * 0.37 + (sign + 1) * 0.21 + lean * 0.13 + 1) % 1)));
      const [first, second] = [createFilter(rate, open, false, q), createFilter(rate, open, false, 0.6)];
      return draw(rate, long, (time, at) => {
        if (at % 32 === 0) {
          const cut = shut + (open - shut) * Math.exp(-time * pace);
          first.tune(cut);
          second.tune(cut * 1.6);
        }
        return second(first(saws.reduce((sum, saw) => sum + saw(), 0) / saws.length)) * Math.min(1, time / 0.003) * Math.exp(-time * fall);
      });
    };
    const [left, right] = [side(-1), side(1)];
    let peak = 0.001;
    for (const one of [left, right]) for (const value of one) peak = Math.max(peak, Math.abs(value));
    return [left.map((value) => (value / peak) * 0.8), right.map((value) => (value / peak) * 0.8)];
  };
/** Um tapete para tocar em volta: o fim se mistura ao começo. */
export const pad =
  (notes: readonly number[], { seconds = 6, cut = 900, spread = 11, air = 0 } = {}): Recipe =>
  (rate) => {
    const blend = 1.2;
    const side = (lean: number) => {
      const voices = notes.flatMap((note, index) => [-1, 0, 1].map((sign) => createSaw(hertzOf(note + ((sign + lean * 0.4) * spread) / 100), rate, (index * 0.29 + sign * 0.33 + lean * 0.17 + 2) % 1)));
      const [first, second] = [createFilter(rate, cut, false, 0.8), createFilter(rate, cut * 1.5, false, 0.6)];
      const [noise, thin] = [createNoise(31 + lean), createFilter(rate, 5200, true)];
      const raw = Array.from({ length: Math.round((seconds + blend) * rate) }, (_, at) => {
        if (at % 64 === 0) first.tune(cut * (1 + 0.35 * Math.sin((at / rate / seconds) * TAU)));
        return second(first(voices.reduce((sum, voice) => sum + voice(), 0) / voices.length)) + thin(noise()) * air;
      });
      const long = Math.round(seconds * rate);
      const edge = Math.round(blend * rate);
      return Float32Array.from({ length: long }, (_, at) => (at < edge ? raw[at] * Math.sin(((at / edge) * Math.PI) / 2) + raw[long + at] * Math.cos(((at / edge) * Math.PI) / 2) : raw[at]));
    };
    const [left, right] = [side(-1), side(1)];
    let peak = 0.001;
    for (const one of [left, right]) for (const value of one) peak = Math.max(peak, Math.abs(value));
    return [left.map((value) => (value / peak) * 0.6), right.map((value) => (value / peak) * 0.6)];
  };
/** Um chiado que cresce, para a subida. */
export const riser =
  ({ seconds = 4, from = 500, to = 9000 } = {}): Recipe =>
  (rate) => {
    const [noise, band, thin] = [createNoise(41), createFilter(rate, from, false, 3.2), createFilter(rate, 300, true)];
    return level(
      draw(rate, seconds, (time, at) => {
        const part = time / seconds;
        if (at % 48 === 0) band.tune(from * (to / from) ** part);
        return thin(band(noise())) * part ** 1.6;
      }),
      0.6,
    );
  };
/** O prato da virada: tudo de uma vez, e some devagar. */
export const crash =
  ({ seconds = 2.6 } = {}): Recipe =>
  (rate) => {
    const [noise, low, high] = [createNoise(53), createFilter(rate, 3400, true), createFilter(rate, 12000)];
    return level(draw(rate, seconds, (time) => high(low(noise())) * Math.min(1, time / 0.002) * (0.5 * Math.exp(-time * 9) + 0.5 * Math.exp((-3.4 * time) / seconds))), 0.6);
  };
/** Órgão de tubos de lata: poucos senos somados, com um clique no ataque. É o acorde do deep house. */
export const organ =
  (notes: readonly number[], { long = 0.7, fall = 4.2, bars = [1, 0.7, 0.45, 0.22, 0.12], drive = 1.2 } = {}): Recipe =>
  (rate) => {
    const waves = notes.flatMap((note) => bars.map((loud, at) => ({ angle: (TAU * hertzOf(note) * (at + 1)) / rate, loud })));
    const dull = createFilter(rate, 3600);
    return level(
      draw(rate, long, (time, at) => {
        const sum = waves.reduce((total, { angle, loud }) => total + Math.sin(at * angle) * loud, 0) / notes.length;
        return dull(Math.tanh(sum * drive)) * Math.min(1, time / 0.0025) * (0.35 * Math.exp(-time * 26) + 0.65 * Math.exp(-time * fall));
      }),
      0.8,
    );
  };
/** Uma voz sem letra: uma serra que passa por três ressonâncias da boca. */
export const vowel =
  (note: number, { long = 0.8, mouth = [[730, 1], [1090, 0.6], [2440, 0.28]] as readonly (readonly [number, number])[], fall = 3 } = {}): Recipe =>
  (rate) => {
    const saws = [-6, 5].map((cents, at) => createSaw(hertzOf(note + cents / 100), rate, at * 0.4));
    const noise = createNoise(note);
    // Um pico de ressonância é a diferença entre dois filtros vizinhos.
    const tracts = mouth.map(([hertz, loud]) => ({ loud, low: createFilter(rate, hertz * 1.12, false, 2.6), high: createFilter(rate, hertz * 0.88, true, 2.6) }));
    return level(
      draw(rate, long, (time) => {
        const breath = (saws[0]() + saws[1]()) * 0.5 + noise() * 0.06;
        return tracts.reduce((sum, { loud, low, high }) => sum + high(low(breath)) * loud, 0) * Math.min(1, time / 0.045) * Math.exp(-Math.max(0, time - long * 0.35) * fall);
      }),
      0.7,
    );
  };
