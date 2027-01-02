import { createBank, type Recipe } from "../audio/bank";
import type { Desk } from "../audio/desk";
import { breeze } from "../audio/speaker";
import { RATE } from "../cans/voice";
import type { Beast } from "./chart";
import type { Lamp } from "./trip";

const TAU = Math.PI * 2;
const noise = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 1073741823 - 1;
const clip = (seconds: number, wave: (time: number, part: number) => number): Recipe => (rate) => {
  const out = new Float32Array(Math.round(rate * seconds));
  for (let at = 0; at < out.length; at++) out[at] = wave(at / rate, at / out.length) * Math.min(1, (out.length - at) / (rate * 0.02));
  return out;
};
/** Duas palhetas quase afinadas: é o batimento entre elas que faz a concertina. */
const reed = (hertz: number) =>
  clip(1.7, (time) => {
    const swell = Math.min(1, time / 0.035) * (0.82 + 0.18 * Math.min(1, time / 0.3)) * Math.exp(-Math.max(0, time - 0.5) * 2.6);
    let sum = 0;
    for (const [times, loud] of [[1, 0.5], [1.0042, 0.42], [2.004, 0.2]])
      for (let part = 1; part < 9; part++) sum += (Math.sin(TAU * hertz * times * part * time) * loud * (part % 2 ? 1 : 0.62)) / (part * (1 + part * 0.09));
    return sum * swell * 0.5;
  });
const slide = (from: number, to: number, seconds: number, rough: number, shape: (part: number) => number, tone = 3) => {
  const next = noise(9);
  let [phase, last] = [0, 0];
  return clip(seconds, (time, part) => {
    phase += (from + (to - from) * part) * (time - last) * TAU;
    last = time;
    let sum = 0;
    for (let at = 1; at <= tone; at++) sum += Math.sin(phase * at) / at;
    return (sum * 0.6 + next() * rough) * shape(part);
  });
};
const bell = (part: number) => Math.sin(Math.min(1, part) * Math.PI);
const rough = noise(5);
const SOUNDS = {
  low: reed(146.83),
  mid: reed(293.66),
  high: reed(587.33),
  /** O casco na pedra: madeira oca, e não estrondo. */
  bonk: clip(0.5, (time) => Math.sin(TAU * (92 - time * 60) * time) * Math.exp(-time * 11) * 0.9 + Math.sin(TAU * 331 * time) * Math.exp(-time * 30) * 0.35 + Math.sin(TAU * 517 * time) * Math.exp(-time * 42) * 0.25 + rough() * Math.exp(-time * 90) * 0.4),
  creak: clip(0.5, (time, part) => (((time * (38 + 30 * part)) % 1) * 2 - 1) * Math.sin(TAU * 420 * time) * bell(part) * 0.24),
  crab: clip(0.5, (time) => [0, 0.09, 0.2, 0.29].reduce((sum, at) => sum + (time > at ? Math.sin(TAU * 2100 * (time - at)) * Math.exp(-(time - at) * 130) : 0), 0) * 0.7),
  seal: slide(330, 240, 0.34, 0.25, (part) => bell(part) ** 0.5 * (0.6 + 0.4 * Math.sin(part * 90)), 6),
  gull: slide(1500, 980, 0.42, 0.04, (part) => bell(part) * (0.7 + 0.3 * Math.sin(part * 40)) * 0.5, 4),
  octopus: slide(140, 460, 0.28, 0, (part) => bell(part) ** 0.7, 1),
  penguin: slide(410, 380, 0.5, 0.05, (part) => bell(part) * (Math.sin(part * 120) > -0.3 ? 1 : 0.25) * 0.7, 7),
  turtle: slide(190, 120, 0.7, 0.3, (part) => bell(part) * 0.5, 2),
  tick: clip(0.16, (time) => Math.sin(TAU * 880 * time) * Math.exp(-time * 40) * 0.5 + Math.sin(TAU * 2640 * time) * Math.exp(-time * 70) * 0.2),
} satisfies Record<string, Recipe>;
type Name = keyof typeof SOUNDS;

/** Oito compassos de três, em ré menor com a sexta maior: cantiga de marinheiro. Cada linha é baixo e acorde, em meios-tons a partir do ré. */
const ROUND = [
  [0, [12, 15, 19]],
  [0, [12, 15, 19]],
  [-2, [10, 14, 17]],
  [-2, [10, 14, 17]],
  [3, [10, 15, 19]],
  [-4, [8, 12, 15]],
  [-5, [7, 11, 14]],
  [0, [12, 15, 19]],
] as const;
/** A melodia: meio-tom a partir do ré do meio, em quais dos doze passos do compasso. */
const TUNE: readonly (readonly (readonly [step: number, note: number])[])[] = [
  [[0, 7], [8, 12]],
  [[0, 15], [6, 14], [8, 12]],
  [[0, 10], [8, 12]],
  [[0, 14], [6, 12], [8, 10]],
  [[0, 7], [4, 10], [8, 15]],
  [[0, 12], [6, 10], [8, 8]],
  [[0, 11], [4, 7], [8, 14]],
  [[0, 12]],
];
const CHIME: Record<Lamp, readonly number[]> = { white: [12, 19], green: [12, 15, 19, 24], red: [1, 0] };
const BPM = 104;

export function createDeck(desk: Desk) {
  let bank: Partial<Record<Name, AudioBuffer>> = {};
  let gone = false;
  let water: { far: ReturnType<typeof breeze>; near: ReturnType<typeof breeze>; pan: StereoPannerNode; wind: ReturnType<typeof breeze> } | null = null;
  const mood = { leg: 0, move: 0, play: false, party: false, crew: [] as readonly Beast[] };
  let talked = 0;
  void createBank(SOUNDS, { live: () => !gone }).then((ready) => void (bank = ready));

  const play = (name: Name, { at, loud = 1, rate = 1, pan = 0, wet = 0.3 }: { at?: number; loud?: number; rate?: number; pan?: number; wet?: number } = {}) => {
    const [now, buffer] = [desk.now, bank[name]];
    if (!now || !buffer || loud < 0.01) return;
    const { audio, out, room } = now;
    const [source, gain, side] = [audio.createBufferSource(), audio.createGain(), audio.createStereoPanner()];
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = loud;
    side.pan.value = Math.max(-1, Math.min(1, pan));
    source.connect(gain).connect(side).connect(out);
    if (wet) {
      const send = audio.createGain();
      send.gain.value = wet;
      side.connect(send).connect(room);
    }
    source.start(Math.max(audio.currentTime, at ?? 0));
  };
  /** Uma nota da concertina, em meios-tons a partir do ré grave. */
  const note = (half: number, at: number | undefined, loud: number, pan = 0) => {
    const [name, from]: [Name, number] = half < 7 ? ["low", 0] : half < 19 ? ["mid", 12] : ["high", 24];
    play(name, { at, loud, rate: 2 ** ((half - from) / 12), pan, wet: 0.35 });
  };
  const onStep = (step: number, at: number) => {
    const part = step % 12;
    const bar = Math.floor(step / 12) % ROUND.length;
    const [bass, chord] = ROUND[bar];
    const { leg, move, party, crew } = mood;
    if (!mood.play && !party) return;
    const strong = party ? 1 : 0.35 + move * 0.65;
    if (part === 0) note(bass, at, 0.3 * strong, -0.1);
    // Cada trecho vencido traz uma parte da cantiga: primeiro o baixo, depois os acordes, e por fim a melodia.
    if ((leg > 0 || party) && (part === 4 || part === 8)) chord.forEach((half, index) => note(half, at + index * 0.006, 0.1 * strong, 0.25));
    if (leg > 1 || party) for (const [when, half] of TUNE[bar]) if (when === part) note(half + 12, at, 0.2 * strong, -0.2);
    if (party && crew.length && part % 4 === 0) {
      const who = crew[(Math.floor(step / 4) + bar) % crew.length];
      play(who, { at, loud: 0.34, pan: ((Math.floor(step / 4) % 3) - 1) * 0.5, rate: part ? 1 : 1.12 });
    }
  };
  return {
    wake() {
      const place = desk.wake();
      if (!water) {
        const { audio, out } = place;
        const pan = audio.createStereoPanner();
        pan.connect(out);
        water = { far: breeze(place, "lowpass", 420, 0.5), near: breeze({ audio, out: pan }, "bandpass", 1500, 0.6), pan, wind: breeze(place, "bandpass", 520, 2.4) };
      }
      if (!desk.transport) desk.run({ bpm: BPM, onStep });
    },
    play,
    /** O estado do mar, a cada quadro: `rock` é a pedra mais perto, de 0 a 1, e de que lado ela está. */
    sea({ speed, rock, side, wind, leg, on, party = false, crew = [] }: { speed: number; rock: number; side: number; wind: number; leg: number; on: boolean; party?: boolean; crew?: readonly Beast[] }) {
      Object.assign(mood, { leg, move: speed, play: on, party, crew });
      const now = desk.now;
      if (!now || !water) return;
      const at = now.audio.currentTime;
      const swell = 0.5 + 0.5 * Math.sin(at * 0.8);
      water.far.gain.gain.setTargetAtTime(0.16 + swell * 0.08 + speed * 0.07, at, 0.4);
      water.near.gain.gain.setTargetAtTime(rock * (0.12 + 0.16 * (0.5 + 0.5 * Math.sin(at * 2.1))), at, 0.12);
      water.pan.pan.setTargetAtTime(side * 0.9, at, 0.1);
      water.wind.gain.gain.setTargetAtTime(wind * 0.5, at, 0.35);
      water.wind.filter.frequency.setTargetAtTime(420 + wind * 420, at, 0.4);
    },
    bump(beast: Beast | null, side: number) {
      play("bonk", { loud: 0.9, pan: side * 0.3 });
      play("creak", { at: (desk.now?.audio.currentTime ?? 0) + 0.2, loud: 0.5 });
      if (beast) play(beast, { at: (desk.now?.audio.currentTime ?? 0) + 0.55, loud: 0.6, pan: side * 0.4 });
    },
    chime(lamp: Lamp, loud = 0.14) {
      const from = desk.now?.audio.currentTime ?? 0;
      CHIME[lamp].forEach((half, at) => note(half + 12, from + at * 0.07, loud));
    },
    /** O lampião: um toque para "estou aqui", dois para sim, e dois que descem para não. */
    sign(kind: "here" | "yes" | "no") {
      const from = desk.now?.audio.currentTime ?? 0;
      const rates = { here: [1.5], yes: [1.33, 2], no: [1.33, 1] }[kind];
      rates.forEach((rate, at) => play("tick", { at: from + at * 0.14, loud: 0.7, rate }));
    },
    /** A voz do outro, aos pedaços, quando ela passa pelo servidor: cada um toca colado no anterior. */
    speak(data: Float32Array) {
      const now = desk.now;
      if (!now) return;
      const { audio, out } = now;
      const buffer = audio.createBuffer(1, data.length, RATE);
      buffer.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(out);
      const at = talked > audio.currentTime + 0.01 && talked < audio.currentTime + 1.2 ? talked : audio.currentTime + 0.25;
      source.start(at);
      talked = at + buffer.duration;
    },
    stop: () => void (gone = true),
  };
}
export type Deck = ReturnType<typeof createDeck>;
