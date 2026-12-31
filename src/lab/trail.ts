import { EXPERIMENTS, type ExperimentId } from "./experiments.ts";

const KEY = "nsantos:lab";
/** Quantos experimentos a pessoa precisa ter usado, e não só aberto, para achar o que há no fim. */
export const ENOUGH = 7;
/** 1 para aberto, 2 para usado. Fica só neste navegador. */
export type Trail = Partial<Record<ExperimentId, 1 | 2>>;

/** Lê o que está guardado e joga fora o que não faz sentido. */
export function readTrail(text: string | null): Trail {
  try {
    const kept: unknown = JSON.parse(text ?? "{}");
    if (!kept || typeof kept !== "object") return {};
    return Object.fromEntries(EXPERIMENTS.flatMap(({ id }) => {
      const mark = (kept as Record<string, unknown>)[id];
      return mark === 1 || mark === 2 ? [[id, mark]] : [];
    }));
  } catch {
    return {};
  }
}
export const usedOf = (trail: Trail) => EXPERIMENTS.map(({ id }) => id).filter((id) => trail[id] === 2);

const NONE: Trail = {};
const listeners = new Set<() => void>();
let [text, trail]: [string | null, Trail] = [null, NONE];
const tell = () => listeners.forEach((listener) => listener());
export const trailStore = {
  read() {
    try {
      const kept = localStorage.getItem(KEY);
      if (kept !== text) [text, trail] = [kept, readTrail(kept)];
    } catch {
      // armazenamento bloqueado: vale só o desta visita
    }
    return trail;
  },
  none: () => NONE,
  subscribe(listener: () => void) {
    listeners.add(listener);
    addEventListener("storage", listener);
    return () => {
      listeners.delete(listener);
      removeEventListener("storage", listener);
    };
  },
  mark(id: ExperimentId, mark: 1 | 2) {
    const now = trailStore.read();
    if ((now[id] ?? 0) >= mark) return;
    trail = { ...now, [id]: mark };
    text = JSON.stringify(trail);
    try {
      localStorage.setItem(KEY, text);
    } catch {}
    tell();
  },
  clear() {
    [text, trail] = [null, NONE];
    try {
      localStorage.removeItem(KEY);
    } catch {}
    tell();
  },
};
