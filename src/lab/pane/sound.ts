import type { Desk } from "../audio/desk";
import { breeze } from "../audio/speaker";

/** Cinco sons que combinam em qualquer par: dois dedos nunca brigam. */
const SCALE = [0, 2, 4, 7, 9];
const ROOT = 293.66;
/** A altura do dedo no vidro vira nota, de duas oitavas, do pé ao alto. */
export function pitchOf(y: number) {
  const step = Math.round((1 - Math.min(1, Math.max(0, y))) * (SCALE.length * 2));
  return ROOT * 2 ** ((Math.floor(step / SCALE.length) * 12 + SCALE[step % SCALE.length]) / 12);
}

type Voice = { tones: OscillatorNode[]; gain: GainNode; squeak: ReturnType<typeof breeze> };

/** O dedo molhado faz o vidro cantar, como a borda de uma taça. Cada pessoa é uma voz, e o encontro é um acorde que cresce. */
export function createGlassSong(desk: Desk) {
  let voices: [Voice, Voice] | null = null;
  let chord: { gain: GainNode; tones: OscillatorNode[] } | null = null;
  const open = () => {
    const place = desk.wake();
    const { audio, out, room } = place;
    if (voices) return;
    const tone = (hertz: number, volume: number, to: AudioNode) => {
      const source = audio.createOscillator();
      source.frequency.value = hertz;
      const gain = audio.createGain();
      gain.gain.value = volume;
      source.connect(gain).connect(to);
      source.start();
      return source;
    };
    const voice = (side: number): Voice => {
      const gain = audio.createGain();
      gain.gain.value = 0;
      const pan = audio.createStereoPanner();
      pan.pan.value = side;
      gain.connect(pan);
      pan.connect(out);
      pan.connect(room);
      return { gain, tones: [tone(440, 0.8, gain), tone(880, 0.16, gain), tone(441.3, 0.34, gain)], squeak: breeze({ audio, out: pan }, "bandpass", 2600, 5) };
    };
    voices = [voice(-0.2), voice(0.25)];
    const gain = audio.createGain();
    gain.gain.value = 0;
    gain.connect(out);
    gain.connect(room);
    chord = { gain, tones: [0, 7, 12, 16, 19].map((half, at) => tone(ROOT * 0.5 * 2 ** (half / 12), [0.5, 0.34, 0.3, 0.2, 0.14][at], gain)) };
  };
  return {
    wake: open,
    /** `speed` em alturas do vidro por segundo. */
    finger(who: 0 | 1, y: number, speed: number, down: boolean) {
      const now = desk.now;
      const voice = voices?.[who];
      if (!now || !voice) return;
      const at = now.audio.currentTime;
      const loud = down ? Math.min(1, speed * 1.4) : 0;
      const hertz = pitchOf(y);
      [1, 2, 1.003].forEach((times, index) => voice.tones[index].frequency.setTargetAtTime(hertz * times, at, 0.06));
      voice.gain.gain.setTargetAtTime(loud * 0.13, at, loud ? 0.12 : 0.3);
      voice.squeak.gain.gain.setTargetAtTime(loud * 0.012, at, 0.05);
    },
    warm(heat: number) {
      const now = desk.now;
      if (now && chord) chord.gain.gain.setTargetAtTime(heat ** 1.5 * 0.16, now.audio.currentTime, 0.12);
    },
    stop() {
      for (const source of [...(voices?.flatMap(({ tones }) => tones) ?? []), ...(chord?.tones ?? [])]) source.stop();
      voices = chord = null;
    },
  };
}
export type GlassSong = ReturnType<typeof createGlassSong>;
