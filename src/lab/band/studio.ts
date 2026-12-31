import type { createSpeaker } from "../audio/speaker";
import { perform } from "./mix";
import { lengthOf, PLAYERS, SONGS, stepOf, timeOf, type Player, type Song, type Style } from "./songs";
import type { Voice } from "./voice";
import { wavOf } from "./wav";

const PAN: Record<Player, number> = { drums: 0, bass: 0, melody: 0.12, choir: -0.12 };

/** Mede o quanto cada boca abre em cada instante, pelas notas da música. */
export function mouthsAt(song: Song, time: number) {
  const step = stepOf(song.bpm);
  const loop = lengthOf(song);
  const open = (starts: number, long: number, fall: number) => {
    const since = (time - starts + loop) % loop;
    return since < long ? Math.min(1, since / 0.03) : Math.max(0, 1 - (since - long) / fall);
  };
  const mouth = { kick: 0, snare: 0, hat: 0, bass: 0, melody: 0, choir: 0, note: 72 };
  for (const { at, kind, loud } of song.hits) mouth[kind] = Math.max(mouth[kind], open(timeOf(song, at), 0.03, kind === "hat" ? 0.09 : 0.16) * loud);
  for (const player of ["bass", "melody", "choir"] as const)
    for (const { at, note, long } of song[player]) {
      const value = open(timeOf(song, at), long * step * 0.86, 0.12);
      if (value <= mouth[player]) continue;
      mouth[player] = value;
      if (player === "melody") mouth.note = note;
    }
  return mouth;
}
export type Mouths = ReturnType<typeof mouthsAt>;

export function createBand(speaker: ReturnType<typeof createSpeaker>) {
  let song: Song | null = null;
  let started = 0;
  let playing: { source: AudioBufferSourceNode; gain: GainNode }[] = [];
  let stems: Float32Array<ArrayBuffer>[] = [];
  let rate = 44100;
  const muted = new Set<Player>();

  const hush = (fall = 0.05) => {
    const now = speaker.now?.audio.currentTime ?? 0;
    for (const { source, gain } of playing) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, fall / 3);
      source.stop(now + fall * 2);
    }
    playing = [];
  };
  return {
    get song() {
      return playing.length ? song : null;
    },
    /** O segundo da música, de 0 até o fim da volta. */
    get time() {
      const audio = speaker.now?.audio;
      if (!audio || !song) return 0;
      const late = audio.outputLatency || audio.baseLatency || 0;
      return Math.max(0, (audio.currentTime - late - started) % lengthOf(song));
    },
    /** Monta a banda com este som e começa do primeiro compasso. */
    play(voice: Voice, style: Style) {
      const { audio, out } = speaker.wake();
      rate = audio.sampleRate;
      const next = SONGS[style];
      const made = PLAYERS.map((player) => perform(voice, next, player, rate));
      hush();
      [song, stems] = [next, made];
      started = audio.currentTime + 0.06;
      playing = made.map((samples, at) => {
        const buffer = audio.createBuffer(1, samples.length, rate);
        buffer.copyToChannel(samples, 0);
        const source = audio.createBufferSource();
        Object.assign(source, { buffer, loop: true });
        const gain = audio.createGain();
        gain.gain.value = muted.has(PLAYERS[at]) ? 0 : 1;
        const pan = audio.createStereoPanner();
        pan.pan.value = PAN[PLAYERS[at]];
        source.connect(gain).connect(pan).connect(out);
        source.start(started);
        return { source, gain };
      });
    },
    mute(player: Player, on: boolean) {
      if (on) muted.add(player);
      else muted.delete(player);
      playing[PLAYERS.indexOf(player)]?.gain.gain.setTargetAtTime(on ? 0 : 1, speaker.now?.audio.currentTime ?? 0, 0.015);
    },
    hush: () => hush(),
    /** Duas voltas da música, com quem está cantando agora. */
    save() {
      if (!stems.length) return null;
      const length = stems[0].length;
      const sides = [new Float32Array(length * 2), new Float32Array(length * 2)];
      stems.forEach((stem, which) => {
        const player = PLAYERS[which];
        if (muted.has(player)) return;
        const angle = ((PAN[player] + 1) * Math.PI) / 4;
        const parts = [Math.cos(angle) * 1.3, Math.sin(angle) * 1.3];
        for (let at = 0; at < length * 2; at++) sides.forEach((side, index) => (side[at] += stem[at % length] * parts[index]));
      });
      for (const side of sides) for (let at = 0; at < side.length; at++) side[at] = Math.tanh(side[at]);
      return new Blob([wavOf(sides, rate)], { type: "audio/wav" });
    },
  };
}
