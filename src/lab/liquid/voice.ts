import { breeze, type createSpeaker } from "../audio/speaker";
import type { LiquidId } from "./fluid";

type Sound = { audio: AudioContext; out: AudioNode };

/** Uma bolha: um assobio curtinho que sobe (água) ou desce (mel). */
function bubble({ audio, out }: Sound, from: number, to: number, long: number, volume: number, type: OscillatorType = "sine") {
  const now = audio.currentTime;
  const voice = audio.createOscillator();
  const gain = audio.createGain();
  voice.type = type;
  voice.frequency.setValueAtTime(from, now);
  voice.frequency.exponentialRampToValueAtTime(to, now + long * 0.8);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + long * 0.16);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + long);
  voice.connect(gain).connect(out);
  voice.start(now);
  voice.stop(now + long + 0.02);
}
/** Gota de metal: parciais fora de tom, como as de um sino pequeno. */
function ping({ audio, out }: Sound, volume: number) {
  const now = audio.currentTime;
  const pitch = 900 + Math.random() * 900;
  for (const [ratio, loud] of [[1, 1], [2.76, 0.5], [5.4, 0.22]]) {
    const voice = audio.createOscillator();
    const gain = audio.createGain();
    voice.frequency.value = pitch * ratio;
    gain.gain.setValueAtTime(volume * loud, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5 / ratio ** 0.5);
    voice.connect(gain).connect(out);
    voice.start(now);
    voice.stop(now + 0.55);
  }
}

/** O som segue o movimento: parado, silêncio. Cada líquido tem o seu. */
export function createVoice(speaker: ReturnType<typeof createSpeaker>) {
  let wash: ReturnType<typeof breeze> | undefined;
  let next = 0;
  let rested = 0;
  return {
    wake() {
      const sound = speaker.wake();
      wash ??= breeze(sound, "bandpass", 400, 0.7);
    },
    flow(kind: LiquidId, energy: number, hit: number) {
      const sound = speaker.now;
      if (!sound || !wash) return;
      const now = sound.audio.currentTime;
      const force = Math.min(1, energy / (kind === "honey" ? 0.5 : 2));
      const [loud, low, high] = { water: [0.42, 260, 1500], honey: [0.05, 90, 160], metal: [0.2, 140, 620] }[kind];
      wash.gain.gain.setTargetAtTime(force ** 1.7 * loud, now, 0.07);
      wash.filter.frequency.setTargetAtTime(low + force * high, now, 0.07);
      if (hit > 0.35 && now > rested) {
        rested = now + 0.16;
        const hard = Math.min(1, hit / 2.5);
        if (kind === "water") bubble(sound, 170 + Math.random() * 60, 70, 0.22, 0.2 * hard);
        else if (kind === "metal") {
          bubble(sound, 110, 48, 0.3, 0.3 * hard);
          ping(sound, 0.035 * hard);
        }
      }
      if (now < next || force < (kind === "honey" ? 0.1 : 0.14)) return;
      const roll = Math.random();
      if (kind === "water") {
        next = now + 0.03 + roll * (0.3 / (0.2 + force * 2));
        const pitch = 260 + Math.random() * 800;
        bubble(sound, pitch, pitch * 2.1, 0.09, 0.006 + 0.045 * force);
      } else if (kind === "honey") {
        next = now + 0.28 + roll * 0.7;
        bubble(sound, 150 + Math.random() * 70, 62, 0.34, 0.08 + 0.12 * force);
      } else {
        next = now + 0.08 + roll * (0.4 / (0.2 + force * 2));
        ping(sound, 0.006 + 0.02 * force);
      }
    },
  };
}
