import { hissOf, type createSpeaker } from "../audio/speaker";

/** Os sons do cofre: cliques secos, um baque quando o pino cai e a porta pesada. */
export function createSteel(speaker: ReturnType<typeof createSpeaker>) {
  const knock = (at: number, { pitch, loud, long, hiss = 0, colour = 3000 }: { pitch: number; loud: number; long: number; hiss?: number; colour?: number }) => {
    const now = speaker.now;
    if (!now) return;
    const { audio, out } = now;
    const start = audio.currentTime + at;
    const tone = audio.createOscillator();
    tone.type = "triangle";
    tone.frequency.setValueAtTime(pitch * 1.6, start);
    tone.frequency.exponentialRampToValueAtTime(pitch, start + 0.02);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(loud, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + long);
    tone.connect(gain).connect(out);
    tone.start(start);
    tone.stop(start + long);
    if (!hiss) return;
    const noise = audio.createBufferSource();
    noise.buffer = hissOf(audio);
    const band = audio.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = colour;
    band.Q.value = 1.4;
    const puff = audio.createGain();
    puff.gain.setValueAtTime(hiss, start);
    puff.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(long, 0.05));
    noise.connect(band).connect(puff).connect(out);
    noise.start(start, Math.random());
    noise.stop(start + 0.08);
  };
  return {
    wake: () => void speaker.wake(),
    /** Longe do número, um tique fino; perto, um toque grave e oco. */
    click(force: number) {
      knock(0, { pitch: 1500 - force * 1230, loud: 0.12 + force ** 2 * 0.4, long: 0.03 + force ** 2 * 0.13, hiss: 0.34 + force * 0.2, colour: 4200 - force * 2700 });
    },
    pin() {
      knock(0, { pitch: 96, loud: 0.8, long: 0.3, hiss: 0.6, colour: 900 });
      knock(0.07, { pitch: 1180, loud: 0.12, long: 0.7 });
      knock(0.07, { pitch: 1770, loud: 0.06, long: 0.5 });
    },
    open() {
      for (const at of [0.1, 0.24, 0.38]) knock(at, { pitch: 70, loud: 0.9, long: 0.34, hiss: 0.7, colour: 700 });
      const now = speaker.now;
      if (!now) return;
      const { audio, out } = now;
      const start = audio.currentTime + 0.7;
      // A dobradiça geme: um dente de serra lento por um filtro que passeia.
      const creak = audio.createOscillator();
      creak.type = "sawtooth";
      creak.frequency.setValueAtTime(34, start);
      creak.frequency.linearRampToValueAtTime(58, start + 0.8);
      creak.frequency.linearRampToValueAtTime(30, start + 1.7);
      const throat = audio.createBiquadFilter();
      throat.type = "bandpass";
      throat.Q.value = 9;
      throat.frequency.setValueAtTime(420, start);
      throat.frequency.linearRampToValueAtTime(900, start + 0.9);
      throat.frequency.linearRampToValueAtTime(380, start + 1.7);
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.8, start + 0.3);
      gain.gain.linearRampToValueAtTime(0, start + 1.7);
      creak.connect(throat).connect(gain).connect(out);
      creak.start(start);
      creak.stop(start + 1.8);
    },
  };
}
