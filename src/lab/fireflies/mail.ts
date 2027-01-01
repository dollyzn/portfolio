import type { Fly } from "./swarm.ts";

/** O que um vaga-lume conta aos outros. Nada além do ritmo dele: nem nome, nem nota, nem onde está. */
export type Mail =
  | { t: "fly"; fly: Fly }
  /** Um toque: ele solta uma corrida de notas nesta hora. */
  | { t: "spark"; at: number }
  /** Uma palma, ou a mão que passa perto: quem ouve se espanta e sai do tempo. */
  | { t: "boo" }
  /** As partes passam adiante. Vale o maior número. */
  | { t: "turn"; turn: number };

const near = (value: unknown, most: number): value is number => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= most;
export function readMail(value: unknown): Mail | null {
  if (typeof value !== "object" || value === null) return null;
  const { t, fly, at, turn } = value as Record<string, unknown>;
  if (t === "fly" && typeof fly === "object" && fly !== null) {
    const { since, start, twist } = fly as Record<string, unknown>;
    return near(since, 1e13) && near(start, 3) && Number.isSafeInteger(twist) && near(twist, 1e6) ? { t, fly: { since, start, twist } } : null;
  }
  if (t === "boo") return { t };
  if (t === "spark") return near(at, 1e13) ? { t, at } : null;
  if (t === "turn") return Number.isSafeInteger(turn) && near(turn, 1e6) && turn >= 0 ? { t, turn } : null;
  return null;
}
