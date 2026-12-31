import { hertzOf } from "../pitch.ts";
import { lengthOf, stepOf, timeOf, type Hit, type Player, type Song } from "./songs.ts";
import type { Voice } from "./voice.ts";

/** O volume de cada um na mistura, depois de igualados. */
const LEVEL: Record<Player, number> = { drums: 0.2, bass: 0.17, melody: 0.125, choir: 0.075 };

/** Um filtro comum de segunda ordem, por amostra. `high` tira os graves; sem ele, tira os agudos. */
export function createFilter(rate: number, frequency: number, high = false, q = 0.7) {
  const angle = (2 * Math.PI * Math.min(frequency, rate * 0.45)) / rate;
  const [cos, soft] = [Math.cos(angle), Math.sin(angle) / (2 * q)];
  const side = high ? (1 + cos) / 2 : (1 - cos) / 2;
  const [b0, b1, a1, a2] = [side / (1 + soft), (high ? -2 : 2) * (side / (1 + soft)), (-2 * cos) / (1 + soft), (1 - soft) / (1 + soft)];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return (value: number) => {
    const out = b0 * value + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = value;
    y2 = y1;
    y1 = out;
    return out;
  };
}

/** Lê o som em outra velocidade, repetindo o laço se houver um. */
function createReader(samples: Float32Array, loop?: { from: number; to: number }) {
  let at = 0;
  return (speed: number) => {
    const whole = Math.floor(at);
    if (whole >= samples.length - 1) return 0;
    const value = samples[whole] + (samples[whole + 1] - samples[whole]) * (at - whole);
    at += speed;
    if (loop && at >= loop.to - 1) at -= loop.to - loop.from;
    return value;
  };
}
const fadeOf = (time: number, hold: number, fall: number) => (time < hold ? 1 : Math.exp((-6.5 * (time - hold)) / fall));

/** Uma pancada da bateria, com o som da pessoa por cima e um corpo sintético por baixo. */
function strike(kind: Hit["kind"], { raw, rate: from, hertz }: Voice, rate: number) {
  const out = new Float32Array(Math.round(rate * { kick: 0.34, snare: 0.2, hat: 0.07 }[kind]));
  const read = createReader(raw);
  const base = from / rate / hertz;
  let seed = 23;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  if (kind === "kick") {
    const low = createFilter(rate, 900);
    let phase = 0;
    for (let at = 0; at < out.length; at++) {
      const time = at / rate;
      const drop = Math.exp(-time * 26);
      phase += (46 + 110 * drop) / rate;
      out[at] = (low(read((62 + 170 * drop) * base)) * 0.9 * fadeOf(time, 0.05, 0.2) + Math.sin(phase * Math.PI * 2) * 0.8 * fadeOf(time, 0.05, 0.24)) * Math.min(1, time / 0.002);
    }
    return out;
  }
  const snare = kind === "snare";
  const own = createFilter(rate, snare ? 500 : 4200, true);
  const hiss = createFilter(rate, snare ? 1500 : 7000, true);
  for (let at = 0; at < out.length; at++) {
    const time = at / rate;
    out[at] = own(read((snare ? 420 : 2600) * base)) * (snare ? 1 : 0.6) * fadeOf(time, snare ? 0.035 : 0.008, snare ? 0.12 : 0.035) + hiss(noise()) * (snare ? 0.3 : 0.2) * fadeOf(time, 0.004, snare ? 0.11 : 0.03);
  }
  return out;
}

/** Uma volta da música com uma parte só. O que passa do fim entra no começo, para o laço não ter emenda. */
export function perform(voice: Voice, song: Song, player: Player, rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(lengthOf(song) * rate));
  const add = (samples: Float32Array, time: number, loud: number) => {
    const start = Math.round(time * rate);
    for (let at = 0; at < samples.length; at++) out[(start + at) % out.length] += samples[at] * loud;
  };
  if (player === "drums") {
    const kit = { kick: strike("kick", voice, rate), snare: strike("snare", voice, rate), hat: strike("hat", voice, rate) };
    for (const { at, kind, loud } of song.hits) add(kit[kind], timeOf(song, at), loud);
  } else {
    const [colour, attack] = { bass: [620, 0.008], melody: [4600, 0.008], choir: [1900, 0.03] }[player];
    const loop = { from: Math.round(voice.from * voice.rate), to: Math.round(voice.to * voice.rate) };
    // Tocado mais rápido, o agudo do som viraria chiado: sai antes.
    const highest = Math.max(...song[player].map(({ note }) => hertzOf(note))) / voice.hertz;
    const clear = createFilter(voice.rate, (voice.rate * 0.42) / Math.max(1, highest));
    const source = voice.sung.map(clear);
    const ready = new Map<string, Float32Array>();
    for (const { at, note, long, loud } of song[player]) {
      const key = `${note}:${long}`;
      let sung = ready.get(key);
      if (!sung) {
        const hold = long * stepOf(song.bpm) * 0.86;
        sung = new Float32Array(Math.round((hold + 0.16) * rate));
        const speed = (hertzOf(note) / voice.hertz) * (voice.rate / rate);
        const read = createReader(source, loop);
        const [bright, dull] = [createFilter(rate, colour * 1.9), createFilter(rate, colour)];
        for (let sample = 0; sample < sung.length; sample++) {
          const time = sample / rate;
          const value = read(speed);
          const shine = Math.exp(-time * 14);
          sung[sample] = (bright(value) * shine + dull(value) * (1 - shine)) * Math.min(1, time / attack) * fadeOf(time, hold, 0.16);
        }
        ready.set(key, sung);
      }
      add(sung, timeOf(song, at), loud);
    }
  }
  // Iguala as partes: um sopro e um grito saem do mesmo tamanho.
  let sum = 0;
  for (const value of out) sum += value ** 2;
  const gain = LEVEL[player] / Math.max(0.004, Math.sqrt(sum / out.length));
  for (let at = 0; at < out.length; at++) out[at] = Math.tanh(out[at] * gain);
  return out;
}
