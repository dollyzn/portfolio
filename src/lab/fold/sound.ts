import { createNoise, createFilter } from "../band/kit";
import { playClip } from "../audio/clips";
import { knock } from "../audio/club";
import type { createSpeaker } from "../audio/speaker";
import type { BeastId } from "./beasts";

const RATE = 32000;
/** Papel é estalo: centenas de fibras que cedem uma por uma, cada uma com seu tamanho. */
function crackle(seconds: number, shape: (part: number) => number, { dense = 900, low = 900, high = 7200, seed = 3 } = {}) {
  const [dice, body, top] = [createNoise(seed), createFilter(RATE, low, true, 0.7), createFilter(RATE, high)];
  const out = new Float32Array(Math.round(RATE * seconds));
  let [snap, fall] = [0, 0];
  for (let at = 0; at < out.length; at++) {
    const loud = shape(at / out.length);
    if (Math.abs(dice()) < (dense * loud) / RATE) {
      snap = (dice() ** 3) * 2.2;
      fall = 0.9 + Math.abs(dice()) * 0.08;
    }
    snap *= fall;
    out[at] = top(body(snap + dice() * 0.05)) * loud;
  }
  const peak = out.reduce((most, value) => Math.max(most, Math.abs(value)), 0.001);
  // Um estalo isolado manda no pico e deixa o resto inaudível: a curva traz as fibras para perto dele.
  return out.map((value) => Math.tanh((value / peak) * 5) * 0.7);
}
/** Cada bicho tem uma frase curta de madeira: passo em semitons, tempo em segundos. */
const TUNES: Record<BeastId, readonly (readonly [note: number, at: number])[]> = {
  dog: [[0, 0], [0, 0.13], [7, 0.32], [12, 0.45]],
  cat: [[12, 0], [7, 0.22], [10, 0.5]],
  fox: [[7, 0], [14, 0.1], [12, 0.2], [19, 0.36]],
  fish: [[12, 0], [14, 0.12], [16, 0.24], [19, 0.36], [24, 0.48]],
  whale: [[-12, 0], [-5, 0.4], [-8, 0.9]],
  swan: [[4, 0], [7, 0.24], [11, 0.48], [14, 0.8]],
};

/** O som do papel e das criaturas. Tudo nasce no primeiro toque. */
export function createRustle(speaker: ReturnType<typeof createSpeaker>) {
  let kit: { audio: AudioContext; out: AudioNode; crease: AudioBuffer[]; wood: AudioBuffer; loop: GainNode; source: AudioBufferSourceNode } | null = null;
  const wake = () => {
    const { audio, out } = speaker.wake();
    if (kit) return kit;
    const load = (data: Float32Array) => {
      const buffer = new AudioBuffer({ length: data.length, sampleRate: RATE });
      buffer.getChannelData(0).set(data);
      return buffer;
    };
    // O vinco: a unha corre pela dobra e aperta no fim.
    const crease = [0, 1, 2].map((which) => load(crackle(0.42 + which * 0.05, (part) => 0.25 + 0.55 * part + 0.6 * Math.exp(-(((part - 0.86) / 0.07) ** 2)) - Math.max(0, part - 0.93) * 11, { seed: 5 + which * 8, dense: 2600 })));
    const source = audio.createBufferSource();
    source.buffer = load(crackle(2.6, (part) => 0.5 + 0.5 * Math.sin(part * Math.PI * 10) ** 2, { dense: 520, low: 1300, seed: 31 }));
    source.loop = true;
    const loop = audio.createGain();
    loop.gain.value = 0;
    source.connect(loop).connect(out);
    source.start();
    kit = { audio, out, crease, wood: load(knock([[523.25, 1, 0.32], [523.25 * 3.98, 0.3, 0.07], [523.25 * 9.1, 0.12, 0.02]], { noise: 0.2, long: 0.9 })(RATE) as Float32Array), loop, source };
    return kit;
  };
  return {
    wake: () => void wake(),
    /** A mão mexendo o papel: velocidade em folhas por segundo. */
    drag(speed: number) {
      kit?.loop.gain.setTargetAtTime(Math.min(0.5, speed * 0.16), kit.audio.currentTime, speed ? 0.03 : 0.07);
    },
    crease() {
      const { audio, out, crease } = wake();
      playClip(audio, crease[Math.floor(Math.random() * crease.length)], out, audio.currentTime + 0.005, 0.85, 0.92 + Math.random() * 0.18);
    },
    sing(id: BeastId) {
      const { audio, out, wood } = wake();
      for (const [note, at] of TUNES[id]) playClip(audio, wood, out, audio.currentTime + 0.03 + at, 0.5, 2 ** (note / 12));
    },
    stop: () => kit?.source.stop(),
  };
}
