import type { Facing, Vector } from "../senses/facing.ts";

const DEG = 180 / Math.PI;
/** Para onde a lanterna aponta, em graus a partir do ponto em que a pessoa centrou. */
export type Aim = { yaw: number; pitch: number };
export type Centre = { /** A parte do celular que serve de lanterna. */ nose: "top" | "back"; yaw: number; pitch: number };

const WIDEST = 75;
const back = ([x, y, z]: Vector): Vector => [-x, -y, -z];
const noseOf = (facing: Facing, nose: Centre["nose"]) => (nose === "top" ? facing.up : back(facing.out));
const anglesOf = ([x, y, z]: Vector): Aim => ({ yaw: Math.atan2(x, y) * DEG, pitch: Math.asin(Math.max(-1, Math.min(1, z))) * DEG });
const turn = (from: number, to: number) => ((to - from + 540) % 360) - 180;
const hold = (angle: number) => Math.max(-WIDEST, Math.min(WIDEST, angle));

/**
 * Quem segura o celular deitado aponta com o topo dele, como uma lanterna de verdade; quem
 * segura em pé aponta com as costas. Na hora de centrar, vale a parte mais na horizontal.
 */
export function centreOn(facing: Facing): Centre {
  const nose = Math.abs(facing.up[2]) <= Math.abs(facing.out[2]) ? "top" : "back";
  return { nose, ...anglesOf(noseOf(facing, nose)) };
}

export function aimOf(facing: Facing, centre: Centre): Aim {
  const { yaw, pitch } = anglesOf(noseOf(facing, centre.nose));
  return { yaw: hold(turn(centre.yaw, yaw)), pitch: hold(pitch - centre.pitch) };
}

/** Quanto da parede cada grau percorre: um quarto de volta vai de uma ponta à outra do museu. */
const ACROSS = 32;
const ALONG = 24;
export const wallOf = ({ yaw, pitch }: Aim, middle: { x: number; y: number }) => ({ x: middle.x + yaw * ACROSS, y: middle.y - pitch * ALONG });
/** O dedo que arrasta no celular sem sensor: um palmo de tela é meia parede. */
export const nudge = ({ yaw, pitch }: Aim, dx: number, dy: number): Aim => ({ yaw: hold(yaw + dx * 0.14), pitch: hold(pitch - dy * 0.14) });
