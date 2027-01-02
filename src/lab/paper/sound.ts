import { createBank, type Recipe } from "../audio/bank";
import { playClip } from "../audio/clips";
import { knock, organ } from "../audio/club";
import { createDesk } from "../audio/desk";
import { createFilter, createNoise } from "../band/kit";
import { hertzOf } from "../pitch";
import type { Gait } from "./kind";
import { scoreOf, voiceOf } from "./score";

export const BPM = 102;
const TAU = Math.PI * 2;

/** Corda beliscada: um punhado de chiado dando voltas em um caminho do tamanho da nota. */
const pluck =
  (note: number, { long = 0.7, dull = 0.5, hold = 0.994 } = {}): Recipe =>
  (rate) => {
    const size = rate / hertzOf(note);
    const noise = createNoise(note);
    const ring = Float32Array.from({ length: Math.ceil(size) + 1 }, () => noise());
    let soft = 0;
    for (let at = 0; at < ring.length; at++) ring[at] = soft += (ring[at] - soft) * (1 - dull * 0.6);
    const out = new Float32Array(Math.round(rate * long));
    let past = 0;
    for (let at = 0; at < out.length; at++) {
      const back = at - size;
      const from = back < 0 ? ring[at % ring.length] : out[Math.floor(back)] * (1 - (back % 1)) + out[Math.min(at - 1, Math.floor(back) + 1)] * (back % 1);
      past += (from - past) * (1 - dull * 0.42);
      out[at] = back < 0 ? from : past * hold;
    }
    let peak = 0;
    for (const value of out) peak = Math.max(peak, Math.abs(value));
    const fade = rate * 0.06;
    return out.map((value, at) => (value / (peak || 1)) * 0.8 * Math.min(1, at / (rate * 0.001)) * Math.min(1, (out.length - at) / fade) * Math.exp((-2.2 * at) / out.length));
  };
/** Flauta de papel: um sopro com um assobio dentro. */
const flute =
  (note: number, long = 0.8): Recipe =>
  (rate) => {
    const noise = createNoise(7);
    const band = createFilter(rate, hertzOf(note) * 1.6, false, 1.4);
    let phase = 0;
    return Float32Array.from({ length: Math.round(rate * long) }, (_, at) => {
      const time = at / rate;
      phase += (hertzOf(note) * (1 + 0.006 * Math.sin(time * TAU * 5.2) * Math.min(1, time * 4))) / rate;
      const shape = Math.min(1, time / 0.05) * Math.min(1, (long - time) / 0.16);
      return (Math.sin(phase * TAU) * 0.6 + Math.sin(phase * TAU * 2) * 0.12 + band(noise()) * 0.2) * shape * 0.8;
    });
  };
/** Papel: muitos estalinhos secos, mais juntos onde a mão puxa mais. */
const rustle =
  (long: number, { from = 1800, to = 5200, dense = 900, seed = 5, grow = false } = {}): Recipe =>
  (rate) => {
    const noise = createNoise(seed);
    const [low, high] = [createFilter(rate, from, true, 0.9), createFilter(rate, to)];
    let snap = 0;
    return Float32Array.from({ length: Math.round(rate * long) }, (_, at) => {
      const part = at / (rate * long);
      if (at % 64 === 0) low.tune(from * (grow ? 0.7 + part : 1.4 - part * 0.6));
      const force = Math.sin(Math.min(1, part * 1.1) * Math.PI) ** 0.7;
      if (Math.abs(noise()) < (dense * force) / rate) snap = 0.5 + Math.abs(noise()) * 0.8;
      snap *= 1 - 260 / rate;
      return high(low(noise())) * (snap + 0.16 * force) * force * 1.5;
    });
  };
const splash: Recipe = (rate) => {
  const noise = createNoise(13);
  const low = createFilter(rate, 3000, false, 1.3);
  return Float32Array.from({ length: Math.round(rate * 0.6) }, (_, at) => {
    const time = at / rate;
    if (at % 64 === 0) low.tune(500 + 3600 * Math.exp(-time * 9));
    return low(noise()) * Math.min(1, time / 0.012) * Math.exp(-time * 7) * (0.8 + 0.2 * Math.sin(time * 70)) * Math.min(1, (0.6 - time) / 0.05);
  });
};
const KIT = {
  low: pluck(43, { long: 0.9, dull: 0.75, hold: 0.992 }),
  mid: pluck(62, { long: 0.6, dull: 0.55 }),
  high: pluck(79, { long: 0.5, dull: 0.36 }),
  flute: flute(74),
  glass: knock([[440, 1, 0.34], [440 * 3.93, 0.22, 0.09], [440 * 9.2, 0.06, 0.03]], { long: 0.9 }),
  wood: knock([[880, 1, 0.035], [1420, 0.5, 0.022]], { noise: 0.3, long: 0.16 }),
  reed: organ([60], { long: 0.9, fall: 2.4, bars: [1, 0.3, 0.52, 0.12, 0.2], drive: 1.5 }),
  scrape: rustle(0.16, { from: 2600, to: 7000, dense: 1600, seed: 9 }),
  peel: rustle(1.25, { from: 1500, dense: 700, grow: true }),
  tear: rustle(1.7, { from: 900, to: 6200, dense: 2600, seed: 21 }),
  tap: rustle(0.11, { from: 700, to: 3000, dense: 500, seed: 31 }),
  splash,
} satisfies Record<string, Recipe>;
type Name = keyof typeof KIT;
/** A nota em que cada som foi feito: as outras são a mesma, mais depressa ou mais devagar. */
const MADE: Partial<Record<Name, number>> = { low: 43, mid: 62, high: 79, flute: 74, glass: 69, reed: 60 };

/** A bandinha: cada bicho é um músico, e a música é quem está no mundo. */
export function createBandstand() {
  const desk = createDesk({ volume: 0.85, room: 1.5, wet: 0.26 });
  let kit: Record<Name, AudioBuffer> | null = null;
  let live = true;
  let group: { id: number; gait: Gait; size: number }[] = [];
  const started = performance.now();
  void createBank(KIT, { live: () => live }).then((made) => (kit = made));
  const play = (name: Name, volume: number, { note, at, wet = 0.5, side = 0 }: { note?: number; at?: number; wet?: number; side?: number } = {}) => {
    const place = desk.now;
    if (!place || !kit) return;
    const { audio, out, room } = place;
    const rate = note === undefined || MADE[name] === undefined ? 1 : 2 ** ((note - MADE[name]) / 12);
    const pan = audio.createStereoPanner();
    pan.pan.value = side;
    const send = audio.createGain();
    send.gain.value = wet;
    pan.connect(out);
    pan.connect(send).connect(room);
    playClip(audio, kit[name], pan, at ?? audio.currentTime, volume, rate).source.addEventListener("ended", () => (pan.disconnect(), send.disconnect()));
  };
  /** A voz de cada jeito de andar, em três notinhas. */
  const sing = (gait: Gait, size: number, side = 0) => {
    const now = desk.now?.audio.currentTime ?? 0;
    const { name, notes, volume } = voiceOf(gait, size);
    notes.forEach((note, at) => play(name, volume, { note, at: now + at * 0.09, side }));
  };
  return {
    get end() {
      return desk.speaker.end;
    },
    get audio() {
      return desk.now?.audio ?? null;
    },
    wake() {
      desk.wake();
      if (!desk.transport && group.length)
        desk.run({
          bpm: BPM,
          swing: 0.16,
          onStep: (step, at) => scoreOf(group, step).forEach(({ name, note, volume, side }) => play(name, volume, { note, at, side, wet: 0.4 })),
        });
    },
    /** Em batidas: a mesma conta com som e sem som, para o passo nunca parar. */
    beat: () => (desk.transport && desk.now ? desk.transport.heard / 4 : ((performance.now() - started) / 60000) * BPM),
    seat(next: typeof group) {
      group = next;
      if (!group.length) desk.rest();
      else if (desk.now) this.wake();
    },
    peel: () => play("peel", 0.5),
    tear: () => play("tear", 0.5),
    splash: (hard: number, side: number) => play("splash", 0.1 + hard * 0.26, { side }),
    land: (hard: number, side: number) => hard > 0.25 && play("tap", 0.1 + hard * 0.24, { side }),
    draw: () => play("scrape", 0.05),
    /** Alguém acabou de nascer: a banda inteira responde. */
    born: () => [67, 71, 74, 79].forEach((note, at) => play("high", 0.3, { note, at: (desk.now?.audio.currentTime ?? 0) + at * 0.07 })),
    sing,
    stop() {
      live = false;
      desk.stop();
    },
  };
}
export type Bandstand = ReturnType<typeof createBandstand>;
