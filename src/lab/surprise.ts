import { EXPERIMENTS, sensesOf, type ExperimentId, type SenseId } from "./experiments.ts";
import type { Trail } from "./trail.ts";

export type Able = { senses: readonly SenseId[]; deep: boolean };

/** O que este aparelho tem, sem pedir permissão a ninguém. */
export async function lookAround(): Promise<Able> {
  const devices = await navigator.mediaDevices?.enumerateDevices().catch(() => []);
  const has = (kind: MediaDeviceKind) => devices?.some((device) => device.kind === kind);
  const senses: SenseId[] = ["none", "location"];
  if (has("videoinput")) senses.push("camera");
  if (has("audioinput")) senses.push("microphone");
  if ("DeviceOrientationEvent" in window && matchMedia("(pointer: coarse)").matches) senses.push("motion");
  return { senses, deep: Boolean(document.createElement("canvas").getContext("webgl2")) };
}

/**
 * Um experimento que a pessoa ainda não abriu e que o aparelho aproveita por inteiro.
 * Se não sobrou nenhum, um que funcione sem o sensor; se já viu todos, qualquer um.
 */
export function surpriseOf(trail: Trail, { senses, deep }: Able, luck = Math.random): ExperimentId {
  const opens = EXPERIMENTS.filter((one) => deep || !("deep" in one));
  const fresh = opens.filter(({ id }) => !trail[id]);
  const whole = fresh.filter((one) => senses.includes(sensesOf(one)[0]));
  const list = [whole, fresh, opens].find((some) => some.length)!;
  return list[Math.floor(luck() * list.length)].id;
}
