/** O que uma lata conta à outra. As horas vão no relógio comum, em ms. */
import { PIECES, unpack } from "./voice.ts";

export type Mail =
  /** Quanto puxo o fio, de 0 a 1. */
  | { t: "pull"; much: number }
  /** Um quarto de segundo de voz, mandado enquanto a pessoa ainda fala. */
  | { t: "bit"; id: number; data: Float32Array | string }
  /** A fala acabou e entrou no fio. */
  | { t: "say"; id: number; at: number; gain: number }
  /** Foi só um toque: o que já tinha ido não vale. */
  | { t: "drop"; id: number }
  | { t: "knock"; at: number; force: number }
  | { t: "pluck"; at: number; where: number };

const finite = (value: unknown, low = -Infinity, high = Infinity): value is number => typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;

export function readMail(value: unknown): Mail | null {
  const { t, id, at, data, much, gain, force, where } = (typeof value === "object" && value ? value : {}) as Record<string, unknown>;
  if (t === "pull") return finite(much, 0, 1) ? { t, much } : null;
  if (t === "knock") return finite(at) && finite(force, 0, 1) ? { t, at, force } : null;
  if (t === "pluck") return finite(at) && finite(where, 0, 1) ? { t, at, where } : null;
  if (!finite(id, 0)) return null;
  if (t === "drop") return { t, id };
  if (t === "say") return finite(at) && finite(gain, 0, 20) ? { t, id, at, gain } : null;
  if (t !== "bit" || typeof data !== "string") return null;
  const voice = unpack(data);
  return voice && { t, id, data: voice };
}

/** Junta as falas que chegam em pedaços. Só guarda a que está chegando, e só até ela tocar. */
export function createInbox() {
  let now: { id: number; parts: Float32Array[] } | null = null;
  return {
    bit(id: number, data: Float32Array) {
      if (now?.id !== id) now = { id, parts: [] };
      if (now.parts.length < PIECES + 1) now.parts.push(data);
    },
    say(id: number) {
      const parts = now?.id === id ? now.parts : null;
      now = null;
      return parts?.length ? parts : null;
    },
    clear: () => void (now = null),
  };
}
