import { breeze, type createSpeaker } from "../audio/speaker";
import type { Scene } from "./story";

type Sound = { audio: AudioContext; out: AudioNode };
/** Um passo por piscada, em uma escala que nunca chega em casa. */
const STEPS = [50, 57, 56, 53, 58, 57, 62, 61, 65, 64, 62];

/** Uma tecla de piano ao longe, abafada. */
function key({ audio, out }: Sound, pitch: number, wait: number, volume: number, long = 4) {
  const at = audio.currentTime + wait;
  const tone = audio.createBiquadFilter();
  tone.frequency.setValueAtTime(1500, at);
  tone.frequency.exponentialRampToValueAtTime(260, at + long);
  tone.connect(out);
  for (const [ratio, loud] of [[1, 1], [2.003, 0.45], [3.01, 0.2], [4.03, 0.08]]) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume * loud, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + long / ratio ** 0.6);
    gain.connect(tone);
    const string = audio.createOscillator();
    string.frequency.value = 440 * 2 ** ((pitch - 69) / 12) * ratio;
    string.connect(gain);
    string.start(at);
    string.stop(at + long);
  }
}
/** Um toque seco na madeira: o relógio, ou alguém na porta. */
function knock({ audio, out }: Sound, pitch: number, wait: number, volume: number, long: number) {
  const at = audio.currentTime + wait;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
  gain.connect(out);
  const wood = audio.createOscillator();
  wood.type = "triangle";
  wood.frequency.setValueAtTime(pitch * 1.6, at);
  wood.frequency.exponentialRampToValueAtTime(pitch, at + 0.02);
  wood.connect(gain);
  wood.start(at);
  wood.stop(at + long);
}

export function createHush(speaker: ReturnType<typeof createSpeaker>) {
  let wind: ReturnType<typeof breeze> | undefined;
  let clock = 0;
  let tock = false;
  const place = (scene: Scene) => {
    const sound = speaker.now;
    if (!sound || !wind) return;
    const { currentTime } = sound.audio;
    const outside = scene.place === "field";
    wind.gain.gain.setTargetAtTime(outside ? 0.1 : 0.025, currentTime, 0.05);
    wind.filter.frequency.setTargetAtTime(outside ? 420 : 150, currentTime, 0.05);
    clearInterval(clock);
    if (outside) return;
    clock = window.setInterval(() => {
      if (speaker.now) knock(speaker.now, (tock = !tock) ? 900 : 760, 0, 0.035, 0.05);
    }, 1000);
  };
  return {
    wake(scene: Scene) {
      const sound = speaker.wake();
      if (wind) return;
      wind = breeze(sound, "bandpass", 420, 0.6);
      sound.audio.resume().then(() => place(scene), () => {});
    },
    blink(at: number, scene: Scene) {
      place(scene);
      const sound = speaker.now;
      if (!sound) return;
      key(sound, STEPS[at % STEPS.length], 0.05, 0.22);
      key(sound, STEPS[at % STEPS.length] - 12, 0.05, 0.12);
    },
    /** Três batidas na porta, e um acorde que enfim descansa. */
    end() {
      const sound = speaker.now;
      if (!sound) return;
      for (const wait of [1.6, 2.05, 2.5]) knock(sound, 105, wait, 0.5, 0.16);
      for (const pitch of [38, 50, 57, 62, 66]) key(sound, pitch, 4, 0.13, 7);
    },
    stop: () => clearInterval(clock),
  };
}
