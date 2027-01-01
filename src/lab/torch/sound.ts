import { hall } from "../audio/hall";
import { breeze, createSpeaker } from "../audio/speaker";

/** O museu à noite: o ar da sala, o clique da lanterna, patinhas no escuro e um toque de vidro para cada achado. */
export function createNight() {
  const speaker = createSpeaker(0.75, -12);
  let room: ReturnType<typeof hall> | null = null;
  let air: ReturnType<typeof breeze> | null = null;
  const wake = () => {
    const out = speaker.wake();
    room ??= hall(out, 2.4, 0.5);
    if (!air) {
      air = breeze(out, "lowpass", 210, 0.4);
      air.gain.gain.setTargetAtTime(0.05, out.audio.currentTime, 1.2);
    }
  };
  /** Uma batidinha curta, como unha em madeira. */
  const tap = (at: number, pan: number, loud: number, pitch: number) => {
    const sound = speaker.now;
    if (!sound || !room) return;
    const { audio, out } = sound;
    const voice = audio.createOscillator();
    const gain = audio.createGain();
    const side = audio.createStereoPanner();
    voice.type = "triangle";
    voice.frequency.setValueAtTime(pitch, at);
    voice.frequency.exponentialRampToValueAtTime(pitch * 0.45, at + 0.05);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
    side.pan.value = pan;
    voice.connect(gain).connect(side);
    side.connect(out);
    side.connect(room.room);
    voice.start(at);
    voice.stop(at + 0.08);
  };
  return {
    wake,
    click(on: boolean) {
      wake();
      const now = speaker.now?.audio.currentTime;
      if (now === undefined) return;
      tap(now + 0.01, 0, 0.22, on ? 2300 : 1700);
      tap(now + 0.045, 0, 0.12, on ? 1500 : 1100);
    },
    steps(pan: number, near: number, landing: boolean) {
      const now = speaker.now?.audio.currentTime;
      if (now === undefined) return;
      const count = landing ? 2 : 4;
      for (let step = 0; step < count; step++) tap(now + 0.02 + step * (landing ? 0.06 : 0.095) + Math.random() * 0.02, pan, (landing ? 0.2 : 0.13) * near, 900 + Math.random() * 500);
    },
    wings(pan: number, near: number) {
      const sound = speaker.now;
      if (!sound || !room) return;
      for (let beat = 0; beat < 5; beat++) {
        const flap = breeze(sound, "bandpass", 700 - beat * 60, 0.8);
        const at = sound.audio.currentTime + beat * 0.085;
        flap.gain.disconnect();
        const side = sound.audio.createStereoPanner();
        side.pan.value = pan;
        flap.gain.connect(side);
        side.connect(sound.out);
        side.connect(room.room);
        flap.gain.gain.setValueAtTime(0, at);
        flap.gain.gain.linearRampToValueAtTime(0.2 * near, at + 0.018);
        flap.gain.gain.linearRampToValueAtTime(0, at + 0.07);
        setTimeout(() => side.disconnect(), 1200);
      }
    },
    bite(pan: number, near: number) {
      const now = speaker.now?.audio.currentTime;
      if (now !== undefined) tap(now + 0.02, pan, 0.16 * near, 420);
    },
    /** Taça esfregada com o dedo: cada achado sobe um degrau. */
    found(count: number) {
      const sound = speaker.now;
      if (!sound || !room) return;
      const { audio, out } = sound;
      const at = audio.currentTime + 0.02;
      const scale = [0, 3, 7, 10, 14, 19];
      for (const [step, add] of [[0, 0], [1, 0.16]]) {
        const pitch = 349.23 * 2 ** (scale[Math.min(5, count - 1 + step)] / 12);
        for (const [times, loud] of [[1, 0.13], [2.005, 0.05], [4.01, 0.014]]) {
          const voice = audio.createOscillator();
          const gain = audio.createGain();
          voice.frequency.value = pitch * times;
          gain.gain.setValueAtTime(0.0001, at + add);
          gain.gain.exponentialRampToValueAtTime(loud, at + add + 0.09);
          gain.gain.exponentialRampToValueAtTime(0.0001, at + add + 2.4);
          voice.connect(gain);
          gain.connect(out);
          gain.connect(room.room);
          voice.start(at + add);
          voice.stop(at + add + 2.5);
        }
      }
    },
    stop: () => speaker.stop(),
  };
}
export type Night = ReturnType<typeof createNight>;
