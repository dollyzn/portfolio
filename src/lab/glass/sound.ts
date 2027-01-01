import { createDesk } from "../audio/desk";
import { breeze } from "../audio/speaker";
import { hertzOf } from "../pitch";

/** Chuva do lado de fora, o dedo que range no vidro, e três taças quando o bilhete aparece. */
export function createPane() {
  const desk = createDesk({ volume: 2, limitAt: -12, room: 2.4, wet: 0.5 });
  let parts: ReturnType<typeof wire> | null = null;
  let next = 0;
  let squeaked = 0;
  function wire() {
    const { audio, out, room } = desk.wake();
    const rain = breeze({ audio, out }, "highpass", 2600, 0.3);
    const roof = breeze({ audio, out }, "lowpass", 420, 0.4);
    const breath = breeze({ audio, out }, "bandpass", 620, 0.6);
    // O dedo molhado: um chiado fino e um assobio que sobe com a pressa.
    const rub = breeze({ audio, out }, "bandpass", 2400, 7);
    const voice = audio.createOscillator();
    voice.type = "triangle";
    voice.frequency.value = 900;
    const loud = audio.createGain();
    loud.gain.value = 0;
    voice.connect(loud).connect(out);
    loud.connect(room);
    voice.start();
    rain.gain.gain.setTargetAtTime(0.02, audio.currentTime, 1.2);
    roof.gain.gain.setTargetAtTime(0.06, audio.currentTime, 1.2);
    return { audio, out, room, breath, rub, voice, loud };
  }
  const glass = (note: number, at: number, volume: number) => {
    if (!parts) return;
    const { audio, out, room } = parts;
    for (const [times, part] of [[1, 1], [2.76, 0.18], [5.4, 0.05]]) {
      const wave = audio.createOscillator();
      wave.frequency.value = hertzOf(note) * times;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(volume * part, at + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.6 / times ** 0.5);
      wave.connect(gain).connect(out);
      gain.connect(room);
      wave.start(at);
      wave.stop(at + 2.7);
      wave.onended = () => gain.disconnect();
    }
  };
  return {
    wake: () => void (parts ??= wire()),
    /** Chamar a cada quadro: a pressa do dedo, em telas por segundo, e a força do sopro. */
    feel(finger: number, wind: number) {
      if (!parts) return;
      const { audio, rub, voice, loud, breath, out } = parts;
      const now = audio.currentTime;
      const speed = Math.min(1, finger / 2.2);
      rub.gain.gain.setTargetAtTime(speed * 0.12, now, 0.03);
      rub.filter.frequency.setTargetAtTime(1700 + speed * 2200, now, 0.05);
      // O vidro só range de vez em quando, e mais quando o dedo freia ou dispara.
      squeaked = speed > 0.12 ? squeaked + 0.016 : 0;
      const grip = speed > 0.12 ? Math.max(0, Math.sin(squeaked * 7.3) * Math.sin(squeaked * 2.9 + 1)) : 0;
      loud.gain.setTargetAtTime(grip * 0.022 * (0.4 + speed), now, 0.025);
      voice.frequency.setTargetAtTime(760 + speed * 900 + Math.sin(squeaked * 21) * 60, now, 0.03);
      breath.gain.gain.setTargetAtTime(wind * 0.22, now, 0.08);
      // Uma gota maior no parapeito.
      if (now < next) return;
      next = now + 0.35 + Math.random() * 1.6;
      const drop = audio.createOscillator();
      const gain = audio.createGain();
      const at = now + 0.05;
      drop.frequency.setValueAtTime(900 + Math.random() * 900, at);
      drop.frequency.exponentialRampToValueAtTime(420, at + 0.05);
      gain.gain.setValueAtTime(0.012 + Math.random() * 0.014, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
      const seat = audio.createStereoPanner();
      seat.pan.value = Math.random() * 1.6 - 0.8;
      drop.connect(gain).connect(seat).connect(out);
      drop.start(at);
      drop.stop(at + 0.08);
      drop.onended = () => seat.disconnect();
    },
    reveal() {
      if (!parts) return;
      const now = parts.audio.currentTime + 0.05;
      [66, 73, 78].forEach((note, at) => glass(note, now + at * 0.22, 0.07));
    },
    /** O bilhete virou link. */
    sent: () => parts && [73, 78].forEach((note, at) => glass(note, parts!.audio.currentTime + 0.05 + at * 0.14, 0.06)),
    stop: desk.stop,
  };
}
