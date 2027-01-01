import { hertzOf } from "../pitch";
import { breeze, type createSpeaker } from "../audio/speaker";

/** O canto da andorinha: um assobio com um pouco de ar, e um eco de vale atrás. */
export function createSong(speaker: ReturnType<typeof createSpeaker>) {
  let set: ((note: number, loud: number) => void) | null = null;
  const build = () => {
    const ready = speaker.wake();
    const { audio, out } = ready;
    const tone = audio.createOscillator();
    const over = audio.createOscillator();
    const second = audio.createGain();
    second.gain.value = 0.07;
    const gain = audio.createGain();
    gain.gain.value = 0;
    tone.connect(gain);
    over.connect(second).connect(gain);
    const wobble = audio.createOscillator();
    wobble.frequency.value = 5.4;
    const depth = audio.createGain();
    depth.gain.value = 9;
    wobble.connect(depth);
    depth.connect(tone.detune);
    depth.connect(over.detune);
    gain.connect(out);
    const echo = audio.createDelay(1);
    echo.delayTime.value = 0.34;
    const back = audio.createGain();
    back.gain.value = 0.42;
    const far = audio.createBiquadFilter();
    far.type = "lowpass";
    far.frequency.value = 1900;
    const wet = audio.createGain();
    wet.gain.value = 0.3;
    gain.connect(echo).connect(far).connect(back).connect(echo);
    far.connect(wet).connect(out);
    for (const wave of [tone, over, wobble]) wave.start();
    const air = breeze(ready, "bandpass", 1600, 3);
    set = (note, loud) => {
      const now = audio.currentTime;
      const hertz = hertzOf(note);
      tone.frequency.setTargetAtTime(hertz, now, 0.022);
      over.frequency.setTargetAtTime(hertz * 2, now, 0.022);
      air.filter.frequency.setTargetAtTime(Math.min(9000, hertz * 1.5), now, 0.03);
      gain.gain.setTargetAtTime(loud * 0.2, now, loud ? 0.025 : 0.06);
      air.gain.gain.setTargetAtTime(loud * 0.045, now, 0.04);
    };
  };
  return {
    wake() {
      if (set) speaker.wake();
      else build();
    },
    /** A nota de agora, ou silêncio. */
    sing(note: number, loud: number) {
      if (speaker.now) set?.(note, loud);
    },
    hush() {
      if (speaker.now) set?.(72, 0);
    },
  };
}
