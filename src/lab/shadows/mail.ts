import type { Flame } from "./candle.ts";

/** O que a vela e a parede dizem uma à outra. Imagem nenhuma passa por aqui. */
export type Mail =
  /** Cada um conta o que é: o celular vira a vela, e a tela maior, a parede. */
  | { t: "role"; phone: boolean }
  /** Ligeiro, muitas vezes por segundo: onde a vela está. */
  | { t: "flame"; x: number; y: number; near: number }
  /** A parede conta o que nasceu, para o celular responder na mão. */
  | { t: "born" }
  /** A vela apagou ou acendeu, no fim de uma história. */
  | { t: "lit"; on: boolean };

export function readMail(value: unknown): Mail | null {
  const { t, phone, x, y, near, on } = (typeof value === "object" && value ? value : {}) as Record<string, unknown>;
  const within = (one: unknown, from: number): one is number => typeof one === "number" && one >= from && one <= 1;
  if (t === "role" && typeof phone === "boolean") return { t, phone };
  if (t === "flame" && within(x, -1) && within(y, -1) && within(near, 0)) return { t, x, y, near };
  if (t === "born") return { t };
  if (t === "lit" && typeof on === "boolean") return { t, on };
  return null;
}
/** Só o celular de um par é vela. Dois iguais: quem chegou por último. */
export const isCandle = (phone: boolean, theirs: boolean, first: boolean) => (phone === theirs ? !first : phone);

const hold = (value: number, from = -1) => Math.max(from, Math.min(1, value));
/** Do jeito de segurar o celular, em graus a partir do centro, ao lugar da vela. Virar leva para o lado; levantar, para o alto. */
export const flameOf = ({ yaw, pitch }: { yaw: number; pitch: number }, near: number): Flame => ({ x: hold(yaw / 34), y: hold(pitch / 28), near: hold(near, 0) });
