import { knock } from "../audio/club";
import { createBank } from "../audio/bank";
import { playClip } from "../audio/clips";
import type { Desk } from "../audio/desk";
import { RATE } from "./voice";
import { clarityOf } from "./wire";

/** O toque na lata: metal fino e oco, de vida curta. */
const tin = (hertz: number) => knock([[hertz, 0.9, 0.05], [hertz * 1.62, 1, 0.075], [hertz * 2.71, 0.7, 0.05], [hertz * 4.13, 0.42, 0.03], [hertz * 6.2, 0.2, 0.016]], { noise: 0.16, long: 0.34 });

/** A corda beliscada, com o corpo de lata nas pontas. */
const twang = (hertz: number) => (rate: number) => {
  const size = Math.round(rate / hertz);
  const line = Float32Array.from({ length: size }, (_, at) => Math.sin((at / size) * Math.PI * 3) * (1 - at / size) + (Math.random() - 0.5) * 0.5);
  const out = new Float32Array(Math.round(rate * 1.3));
  for (let at = 0; at < out.length; at++) {
    const [spot, next] = [at % size, (at + 1) % size];
    out[at] = line[spot] * 0.5 * Math.min(1, (out.length - at) / (rate * 0.2));
    line[spot] = (line[spot] * 0.52 + line[next] * 0.48) * 0.994;
  }
  return out;
};

/** O grito do papagaio: a garganta sobe, racha e desce. */
const squawk = (from: number, to: number, long: number) => (rate: number) => {
  let turn = 0;
  let low = 0;
  return Float32Array.from({ length: Math.round(rate * long) }, (_, at) => {
    const part = at / (rate * long);
    turn += ((from + (to - from) * Math.sin(part * Math.PI)) * (1 + 0.03 * Math.sin(at * 0.011))) / rate;
    const saw = 2 * (turn % 1) - 1;
    const rough = Math.tanh((saw + Math.sin(turn * 4 * Math.PI) * 0.8) * 2) * (0.62 + 0.38 * Math.sin(turn * Math.PI)) + (Math.random() - 0.5) * 0.25;
    low += (rough - low) * 0.42;
    return (rough - low) * 0.55 * Math.sin(Math.min(1, part * 9) * (Math.PI / 2)) * (1 - part) ** 0.7;
  });
};

const RECIPES = { near: tin(620), far: tin(905), low: twang(98), mid: twang(147), high: twang(233), hello: squawk(620, 1150, 0.26), wink: squawk(880, 1420, 0.13) };
export type Sound = keyof typeof RECIPES;

/** O som da rua: as latas, o fio e a voz que chega por ele. */
export function createStreet(desk: Desk) {
  let bank: Record<Sound, AudioBuffer> | null = null;
  let live = true;
  let taut = 0.5;
  let tube: { in: AudioNode; filter: BiquadFilterNode; gain: GainNode } | null = null;
  void createBank(RECIPES, { live: () => live }).then((made) => void (live && (bank = made)));

  /** A voz chega com som de lata, e o fio decide quanto dela passa. */
  const open = () => {
    const { audio, out } = desk.wake();
    if (tube) return { audio, out, tube };
    const thin = audio.createBiquadFilter();
    Object.assign(thin, { type: "highpass" });
    thin.frequency.value = 210;
    const peaks = [[880, 5, 1.6], [2350, 5, 1.8]].map(([hertz, gain, q]) => {
      const peak = audio.createBiquadFilter();
      Object.assign(peak, { type: "peaking" });
      peak.frequency.value = hertz;
      peak.gain.value = gain;
      peak.Q.value = q;
      return peak;
    });
    const filter = audio.createBiquadFilter();
    Object.assign(filter, { type: "lowpass" });
    filter.Q.value = 0.9;
    const gain = audio.createGain();
    // O cilindro devolve um pouco do que entra, três milésimos depois.
    const [echo, back] = [audio.createDelay(0.05), audio.createGain()];
    echo.delayTime.value = 0.0031;
    back.gain.value = 0.34;
    thin.connect(peaks[0]).connect(peaks[1]).connect(filter).connect(gain).connect(out);
    peaks[1].connect(echo).connect(back).connect(filter);
    tube = { in: thin, filter, gain };
    tune(0);
    return { audio, out, tube };
  };
  const tune = (glide: number) => {
    if (!tube) return;
    const { cutoff, volume } = clarityOf(taut);
    const { currentTime } = tube.filter.context;
    for (const [param, value] of [[tube.filter.frequency, cutoff], [tube.gain.gain, volume]] as const) {
      if (glide) param.setTargetAtTime(value, currentTime, glide);
      else param.value = value;
    }
  };

  return {
    wake: () => void open(),
    pull(next: number) {
      if (Math.abs(next - taut) < 0.002) return;
      taut = next;
      tune(0.05);
    },
    /** Um som pronto daqui a alguns segundos, na minha mão ou pelo fio. */
    play(name: Sound, later = 0, volume = 1, wired = false, rate = 1) {
      const place = desk.now;
      if (!place || !bank) return;
      const to = wired ? open().tube.in : place.out;
      playClip(place.audio, bank[name], to, place.audio.currentTime + later, volume, rate);
    },
    /** O fio canta mais agudo quanto mais esticado. */
    pluck(later = 0, volume = 1, wired = false) {
      const name = taut > 0.72 ? "high" : taut > 0.38 ? "mid" : "low";
      this.play(name, later, volume, wired, 0.9 + taut * 0.25);
    },
    /** A voz que vem pelo fio. */
    speak(data: Float32Array, later: number) {
      const { audio, tube } = open();
      const buffer = audio.createBuffer(1, data.length, RATE);
      buffer.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
      return playClip(audio, buffer, tube.in, audio.currentTime + Math.max(0, later), 1);
    },
    stop() {
      live = false;
      tube = bank = null;
    },
  };
}
export type Street = ReturnType<typeof createStreet>;
