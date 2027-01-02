import { createBank, type Recipe } from "../audio/bank";
import { hall } from "../audio/hall";
import { createSpeaker, hissOf } from "../audio/speaker";
import { RATE } from "../cans/voice";
import { babble, type Mood } from "../living/voice";
import { BOUNCE, type Ball, type Touch, type Who } from "./game";

/** Uma batida seca: várias notas curtas juntas, com um estalo na frente. */
const knock =
  (notes: readonly [hz: number, loud: number, fade: number][], click: number, long = 0.16): Recipe =>
  (rate) => {
    const out = new Float32Array(Math.round(rate * long));
    let seed = 7;
    for (let at = 0; at < out.length; at++) {
      const time = at / rate;
      seed = (seed * 16807) % 2147483647;
      out[at] = notes.reduce((sum, [hz, loud, fade]) => sum + Math.sin(2 * Math.PI * hz * time) * loud * Math.exp(-time / fade), 0) + (seed / 1073741823 - 1) * click * Math.exp(-time / 0.0016);
    }
    return out;
  };
const SOUNDS = {
  paddle: knock([[1180, 0.5, 0.02], [2420, 0.28, 0.011], [330, 0.42, 0.026]], 0.35),
  table: knock([[960, 0.55, 0.028], [1830, 0.3, 0.015], [3300, 0.12, 0.007], [205, 0.35, 0.045]], 0.25),
  floor: knock([[640, 0.5, 0.03], [1410, 0.2, 0.014], [150, 0.25, 0.05]], 0.15),
} satisfies Record<string, Recipe>;
/** As notas que o quique ganha quando a troca cresce: ré menor de cinco notas, subindo. */
const LADDER = [293.66, 349.23, 392, 440, 523.25, 587.33, 698.46, 783.99, 880, 1046.5];
const RISES = 4;

export type TableSound = ReturnType<typeof createTableSound>;
/** `clock` é o relógio do jogo, em segundos: o som sai na hora certa, e não quando a conta é feita. */
export function createTableSound(clock: () => number) {
  const speaker = createSpeaker(0.95);
  let bank: Partial<Record<keyof typeof SOUNDS, AudioBuffer>> = {};
  let gone = false;
  let air: { room: ConvolverNode } | null = null;
  void createBank(SOUNDS, { live: () => !gone }).then((ready) => void (bank = ready));
  /** O que foi marcado para tocar e ainda não tocou. */
  const pending = new Set<AudioScheduledSourceNode>();

  /** O ponto de onde um som vem: `far` é 0 na minha mão e 1 na mão do outro. */
  const spot = (audio: AudioContext, out: AudioNode, far: number, side: number, loud: number) => {
    const [gain, dull, pan] = [audio.createGain(), audio.createBiquadFilter(), audio.createStereoPanner()];
    gain.gain.value = loud * (1 - far * 0.66);
    dull.type = "lowpass";
    dull.frequency.value = 11_000 - far * 7600;
    pan.pan.value = Math.max(-1, Math.min(1, side * (1 - far * 0.5)));
    dull.connect(gain).connect(pan).connect(out);
    if (air) {
      const wet = audio.createGain();
      wet.gain.value = 0.1 + far * 0.16;
      pan.connect(wet).connect(air.room);
    }
    return dull;
  };
  const when = (audio: AudioContext, at: number) => Math.max(audio.currentTime, audio.currentTime + at - clock() - (audio.outputLatency || audio.baseLatency || 0));
  const start = (source: AudioScheduledSourceNode, at: number) => {
    pending.add(source);
    source.onended = () => pending.delete(source);
    source.start(at);
  };
  const hit = (name: keyof typeof SOUNDS, at: number, far: number, side: number, loud: number, rate = 1) => {
    const now = speaker.now;
    const buffer = bank[name];
    if (!now || !buffer) return;
    const source = now.audio.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(spot(now.audio, now.out, far, side, loud));
    start(source, when(now.audio, at));
  };
  /** A bola cortando o ar: um chiado que gira, cresce ao chegar e some ao se afastar. */
  const rush = ({ from, at, long, lane }: Ball) => {
    const now = speaker.now;
    if (!now) return;
    const { audio, out } = now;
    const source = audio.createBufferSource();
    source.buffer = hissOf(audio);
    source.loop = true;
    const [band, gain, spin, depth, pan] = [audio.createBiquadFilter(), audio.createGain(), audio.createOscillator(), audio.createGain(), audio.createStereoPanner()];
    const begin = when(audio, at);
    const left = Math.max(0.1, at + long - clock() - (audio.outputLatency || audio.baseLatency || 0));
    const end = audio.currentTime + left;
    const [near, away] = [0.2, 0.012];
    band.type = "bandpass";
    band.Q.value = 2.4;
    band.frequency.setValueAtTime(from ? 620 : 1500, begin);
    band.frequency.exponentialRampToValueAtTime(from ? 1750 : 560, end);
    gain.gain.setValueAtTime(from ? away : near * 0.6, begin);
    gain.gain.exponentialRampToValueAtTime(from ? near : away, end);
    // Passou da raquete, ela ainda se ouve um instante atrás de quem errou.
    gain.gain.exponentialRampToValueAtTime(0.001, end + 0.22);
    spin.frequency.setValueAtTime(19, begin);
    spin.frequency.linearRampToValueAtTime(31, end);
    depth.gain.value = 0.5;
    const swirl = audio.createGain();
    swirl.gain.value = 0.55;
    spin.connect(depth).connect(swirl.gain);
    pan.pan.setValueAtTime(0, begin);
    pan.pan.linearRampToValueAtTime(lane * (from ? 0.9 : 0.4), end);
    source.connect(band).connect(swirl).connect(gain).connect(pan).connect(out);
    start(source, begin);
    start(spin, begin);
    source.stop(end + 0.24);
    spin.stop(end + 0.24);
  };
  const note = (hz: number, at: number, far: number, side: number, loud: number, fade = 0.5) => {
    const now = speaker.now;
    if (!now) return;
    const from = when(now.audio, at);
    const into = spot(now.audio, now.out, far, side, 1);
    for (const [ratio, much, quick] of [[1, 1, 1], [3.93, 0.22, 0.3]] as const) {
      const [voice, gain] = [now.audio.createOscillator(), now.audio.createGain()];
      voice.frequency.value = hz * ratio;
      gain.gain.setValueAtTime(0, from);
      gain.gain.linearRampToValueAtTime(loud * much, from + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, from + fade * quick);
      voice.connect(gain).connect(into);
      start(voice, from);
      voice.stop(from + fade * quick + 0.02);
    }
  };
  const hush = () => {
    for (const source of pending) source.stop();
    pending.clear();
  };

  return {
    wake() {
      const now = speaker.wake();
      air ??= hall(now, matchMedia("(pointer: coarse)").matches ? 0.9 : 1.5, 0.5);
    },
    get awake() {
      return !!speaker.now;
    },
    fly(ball: Ball, rally: number) {
      hush();
      const { from, at, long, lane, touch } = ball;
      const strong: Record<Touch, [loud: number, rate: number]> = { serve: [0.75, 0.96], soft: [0.5, 0.88], good: [0.85, 1], perfect: [1, 1.1] };
      const [loud, rate] = strong[touch];
      hit("paddle", at, from, from ? 0 : lane * 0.3, loud, rate);
      if (touch === "perfect") note(146.83, at, from, 0, 0.34, 0.3);
      rush(ball);
      // O quique é o aviso: dali até a raquete é sempre a mesma parte do caminho.
      const far = from ? 1 - BOUNCE : BOUNCE;
      hit("table", at + long * BOUNCE, far * 0.9, lane * (from ? 0.7 : 0.35), 0.95, 1 + (touch === "perfect" ? 0.06 : 0));
      if (rally >= RISES) note(LADDER[(rally - RISES) % LADDER.length] / (rally - RISES >= LADDER.length ? 1 : 2), at + long * BOUNCE, far * 0.6, lane * 0.3, 0.16);
    },
    /** O aviso de quem não sente vibração, como no iPhone: uma batida grave e baixa, quase um coração. */
    cue: (at: number) => note(73.42, at, 0, 0, 0.3, 0.14),
    whiff(who: Who) {
      const now = speaker.now;
      if (!now) return;
      const { audio, out } = now;
      const source = audio.createBufferSource();
      source.buffer = hissOf(audio);
      const [band, gain] = [audio.createBiquadFilter(), audio.createGain()];
      band.type = "bandpass";
      band.frequency.setValueAtTime(500, audio.currentTime);
      band.frequency.exponentialRampToValueAtTime(1500, audio.currentTime + 0.09);
      gain.gain.setValueAtTime(0, audio.currentTime);
      gain.gain.linearRampToValueAtTime(who ? 0.05 : 0.16, audio.currentTime + 0.06);
      gain.gain.linearRampToValueAtTime(0, audio.currentTime + 0.18);
      source.connect(band).connect(gain).connect(out);
      source.start();
      source.stop(audio.currentTime + 0.2);
    },
    /** A bola perdida quica no chão, cada vez mais depressa, e vai embora. */
    drop(loser: Who, lane: number, at: number) {
      let [time, gap] = [at + 0.12, 0.36];
      for (let bounce = 0; bounce < 11; bounce++) {
        hit("floor", time, loser ? 1 : 0.15 + bounce * 0.03, Math.max(-1, Math.min(1, lane * 0.5 + (lane < 0 ? -1 : 1) * bounce * 0.07)), 0.6 * 0.8 ** bounce, 1 + bounce * 0.012);
        time += gap;
        gap *= 0.74;
      }
    },
    /** Quem está no escuro bate palmas, tanto mais quanto maior foi a troca. */
    clap(rally: number, at: number) {
      const now = speaker.now;
      if (!now || rally < 4) return;
      const people = Math.min(9, Math.floor(rally / 2));
      const { audio, out } = now;
      for (let one = 0; one < people; one++) {
        const [side, pace, from] = [Math.random() * 1.8 - 0.9, 0.2 + Math.random() * 0.07, when(audio, at) + 0.25 + Math.random() * 0.25];
        const into = spot(audio, out, 0.75 + Math.random() * 0.25, side, 0.5);
        for (let beat = 0; beat < 5 + people * 0.5; beat++) {
          const [source, gain, band] = [audio.createBufferSource(), audio.createGain(), audio.createBiquadFilter()];
          source.buffer = hissOf(audio);
          band.type = "bandpass";
          band.frequency.value = 950 + Math.random() * 700;
          band.Q.value = 1.1;
          const time = from + beat * pace + Math.random() * 0.02;
          gain.gain.setValueAtTime(0.34 * (1 - beat / (7 + people)), time);
          gain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
          source.connect(band).connect(gain).connect(into);
          source.start(time, Math.random());
          source.stop(time + 0.06);
        }
      }
    },
    /** O fim do jogo: a mesma escada, subindo ou descendo. */
    finish(won: boolean, at: number) {
      (won ? [0, 2, 3, 5] : [5, 3, 1, 0]).forEach((step, turn) => note(LADDER[step], at + 0.5 + turn * 0.15, 0.1, 0, 0.3, turn === 3 ? 1.4 : 0.5));
    },
    say(mood: Mood, seed: number, size: number) {
      const now = speaker.now;
      if (!now) return;
      const data = babble(mood, seed, size);
      const buffer = now.audio.createBuffer(1, data.length, RATE);
      buffer.getChannelData(0).set(data);
      const source = now.audio.createBufferSource();
      source.buffer = buffer;
      source.connect(spot(now.audio, now.out, 0.55, 0, 0.5));
      source.start();
    },
    hush,
    stop() {
      gone = true;
      speaker.stop();
    },
  };
}
