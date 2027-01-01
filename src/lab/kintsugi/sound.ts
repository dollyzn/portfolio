import { createBank, type Recipe } from "../audio/bank";
import { playClip } from "../audio/clips";
import { knock } from "../audio/club";
import { createDesk } from "../audio/desk";
import { createFilter, createNoise } from "../band/kit";
import { hertzOf } from "../pitch";

/** Cerâmica soa por poucos modos altos, que não combinam entre si e somem rápido. */
const shard = (hertz: number, long: number, loud = 1) =>
  knock([[hertz, loud, long], [hertz * 1.53, 0.62, long * 0.7], [hertz * 2.27, 0.5, long * 0.52], [hertz * 3.41, 0.3, long * 0.34], [hertz * 4.9, 0.18, long * 0.2]], { noise: 0.22, long: long * 5 });
/** Uma corda de bambu e seda, beliscada: a energia dá voltas em uma linha e perde brilho. */
const koto =
  (note: number): Recipe =>
  (rate) => {
    const loop = Math.round(rate / hertzOf(note));
    const [noise, line] = [createNoise(note), new Float32Array(loop)];
    const soft = createFilter(rate, 3200);
    for (let at = 0; at < loop; at++) line[at] = soft(noise());
    const out = new Float32Array(Math.round(rate * 2.6));
    for (let at = 0; at < out.length; at++) {
      const spot = at % loop;
      out[at] = line[spot] * 0.9 * Math.min(1, (out.length - at) / (rate * 0.2));
      line[spot] = (line[spot] * 0.52 + line[(spot + 1) % loop] * 0.48) * 0.9975;
    }
    return out;
  };
/** A tigela que canta: dois sinos quase iguais, que pulsam devagar. */
const bowl: Recipe = (rate) => {
  const out = new Float32Array(rate * 6);
  const modes = [[196, 1, 3.4], [197.1, 0.8, 3.4], [541, 0.42, 1.9], [542.6, 0.3, 1.9], [1043, 0.16, 1]];
  for (let at = 0; at < out.length; at++) {
    const time = at / rate;
    out[at] = modes.reduce((sum, [hertz, loud, fall]) => sum + Math.sin(time * hertz * Math.PI * 2) * loud * Math.exp(-time / fall), 0) * 0.3 * Math.min(1, time / 0.02) * Math.min(1, (6 - time) / 0.5);
  }
  return out;
};
/** A parede inteira estourando: um golpe surdo, e por cima dele o chiado do barro. */
const crash: Recipe = (rate) => {
  const [noise, low, high] = [createNoise(77), createFilter(rate, 900, true), createFilter(rate, 7800)];
  return Float32Array.from({ length: Math.round(rate * 0.5) }, (_, at) => {
    const time = at / rate;
    return (high(low(noise())) * 0.7 * Math.exp(-time * 17) + Math.sin(time * Math.PI * 2 * (88 + 60 * Math.exp(-time * 40))) * 0.55 * Math.exp(-time * 15)) * Math.min(1, time / 0.0006);
  });
};
/** Uma escala japonesa de cinco notas: cada emenda sobe por ela. */
const SCALE = [57, 58, 62, 64, 65, 69, 70, 74, 76, 77, 81, 82, 86, 88];
const KIT = { low: shard(1180, 0.05), middle: shard(1890, 0.042), high: shard(2960, 0.03), tap: shard(760, 0.06, 0.8), crash, bowl, string: koto(62), deep: koto(50) };

export function createBench() {
  const desk = createDesk({ volume: 1.5, limitAt: -12, room: 2.8, wet: 0.5 });
  let gone = false;
  let kit: Record<keyof typeof KIT, AudioBuffer> | null = null;
  const ready = createBank(KIT, { live: () => !gone }).then((bank) => void (kit = bank));
  const play = (name: keyof typeof KIT, loud: number, { wait = 0, rate = 1, side = 0, wet = 0.5 } = {}) => {
    const now = desk.now;
    if (!now || !kit) return;
    const { audio, out, room } = now;
    const seat = audio.createStereoPanner();
    seat.pan.value = Math.max(-0.8, Math.min(0.8, side));
    seat.connect(out);
    const send = audio.createGain();
    send.gain.value = wet;
    seat.connect(send).connect(room);
    playClip(audio, kit[name], seat, audio.currentTime + 0.005 + wait, loud, rate).source.addEventListener("ended", () => seat.disconnect());
  };
  const PIECES = ["low", "middle", "high"] as const;
  return {
    ready,
    wake: () => void desk.wake(),
    /** O dedo encosta no vaso, ou o pé dele balança na mesa. */
    tap: (loud = 0.3) => play("tap", loud, { rate: 0.9 + Math.random() * 0.16 }),
    crash() {
      play("crash", 0.85, { wet: 0.3 });
      for (let at = 0; at < 9; at++) play(PIECES[at % 3], 0.3 - at * 0.02, { wait: 0.004 + Math.random() * 0.09, rate: 0.72 + Math.random() * 0.5, side: Math.random() - 0.5, wet: 0.35 });
    },
    /** Um caco toca a mesa: os grandes soam mais graves. */
    land: (big: number, loud: number, side: number) => play(big > 1.15 ? "low" : big > 0.8 ? "middle" : "high", loud, { rate: 0.86 + Math.random() * 0.26 - (big - 1) * 0.12, side, wet: 0.3 }),
    lift: (side: number) => play("high", 0.09, { rate: 0.8 + Math.random() * 0.2, side }),
    /** Barro com barro, e a corda da emenda. */
    join(step: number, side: number) {
      play("middle", 0.16, { rate: 0.78, side, wet: 0.2 });
      const note = SCALE[Math.min(SCALE.length - 1, step)];
      play("string", 0.5, { wait: 0.09, rate: 2 ** ((note - 62) / 12), side: side * 0.5, wet: 0.7 });
      if (step % 3 === 0) play("deep", 0.42, { wait: 0.09, rate: 2 ** (([50, 45, 46, 41][(step / 3) % 4] - 50) / 12), wet: 0.6 });
    },
    whole() {
      play("bowl", 0.75, { wait: 0.35, wet: 0.6 });
      [0, 3, 5, 7, 10].forEach((step, at) => play("string", 0.34, { wait: 0.5 + at * 0.17, rate: 2 ** ((SCALE[step] - 62) / 12), side: at * 0.2 - 0.4, wet: 0.8 }));
    },
    stop() {
      gone = true;
      desk.stop();
    },
  };
}
export type Bench = ReturnType<typeof createBench>;
