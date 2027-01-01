import { hertzOf } from "../pitch.ts";
import type { Heard } from "./hear.ts";
import { BASS, CHORDS, createFilter, holdOf, kitOf, roomOf } from "./kit.ts";
import { lengthOf, stepOf, timeOf, type Player, type Song, type Style } from "./songs.ts";
import type { Voice } from "./voice.ts";

/** Uma parte da banda pronta: os dois lados, do tamanho da música. */
export type Stem = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
/** O volume de cada um, depois de igualados. A pessoa vem na frente. */
const LEVEL: Record<Player, number> = { drums: 0.15, bass: 0.12, choir: 0.075, melody: 0.17 };
/** Quanto de sala e de eco cada estilo põe na pessoa e nos acordes. */
const SPACE: Record<Style, { room: number; long: number; dull: number; echo: number; /** Quanto o bumbo abaixa o resto. */ pump: number }> = {
  deep: { room: 0.3, long: 1.6, dull: 0.35, echo: 0.42, pump: 0.6 },
  piano: { room: 0.22, long: 1.3, dull: 0.6, echo: 0.2, pump: 0.45 },
  slow: { room: 0.42, long: 2.6, dull: 0.4, echo: 0.28, pump: 0 },
  samba: { room: 0.14, long: 0.7, dull: 0.5, echo: 0, pump: 0 },
  baile: { room: 0.1, long: 0.5, dull: 0.6, echo: 0.24, pump: 0.2 },
  waltz: { room: 0.3, long: 1.8, dull: 0.5, echo: 0, pump: 0 },
};

/** Lê o som em outra velocidade, repetindo o laço se houver um. */
function createReader(samples: Float32Array, from = 0, loop?: { from: number; to: number }) {
  let at = from;
  return (speed: number) => {
    const whole = Math.floor(at);
    if (whole >= samples.length - 1) return 0;
    const value = samples[whole] + (samples[whole + 1] - samples[whole]) * (at - whole);
    at += speed;
    if (loop && at >= loop.to - 1) at -= loop.to - loop.from;
    return value;
  };
}

/** O nível de quem está tocando, sem contar o silêncio: uma parte que quase não toca não pode sair berrando. */
function evenOut(stem: Float32Array, level: number, rate: number) {
  const block = Math.round(rate * 0.05);
  let [sum, blocks] = [0, 0];
  for (let from = 0; from + block <= stem.length; from += block) {
    let own = 0;
    for (let at = from; at < from + block; at++) own += stem[at] ** 2;
    if (own / block > 1e-5) [sum, blocks] = [sum + own / block, blocks + 1];
  }
  const gain = level / Math.max(0.003, Math.sqrt(sum / Math.max(1, blocks)));
  for (let at = 0; at < stem.length; at++) stem[at] = Math.tanh(stem[at] * gain * 1.15) / 1.15;
}

/** Toca uma peça inteira com o som da pessoa. O que passa do fim entra no começo, para o laço não ter emenda. */
export function perform(voice: Voice, heard: Heard, song: Song, rate: number, players: readonly Player[] = ["drums", "bass", "melody", "choir"]): Partial<Record<Player, Stem>> {
  const size = Math.floor(lengthOf(song) * rate);
  const step = stepOf(song.bpm);
  const space = SPACE[song.style];
  const add = (out: Float32Array, samples: Float32Array, time: number, loud: number) => {
    const start = Math.round(time * rate);
    for (let at = 0; at < samples.length; at++) out[(start + at) % size] += samples[at] * loud;
  };
  const speed = voice.rate / rate;
  const made: Partial<Record<Player, Stem>> = {};

  /** Um pedaço da gravação, na altura pedida. Curto como veio: a pessoa precisa se reconhecer. */
  const cutOf = (bit: number, note: number | null, long: number) => {
    const { from, to, note: own } = heard.bits[bit];
    const pace = (note === null || own === null ? 1 : 2 ** ((note - own) / 12)) * speed;
    const read = createReader(voice.raw, from * voice.rate);
    const seconds = Math.min(long, (to - from + 0.03) / (pace / speed));
    const out = new Float32Array(Math.round((seconds + 0.03) * rate));
    for (let at = 0; at < out.length; at++) out[at] = read(pace) * Math.min(1, at / (rate * 0.002)) * holdOf(at / rate, seconds, 0.03);
    return out;
  };
  /** A nota sustentada da pessoa, com o laço dela. */
  const sungOf = (note: number, hold: number) => {
    const read = createReader(voice.sung, 0, { from: Math.round(voice.from * voice.rate), to: Math.round(voice.to * voice.rate) });
    const pace = (hertzOf(note) / voice.hertz) * speed;
    const out = new Float32Array(Math.round((hold + 0.2) * rate));
    for (let at = 0; at < out.length; at++) out[at] = read(pace) * Math.min(1, at / (rate * 0.012)) * holdOf(at / rate, hold, 0.2);
    return out;
  };

  for (const player of players) {
    const dry = new Float32Array(size);
    if (player === "drums") {
      const kit = kitOf(song.style, rate);
      // A percussão da pessoa: o começo do som dela, sem o grave que brigaria com o bumbo.
      const thin = createFilter(rate, 240, true);
      const own = cutOf(0, null, 0.16).map((value) => thin(value));
      for (const { at, kind, loud } of song.hits) {
        const samples = kind === "own" ? own : kit[kind];
        if (samples) add(dry, samples, timeOf(song, at), loud * { kick: 0.95, snare: 0.5, hat: 0.2, open: 0.22, tick: 0.26, own: 0.5 }[kind]);
      }
    } else {
      const ready = new Map<string, Float32Array>();
      const once = (key: string, build: () => Float32Array) => ready.get(key) ?? (ready.set(key, build()), ready.get(key)!);
      if (player === "melody") {
        for (const { at, long, bit, note, loud, sung, whole } of song.melody) {
          const hold = long * step * 0.92;
          const samples = whole ? voice.raw : once(`${bit} ${note} ${long} ${sung}`, () => (sung && note !== null ? sungOf(note, hold) : cutOf(bit, note, hold)));
          if (whole) {
            const from = Math.round(timeOf(song, at) * rate);
            const read = createReader(samples);
            for (let place = 0; place < (samples.length / voice.rate) * rate; place++) dry[(from + place) % size] += read(speed) * loud;
          } else add(dry, samples, timeOf(song, at), loud);
        }
      } else {
        const play = (player === "bass" ? BASS : CHORDS)[song.style];
        for (const { at, note, long, loud } of song[player]) add(dry, once(`${note} ${long} ${loud}`, () => play(rate, note, long * step * 0.92, loud)), timeOf(song, at), loud);
        // O coro da banda ainda é a pessoa: por baixo do instrumento, ela canta o acorde.
        if (player === "choir" && heard.note !== null) {
          const soft = createFilter(rate, 1700);
          const under = new Float32Array(size);
          const near = Math.round((heard.note - 60) / 12) * 12;
          for (const { at, note, long, loud } of song.choir) if (long > 1.5) add(under, once(`sung ${note} ${long}`, () => sungOf(note + Math.max(-12, Math.min(12, near)), long * step * 0.92)), timeOf(song, at), loud);
          for (let at = 0; at < size; at++) dry[at] += soft(under[at]) * 0.22;
        }
      }
    }
    evenOut(dry, LEVEL[player], rate);
    if (player === "drums" || player === "bass") {
      made[player] = [dry, dry];
      continue;
    }
    // Eco no contratempo, um lado de cada vez, só no que ensaia espaço.
    const wet = Float32Array.from(dry);
    const stem: Stem = [new Float32Array(size), new Float32Array(size)];
    const gap = Math.round(3 * step * rate);
    const echo = player === "melody" ? space.echo : space.echo * 0.5;
    // Sozinha, a pessoa soa como gravou: o eco dela não pode encobrir a própria fala.
    for (let at = 0; at < size; at++) {
      const [once_, twice] = [dry[(at - gap + size) % size] * echo, dry[(at - gap * 2 + size) % size] * echo * echo];
      stem[0][at] = dry[at] + once_ * 0.85 + twice * 0.3;
      stem[1][at] = dry[at] + once_ * 0.3 + twice * 0.85;
      wet[at] = dry[at] + (once_ + twice) * 0.5;
    }
    const room = roomOf(wet, rate, space.long, space.dull);
    const much = space.room * (player === "melody" ? 0.55 : 0.8);
    room.forEach((side, which) => side.forEach((value, at) => (stem[which][at] += value * much)));
    made[player] = stem;
  }

  // O bumbo abre espaço, e quem acompanha se abaixa quando a pessoa canta.
  const kicks = song.hits.filter(({ kind, loud }) => kind === "kick" && loud > 0.6).map(({ at }) => timeOf(song, at));
  const dip = new Float32Array(size).fill(1);
  if (space.pump)
    for (const time of kicks) {
      const from = Math.round(time * rate);
      const long = Math.round(rate * 0.24);
      for (let at = 0; at < long; at++) dip[(from + at) % size] = Math.min(dip[(from + at) % size], 1 - space.pump * (1 - at / long) ** 1.6 * Math.min(1, at / (rate * 0.004)));
    }
  const front = made.melody?.[0];
  let follow = 0;
  for (let at = 0; at < size; at++) {
    const voiceLevel = front ? Math.abs(front[at]) : 0;
    follow += (voiceLevel - follow) * (voiceLevel > follow ? 0.004 : 0.0002);
    const back = dip[at] * (1 - Math.min(0.42, follow * 1.7));
    if (made.choir) for (const side of made.choir) side[at] *= back;
    if (made.bass) made.bass[0][at] *= dip[at];
    if (made.melody && space.pump) for (const side of made.melody) side[at] *= 1 - (1 - dip[at]) * 0.25;
  }
  return made;
}
