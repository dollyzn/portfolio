import type { Gait } from "./kind.ts";

export type Player = { id: number; gait: Gait; size: number };
type Name = "low" | "mid" | "high" | "flute" | "glass" | "wood" | "reed" | "scrape";
export type Note = { name: Name; note?: number; volume: number; side: number };

/** Quatro acordes em volta do sol, um por compasso: fundamental, e as notas que combinam. */
const CHORDS = [
  { root: 43, notes: [67, 71, 74, 78] },
  { root: 40, notes: [67, 71, 74, 76] },
  { root: 45, notes: [67, 69, 72, 76] },
  { root: 38, notes: [66, 69, 72, 74] },
] as const;
const TUNE = [3, -1, -1, 2, -1, -1, 1, -1, 2, -1, -1, -1, 0, -1, 1, -1];

/** O que um bicho diz quando alguém encosta nele. */
export function voiceOf(gait: Gait, size: number): { name: Name; notes: number[]; volume: number } {
  const low = size > 0.5 ? -12 : 0;
  const say = (name: Name, volume: number, ...notes: number[]) => ({ name, volume, notes: notes.map((note) => note + low) });
  return gait === "walk" ? say("mid", 0.4, 62, 67, 71) : gait === "fly" ? say("flute", 0.3, 79, 83, 86) : gait === "swim" ? say("glass", 0.36, 74, 71, 79) : gait === "crawl" ? say("reed", 0.26, 55, 59, 55) : gait === "hop" ? say("high", 0.4, 74, 86, 81) : say("glass", 0.34, 67, 67, 74);
}

/**
 * O que soa neste passo. Cada jeito de se mover tem um papel: quem anda faz o baixo, quem pula
 * marca, quem nada borbulha, quem voa canta. Dois iguais se revezam em vez de dobrar o volume.
 */
export function scoreOf(group: readonly Player[], step: number): Note[] {
  const bar = Math.floor(step / 16);
  const at = step % 16;
  const { root, notes } = CHORDS[bar % 4];
  const turn = new Map<Gait, number>();
  const counts = new Map<Gait, number>();
  for (const { gait } of group) counts.set(gait, (counts.get(gait) ?? 0) + 1);
  // Com muita gente, cada um toca um pouco mais baixo.
  const hush = 1 / Math.sqrt(Math.max(1, counts.size * 0.55));
  const out: Note[] = [];
  const add = (name: Name, volume: number, note: number | undefined, side: number) => void out.push({ name, volume: volume * hush, note, side });
  for (const { id, gait, size } of group) {
    const which = turn.get(gait) ?? 0;
    turn.set(gait, which + 1);
    const many = counts.get(gait)!;
    const side = (((Math.abs(id) * 0.618) % 1) - 0.5) * 0.9;
    if (which > 1 && bar % many !== which) continue;
    if (gait === "walk") {
      if (which % 2 === 0 && (at === 0 || at === 8 || (at === 14 && bar % 2))) add("low", 0.5, at === 8 ? root + 7 : at === 14 ? root + 12 : root, side);
      if (which % 2 && (at === 4 || at === 12)) for (const note of notes.slice(0, 2)) add("mid", 0.2, note - 12, side);
      if (size < 0.4 && at % 8 === 6) add("mid", 0.18, notes[(bar + at) % 4] - 12, side);
    } else if (gait === "hop") {
      if (at === 4 || at === 12) add("wood", 0.26, undefined, side);
      if ((at + which * 3) % 8 === 7) add("high", 0.2, notes[(bar + which) % 4] + 12, side);
    } else if (gait === "roll") {
      if (at % 2 === 0) add("glass", at % 8 ? 0.09 : 0.14, notes[(at / 2 + which) % 3] - (which % 2) * 12, side);
    } else if (gait === "swim") {
      if ((at * 3 + which * 5) % 16 < 5) add("glass", 0.15, notes[(at + which + bar) % 4] + 12, side);
    } else if (gait === "crawl") {
      if (at % 4 === 2) add("scrape", 0.12, undefined, side);
      if (at === 0 && which === 0) for (const note of notes.slice(0, 3)) add("reed", 0.09, note - 12, side);
    } else if (bar % 2 === which % 2 || many === 1) {
      const tone = TUNE[(at + which * 4) % 16];
      if (tone >= 0) add("flute", 0.15, notes[(tone + bar) % 4] + (which % 3 === 2 ? 12 : 0), side);
    }
  }
  return out;
}
