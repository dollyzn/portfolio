import { breeze, hissOf, type Speaker } from "../audio/speaker";
import type { Trait } from "./words";

/** Como soa uma letra que bate: altura, quanto dura, quanto chiado e para onde a nota escorrega. */
type Knock = readonly [pitch: number, length: number, hiss: number, slide: number, shape?: OscillatorType];
const KNOCKS: Partial<Record<Trait | "typing", Knock>> = {
  typing: [210, 0.07, 0.5, 0.7],
  alive: [240, 0.12, 0.3, 0.6],
  feather: [900, 0.08, 0.06, 1],
  lead: [74, 0.8, 0.9, 0.42],
  ice: [1900, 0.16, 0.12, 1.02],
  spring: [190, 0.34, 0.03, 2.6],
  balloon: [320, 0.1, 0.05, 1.3],
  glass: [2600, 0.3, 0.5, 1],
  jelly: [150, 0.26, 0.03, 1.9],
  quake: [66, 0.5, 0.9, 0.6],
  water: [420, 0.22, 0.2, 0.45],
  space: [520, 0.6, 0, 1, "triangle"],
  party: [392, 0.2, 0.05, 1, "triangle"],
  big: [78, 0.4, 0.4, 0.7],
  tiny: [1500, 0.05, 0.05, 1.4],
  sleep: [130, 0.18, 0.1, 0.7],
};
/** O som de fundo de quem tem um: filtro, frequência, volume. */
const AIRS: Partial<Record<Trait, readonly [BiquadFilterType, number, number]>> = {
  fire: ["lowpass", 900, 0.16],
  wind: ["bandpass", 520, 0.42],
  rain: ["highpass", 2600, 0.04],
  water: ["lowpass", 380, 0.16],
  quake: ["lowpass", 95, 0.8],
  rocket: ["lowpass", 260, 0.35],
  sand: ["highpass", 3600, 0.05],
  fast: ["bandpass", 1200, 0.18],
  sleep: ["lowpass", 260, 0.22],
};

export function createSounds(speaker: Speaker) {
  let air: ReturnType<typeof breeze> | undefined;
  let last = 0;
  const knock = ([pitch, length, hiss, slide, shape = "sine"]: Knock, loud: number, tune = 1) => {
    const sound = speaker.now;
    // Dez letras que batem juntas são uma batida, e não dez.
    if (!sound || sound.audio.currentTime - last < 0.028 || loud < 0.02) return;
    const { audio, out } = sound;
    const at = (last = audio.currentTime);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(Math.min(0.95, loud), at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    gain.connect(out);
    const voice = audio.createOscillator();
    voice.type = shape;
    voice.frequency.setValueAtTime(pitch * tune, at);
    voice.frequency.exponentialRampToValueAtTime(pitch * tune * slide, at + length);
    voice.connect(gain);
    voice.start(at);
    voice.stop(at + length);
    if (!hiss) return;
    const noise = audio.createBufferSource();
    noise.buffer = hissOf(audio);
    const tone = audio.createBiquadFilter();
    tone.type = pitch > 1200 ? "highpass" : "lowpass";
    tone.frequency.value = pitch > 1200 ? pitch : pitch * 6;
    const level = audio.createGain();
    level.gain.setValueAtTime(loud * hiss, at);
    level.gain.exponentialRampToValueAtTime(0.0001, at + Math.min(0.35, length));
    noise.connect(tone).connect(level).connect(out);
    noise.start(at, Math.random());
    noise.stop(at + 0.4);
  };
  return {
    hit: (trait: Trait | "typing", loud: number, tune?: number) => knock(KNOCKS[trait] ?? KNOCKS.alive!, loud, tune),
    pop: () => knock([700, 0.12, 0.9, 0.2], 0.5),
    beat: () => knock([62, 0.22, 0.1, 0.6], 0.6),
    smash: () => knock([3100, 0.55, 1, 0.9], 0.5),
    /** Liga o som de fundo da palavra e apaga o da anterior. */
    air(trait: Trait | null) {
      const sound = speaker.now;
      if (!sound) return;
      const wanted = trait && AIRS[trait];
      if (!air && !wanted) return;
      air ??= breeze(sound, "lowpass", 400, 0.8);
      const { currentTime } = sound.audio;
      if (wanted) {
        air.filter.type = wanted[0];
        air.filter.frequency.value = wanted[1];
      }
      air.gain.gain.setTargetAtTime(wanted ? wanted[2] : 0, currentTime, wanted ? 0.5 : 0.15);
    },
    /** O fundo respira: rajada, ronco, onda. */
    sway(amount: number) {
      const sound = speaker.now;
      if (sound && air) air.gain.gain.setTargetAtTime(Math.max(0, amount), sound.audio.currentTime, 0.08);
    },
    airOf: (trait: Trait) => AIRS[trait]?.[2] ?? 0,
  };
}
