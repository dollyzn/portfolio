import type { Speaker } from "../audio/speaker";
import type { Heard } from "./hear";
import type { Stem } from "./mix";
import type { Made, Order } from "./render.worker";
import { lengthOf, PLAYERS, stepOf, timeOf, type Player, type Song } from "./songs";
import type { Voice } from "./voice";
import { wavOf } from "./wav";

/** Mede o quanto cada boca abre em cada instante, pelas notas da música. */
export function mouthsAt(song: Song, time: number) {
  const step = stepOf(song.bpm);
  const loop = lengthOf(song);
  const open = (starts: number, long: number, fall: number) => {
    const since = (time - starts + loop) % loop;
    return since < long ? Math.min(1, since / 0.03) : Math.max(0, 1 - (since - long) / fall);
  };
  const mouth = { kick: 0, snare: 0, hat: 0, bass: 0, melody: 0, choir: 0, note: 0 };
  for (const { at, kind, loud } of song.hits) {
    const lip = kind === "kick" ? "kick" : kind === "snare" || kind === "own" ? "snare" : "hat";
    mouth[lip] = Math.max(mouth[lip], open(timeOf(song, at), 0.03, lip === "hat" ? 0.09 : 0.16) * loud);
  }
  for (const player of ["bass", "choir"] as const) for (const { at, long } of song[player]) mouth[player] = Math.max(mouth[player], open(timeOf(song, at), long * step * 0.86, 0.12));
  const middle = song.melody.find(({ note }) => note !== null)?.note ?? 0;
  for (const { at, long, note } of song.melody) {
    const value = open(timeOf(song, at), long * step * 0.86, 0.12);
    if (value <= mouth.melody) continue;
    mouth.melody = value;
    mouth.note = note === null ? 0 : note - middle;
  }
  return mouth;
}
export type Mouths = ReturnType<typeof mouthsAt>;

type Line = { source: AudioBufferSourceNode; gain: GainNode };

export function createBand(speaker: Speaker) {
  let song: Song | null = null;
  let started = 0;
  let playing: Line[] = [];
  let alone: Line | null = null;
  let stems: Stem[] = [];
  let rate = 44100;
  let turn = 0;
  let worker: Worker | null = null;
  const muted = new Set<Player>();

  const drop = ({ source, gain }: Line, at: number, fall = 0.05) => {
    gain.gain.cancelScheduledValues(at);
    gain.gain.setTargetAtTime(0, at, fall / 5);
    source.stop(at + fall * 1.6);
  };
  const hush = () => {
    const now = speaker.now?.audio.currentTime ?? 0;
    for (const line of playing) drop(line, now);
    if (alone) drop(alone, now);
    playing = [];
    alone = null;
  };
  const line = (audio: AudioContext, out: AudioNode, sides: readonly Float32Array<ArrayBuffer>[], volume: number): Line => {
    const buffer = audio.createBuffer(sides.length, sides[0].length, rate);
    sides.forEach((side, at) => buffer.copyToChannel(side, at));
    const source = audio.createBufferSource();
    Object.assign(source, { buffer, loop: true });
    const gain = audio.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(out);
    return { source, gain };
  };
  return {
    get song() {
      return alone || playing.length ? song : null;
    },
    /** O segundo da música, de 0 até o fim da volta. */
    get time() {
      const audio = speaker.now?.audio;
      if (!audio || !song) return 0;
      const heard = audio.currentTime - (audio.outputLatency || audio.baseLatency || 0) - started;
      // Enquanto a banda se apronta, a abertura dá voltas.
      return Math.max(0, heard) % (playing.length ? lengthOf(song) : (song.alone.length * song.bar * stepOf(song.bpm)));
    },
    /** A pessoa entra na hora, sozinha. A banda é tocada fora da tela e entra no primeiro compasso livre. */
    play(voice: Voice, heard: Heard, next: Song, onReady: () => void) {
      const { audio, out } = speaker.wake();
      const mine = ++turn;
      hush();
      rate = matchMedia("(pointer: coarse)").matches ? 32000 : 44100;
      song = next;
      stems = [];
      const opening = next.alone.length * next.bar * stepOf(next.bpm);
      const first = new Float32Array(Math.round(opening * rate));
      for (let at = 0; at < first.length; at++) {
        const from = (at * voice.rate) / rate;
        const whole = Math.floor(from);
        if (whole >= voice.raw.length - 1) break;
        first[at] = voice.raw[whole] + (voice.raw[whole + 1] - voice.raw[whole]) * (from - whole);
      }
      alone = line(audio, out, [first], muted.has("melody") ? 0 : 0.5);
      started = audio.currentTime + 0.03;
      alone.source.start(started);

      worker?.terminate();
      worker = new Worker(new URL("./render.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }: MessageEvent<Made>) => {
        worker?.terminate();
        worker = null;
        if (mine !== turn || !speaker.now) return;
        stems = data.stems;
        const now = audio.currentTime;
        const enter = started + Math.max(1, Math.ceil((now + 0.06 - started) / opening)) * opening;
        playing = PLAYERS.map((player, at) => line(audio, out, stems[at][0] === stems[at][1] ? [stems[at][0]] : stems[at], muted.has(player) ? 0 : 1));
        for (const { source } of playing) source.start(enter, opening);
        if (alone) drop(alone, enter - 0.004, 0.01);
        alone = null;
        started = enter - opening;
        onReady();
      };
      worker.postMessage({ id: mine, voice, heard, song: next, rate } satisfies Order);
    },
    mute(player: Player, on: boolean) {
      if (on) muted.add(player);
      else muted.delete(player);
      const now = speaker.now?.audio.currentTime ?? 0;
      playing[PLAYERS.indexOf(player)]?.gain.gain.setTargetAtTime(on ? 0 : 1, now, 0.015);
      if (player === "melody") alone?.gain.gain.setTargetAtTime(on ? 0 : 0.5, now, 0.015);
    },
    hush() {
      turn++;
      worker?.terminate();
      worker = null;
      hush();
    },
    /** A música inteira, com quem está cantando agora. */
    save() {
      if (!stems.length) return null;
      const sides = [new Float32Array(stems[0][0].length), new Float32Array(stems[0][0].length)];
      stems.forEach((stem, which) => {
        if (!muted.has(PLAYERS[which])) sides.forEach((side, index) => stem[index].forEach((value, at) => (side[at] += value)));
      });
      for (const side of sides) for (let at = 0; at < side.length; at++) side[at] = Math.tanh(side[at] * 1.1) * 0.95;
      return new Blob([wavOf(sides, rate)], { type: "audio/wav" });
    },
  };
}
