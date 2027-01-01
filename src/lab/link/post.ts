import type { Packet } from "./protocol.ts";

type Sure = Extract<Packet, { k: "sure" }>;
/** Sem confirmação neste tempo, o recado vai de novo. A cada vez, espera o dobro. */
const PATIENCE = 500;
const LONGEST = 4000;
/** Recados fora de ordem guardados à espera do que falta. */
const SHELF = 256;

/**
 * O correio dos recados que não podem se perder. Cada um tem um número: quem recebe
 * confirma, descarta o repetido e espera o que falta. Assim a conexão pode cair, voltar
 * ou trocar de caminho no meio, e cada recado chega uma vez só, na ordem.
 */
export function createPost() {
  let next = 1;
  let seen = 0;
  const waiting = new Map<number, { body: unknown; at: number; tries: number }>();
  const shelf = new Map<number, unknown>();
  const letter = (n: number, body: unknown): Sure => ({ k: "sure", n, seen, body });
  const confirm = (upTo: number) => {
    for (const n of waiting.keys()) if (n <= upTo) waiting.delete(n);
  };
  return {
    get seen() {
      return seen;
    },
    get pending() {
      return waiting.size;
    },
    send(body: unknown, now: number): Sure {
      const n = next++;
      waiting.set(n, { body, at: now, tries: 0 });
      return letter(n, body);
    },
    confirm,
    /** O que dá para entregar agora: nada, um recado ou uma fila que esperava por ele. */
    receive({ n, seen: theirs, body }: Sure): unknown[] {
      confirm(theirs);
      if (n <= seen || n > seen + SHELF) return [];
      shelf.set(n, body);
      const ready: unknown[] = [];
      while (shelf.has(seen + 1)) {
        seen++;
        ready.push(shelf.get(seen));
        shelf.delete(seen);
      }
      return ready;
    },
    /** O que precisa ir de novo. Com `all`, tudo: o caminho mudou e ninguém sabe o que ficou no antigo. */
    due(now: number, all = false): Sure[] {
      const again: Sure[] = [];
      for (const [n, kept] of waiting) {
        if (!all && now - kept.at < Math.min(LONGEST, PATIENCE * 2 ** kept.tries)) continue;
        Object.assign(kept, { at: now, tries: all ? 0 : kept.tries + 1 });
        again.push(letter(n, kept.body));
      }
      return again;
    },
  };
}

/** Conta os ligeiros que não chegaram, pelo buraco na numeração. */
export function createTally(window = 200) {
  let top = 0;
  const got = new Set<number>();
  return {
    feed(n: number) {
      if (got.has(n) || n <= top - window) return false;
      got.add(n);
      top = Math.max(top, n);
      for (const old of got) if (old <= top - window) got.delete(old);
      return true;
    },
    /** Os que faltam entre os últimos. Os dois mais novos ainda podem estar a caminho. */
    get lost() {
      const from = Math.max(1, top - window + 1);
      let missing = 0;
      for (let n = from; n <= top - 2; n++) if (!got.has(n)) missing++;
      return { missing, of: Math.max(0, top - from + 1) };
    },
  };
}

/**
 * O relógio do outro aparelho. Da ida e volta mais rápida dos últimos segundos sai a
 * diferença entre os dois: nela, a fila da rede atrapalhou menos.
 */
export function createClock(window = 12_000) {
  let samples: { at: number; round: number; gap: number }[] = [];
  return {
    feed(sent: number, theirs: number, now: number) {
      const round = now - sent;
      if (round < 0) return;
      samples = [...samples.filter(({ at }) => now - at < window), { at: now, round, gap: theirs - (sent + round / 2) }];
    },
    /** Quanto somar ao meu relógio para ter o dele. */
    get gap() {
      return samples.length ? samples.reduce((best, one) => (one.round < best.round ? one : best)).gap : 0;
    },
    get ready() {
      return samples.length > 0;
    },
    /** Ida e volta no meio das últimas medidas, e quanto ela varia. */
    get round() {
      const sorted = samples.slice(-9).map(({ round }) => round).sort((a, b) => a - b);
      return sorted[sorted.length >> 1] ?? null;
    },
    reset() {
      samples = [];
    },
  };
}
