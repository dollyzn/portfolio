import { createClock } from "../audio/clock";
import { breeze, hissOf, type createSpeaker } from "../audio/speaker";
import type { Beast } from "./hands";

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);
/** Cada bicho tem uma frase curta, em ré dórico: juntas, elas são a música do desfile. Pares de tempo e nota. */
const PHRASE: Record<Beast, [number, number][]> = {
  rabbit: [[0, 74], [0.5, 77], [0.75, 79], [1.5, 81], [2, 79], [2.5, 77]],
  bird: [[0, 86], [0.25, 88], [0.5, 86], [1, 93], [1.25, 91], [2, 89], [2.25, 88], [2.5, 86]],
  ox: [[0, 50], [1, 50], [1.5, 53], [2, 48], [3, 50]],
  dog: [[0, 69], [0.25, 69], [0.5, 72], [1, 74], [1.5, 72], [1.75, 69], [2.5, 67]],
  giraffe: [[0, 62], [1, 69], [2, 72], [3, 76]],
  turtle: [[0, 57], [1.5, 60], [3, 55]],
};
const BEAT = 0.46;

export function createTune(speaker: ReturnType<typeof createSpeaker>) {
  let room: ReturnType<typeof breeze> | null = null;
  let spark = 1;
  let clock: ReturnType<typeof createClock> | null = null;
  /** Tecla de madeira com um corpo oco por baixo. */
  const pluck = (note: number, at: number, loud: number) => {
    const now = speaker.now;
    if (!now) return;
    const { audio, out } = now;
    for (const [ratio, part, long] of [[1, 1, 1.1], [3.93, 0.22, 0.16], [2.01, 0.12, 0.5]]) {
      const tone = audio.createOscillator();
      tone.frequency.value = hertz(note) * ratio;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(loud * part, at + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + long * (note < 60 ? 1.6 : 1));
      tone.connect(gain).connect(out);
      tone.start(at);
      tone.stop(at + long * 1.7);
    }
  };
  const tick = (loud: number, pitch: number, long: number) => {
    const now = speaker.now;
    if (!now) return;
    const { audio, out } = now;
    const source = audio.createBufferSource();
    source.buffer = hissOf(audio);
    const band = audio.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = pitch;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(loud, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + long);
    source.connect(band).connect(gain).connect(out);
    source.start(0, Math.random());
    source.stop(audio.currentTime + long);
  };
  const phrase = (beast: Beast, at: number, loud: number) => PHRASE[beast].forEach(([beat, note]) => pluck(note, at + beat * BEAT, loud * (note < 60 ? 1.5 : 1)));
  return {
    wake() {
      const ready = speaker.wake();
      room ??= breeze(ready, "lowpass", 220, 0.5);
      room.gain.gain.setTargetAtTime(0.02, ready.audio.currentTime, 0.8);
    },
    /** O estalar da vela, de vez em quando. */
    burn(seconds: number) {
      spark -= seconds;
      if (spark > 0) return;
      spark = 0.25 + Math.random() * 1.8;
      tick(0.05 + Math.random() * 0.06, 2400 + Math.random() * 2600, 0.012 + Math.random() * 0.02);
    },
    born(beast: Beast) {
      if (speaker.now) phrase(beast, speaker.now.audio.currentTime + 0.05, 0.2);
    },
    parade(seconds: number) {
      if (!speaker.now) return;
      const { audio } = speaker.now;
      const start = audio.currentTime + 0.1;
      const bars = Math.max(3, Math.floor(seconds / (4 * BEAT)));
      const order: Beast[] = ["dog", "rabbit", "ox", "turtle", "giraffe", "bird"];
      // Um compasso por vez: marcar o desfile inteiro de uma vez deixava centenas de vozes esperando na placa.
      const play = (bar: number) => {
        const at = start + bar * 4 * BEAT;
        if (bar === bars) return [50, 62, 69, 74, 81].forEach((note) => pluck(note, at, 0.16));
        // Entra um por compasso; no fim todos tocam juntos.
        order.slice(0, bar + 1).forEach((beast, which) => (which >= bar - 2 || beast === "ox" || beast === "turtle") && phrase(beast, at, 0.13));
        for (const beat of [1, 3]) pluck(38 + (bar % 2) * 5, at + beat * BEAT, 0.12);
      };
      let next = 0;
      clock?.stop();
      clock = createClock(audio, (until) => {
        while (next <= bars && start + next * 4 * BEAT < until) play(next++);
        if (next > bars) clock?.stop();
      });
    },
    stop: () => clock?.stop(),
    /** O sopro que apaga. */
    snuff() {
      tick(0.5, 700, 0.5);
      if (room && speaker.now) room.gain.gain.setTargetAtTime(0, speaker.now.audio.currentTime, 0.3);
    },
  };
}
