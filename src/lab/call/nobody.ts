import { CALM, type Mood } from "./dolls.ts";

const toward = (now: number, goal: number, pace: number, seconds: number) => now + (goal - now) * (1 - Math.exp(-seconds * pace));
/** As caras de quem espera por companhia. */
const WHIMS: readonly Partial<Mood>[] = [{ smile: 0.9, roll: 0.12 }, { gape: 0.9, brow: 1, smile: -0.1 }, { shut: [1, 0], smile: 0.8, roll: -0.14 }, { yaw: 0.3, look: { x: 1, y: 0.2 } }, { brow: 1, roll: 0.16, smile: 0.3 }];

/** Ninguém, do outro lado, enquanto não chega alguém: olha para quem está aqui, sorri de volta e ouve. */
export function createNobody(roll: () => number = Math.random) {
  let now: Mood = CALM;
  let clock = 0;
  let wink = 1.5;
  let whim: { mood: Partial<Mood>; until: number } | null = null;
  let bored = 0;
  /** O sorriso do outro chega um instante depois: ninguém sorri junto na mesma hora. */
  let echo = 0;
  return {
    step(seconds: number, they: { smile: number; loud: number; yaw: number }, still: boolean, /** De que lado a outra pessoa está: 1 à direita, 0 embaixo. */ beside: 0 | 1 = 1): Mood {
      clock += seconds;
      wink -= seconds;
      if (wink < -0.17) wink = 1.8 + roll() * 3.2;
      echo = toward(echo, they.smile > 0.35 ? 1 : 0, 3.2, seconds);
      bored = they.smile > 0.3 || they.loud > 0.15 ? 0 : bored + seconds;
      if (bored > 6 && !whim) {
        whim = { mood: WHIMS[Math.floor(roll() * WHIMS.length)], until: clock + 1.9 };
        bored = 0;
      }
      if (whim && (clock > whim.until || they.smile > 0.35)) whim = null;
      const sway = still ? 0 : 1;
      const goal: Mood = {
        ...CALM,
        // De frente para quem está ao lado.
        yaw: 0.2 * beside - they.yaw * 0.4 + Math.sin(clock * 0.7) * 0.05 * sway,
        pitch: they.loud > 0.12 ? Math.sin(clock * 6) * 0.09 * sway : Math.sin(clock * 0.9) * 0.03 * sway,
        roll: Math.sin(clock * 0.43) * 0.04 * sway + (they.loud > 0.12 ? 0.08 : 0),
        smile: 0.12 + echo * 0.85,
        look: { x: 0.75 * beside, y: beside ? 0 : 0.6 },
        ...whim?.mood,
      };
      const lids = wink < 0 ? Math.sin((-wink / 0.17) * Math.PI) : 0;
      now = {
        yaw: toward(now.yaw, goal.yaw, 5, seconds),
        pitch: toward(now.pitch, goal.pitch, 9, seconds),
        roll: toward(now.roll, goal.roll, 5, seconds),
        smile: toward(now.smile, goal.smile, 8, seconds),
        gape: toward(now.gape, goal.gape, 11, seconds),
        brow: toward(now.brow, goal.brow, 9, seconds),
        look: { x: toward(now.look.x, goal.look.x, 9, seconds), y: toward(now.look.y, goal.look.y, 9, seconds) },
        shut: [toward(now.shut[0], goal.shut[0], 22, seconds), toward(now.shut[1], goal.shut[1], 22, seconds)],
      };
      return lids ? { ...now, shut: [Math.max(lids, now.shut[0]), Math.max(lids, now.shut[1])] } : now;
    },
  };
}
