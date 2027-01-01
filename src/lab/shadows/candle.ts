import { TUNING } from "./tuning.ts";
import type { LayerId, Throw } from "./wall.ts";

/** Onde está a vela: de -1 a 1 para os lados e na altura, e de 0 a 1 de perto. */
export type Flame = { x: number; y: number; near: number };
export const HOME: Flame = { x: 0, y: 0, near: 0.35 };

/** O quanto cada papel está longe da parede, de 0 a 1: os de trás quase não se mexem com a luz. */
export const DEPTH: Record<LayerId, number> = { far: 0.06, mid: 0.17, cast: 0.24, left: 0.5, right: 0.5, front: 0.95 };

/** A chama: um pavio que balança com molas, puxado por um ar que nunca se repete. */
export function createFlame() {
  let [sway, push, tall, rise, time] = [0, 0, 1, 0, 0];
  return {
    /** `draft` é o ar de quem mexe a vela: ela deita para o outro lado. */
    tick(seconds: number, draft = 0, still = false) {
      time += seconds;
      const air = still ? 0 : Math.sin(time * 1.13) * 0.5 + Math.sin(time * 2.71 + 1) * 0.3 + Math.sin(time * 5.3 + 2) * 0.12;
      const goal = (air * 0.5 - draft) * TUNING.flame.sway;
      push += ((goal - sway) * 46 - push * 7) * seconds;
      sway += push * seconds;
      const lift = still ? 1 : 1 + Math.sin(time * 1.9) * 0.035 + Math.sin(time * 3.7 + 2) * 0.025 - Math.abs(sway) * 0.12;
      rise += ((lift - tall) * 60 - rise * 9) * seconds;
      tall += rise * seconds;
    },
    get sway() {
      return Math.max(-1.4, Math.min(1.4, sway));
    },
    get tall() {
      return tall;
    },
    /** A força da luz: respira devagar e nunca pisca. */
    get power() {
      return 1 + Math.max(-1, Math.min(1, (tall - 1) * 9 - Math.abs(sway) * 0.25)) * TUNING.flame.breath;
    },
  };
}

/**
 * Como a sombra de cada papel cai na parede. Luz de lado entorta e alonga, luz baixa estica, e
 * tudo isso cresce com a distância entre o papel e a parede. Os pés ficam onde estão.
 */
export function throwOf(flame: Flame, depth: number, { height, blur, strength }: { height: number; blur?: number; strength: number }): Throw {
  const side = Math.max(-1.3, Math.min(1.3, flame.x));
  const { crisp, soft } = TUNING.depth;
  const wide = depth * (0.55 + flame.near * 0.9);
  return {
    shear: -side * wide * 1.55,
    tall: Math.max(0.6, 1 + Math.abs(side) * wide * 0.5 - flame.y * wide * 0.95),
    shift: -side * depth * depth * height * 0.07,
    blur: (blur ?? crisp + (soft - crisp) * depth ** 1.6) * height * (0.75 + flame.near * 0.7),
    strength,
  };
}
/** Um ponto do papel, na parede. */
export const landed = ({ shear, tall, shift }: Throw, x: number, y: number, ground: number) => {
  const h = ground - y;
  return { x: x + shear * h + shift, y: ground - h * tall };
};
/** E o caminho de volta: que ponto do papel faz sombra aqui. */
export const lifted = ({ shear, tall, shift }: Throw, x: number, y: number, ground: number) => {
  const h = (ground - y) / tall;
  return { x: x - shear * h - shift, y: ground - h };
};
