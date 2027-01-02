import { createBank } from "../audio/bank";
import { playClip } from "../audio/clips";
import { knock } from "../audio/club";
import type { Desk } from "../audio/desk";
import { RATE } from "../cans/voice";

const bar = (hertz: number) => knock([[hertz, 1, 0.34], [hertz * 3.93, 0.22, 0.09], [hertz * 9.2, 0.06, 0.03]], { noise: 0.02, long: 1.1 });
const RECIPES = { one: bar(523.25), two: bar(659.26), three: bar(783.99), four: bar(1046.5), tap: bar(392) };

/** O som da chamada: poucas notas, para a voz ficar na frente. */
export function createChimes(desk: Desk) {
  let bank: Record<keyof typeof RECIPES, AudioBuffer> | null = null;
  let live = true;
  void createBank(RECIPES, { live: () => live }).then((made) => void (live && (bank = made)));
  const play = (name: keyof typeof RECIPES, later: number, volume: number) => {
    const place = desk.now;
    if (place && bank) playClip(place.audio, bank[name], place.out, place.audio.currentTime + later, volume);
  };
  return {
    /** Os dois sorriram juntos: quatro notas que sobem com o laço. */
    tie: () => (["one", "two", "three", "four"] as const).forEach((name, at) => play(name, at * 0.13, 0.4 - at * 0.05)),
    tick: () => play("tap", 0, 0.3),
    ready: () => play("three", 0, 0.34),
    /** Um recado de voz que veio pelo servidor. */
    speak(data: Float32Array) {
      const { audio, out } = desk.wake();
      const buffer = audio.createBuffer(1, data.length, RATE);
      buffer.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
      return playClip(audio, buffer, out, audio.currentTime + 0.02, 1);
    },
    stop() {
      live = false;
      bank = null;
    },
  };
}
export type Chimes = ReturnType<typeof createChimes>;
