/** O que um lado do piano conta ao outro. As horas vão no relógio comum, em ms. */
import { KEYS, type Half } from "./score.ts";

export type Mail =
  | { t: "on"; half: Half; key: number; at: number; force: number }
  | { t: "off"; half: Half; key: number; at: number }
  | { t: "base"; on: boolean }
  /** A metade de quem mandou. Quem recebe fica com a outra. */
  | { t: "side"; half: Half };

export function readMail(value: unknown): Mail | null {
  const { t, half, key, at, force, on } = (typeof value === "object" && value ? value : {}) as Record<string, unknown>;
  if (t === "base") return typeof on === "boolean" ? { t, on } : null;
  if (half !== "low" && half !== "high") return null;
  if (t === "side") return { t, half };
  if (typeof key !== "number" || !KEYS[half][key] || typeof at !== "number" || !Number.isFinite(at)) return null;
  if (t === "off") return { t, half, key, at };
  if (t === "on" && typeof force === "number" && force > 0 && force <= 1) return { t, half, key, at, force };
  return null;
}
