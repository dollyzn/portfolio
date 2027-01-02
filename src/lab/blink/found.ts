import { ENDS, type End } from "./path.ts";

const KEY = "nsantos:lab-nao-pisque";
const ALL: readonly string[] = [...ENDS.fright, ...ENDS.calm];
const listeners = new Set<() => void>();
let fallback = "";

/** Os fins que já apareceram, só neste navegador: um texto com os nomes, separados por espaço. */
export const found = {
  read() {
    try {
      return localStorage.getItem(KEY) ?? fallback;
    } catch {
      return fallback;
    }
  },
  listOf: (kept: string) => kept.split(" ").filter((name): name is End => ALL.includes(name)),
  keep(end: End) {
    const list = found.listOf(found.read());
    if (list.includes(end)) return;
    fallback = [...list, end].join(" ");
    try {
      localStorage.setItem(KEY, fallback);
    } catch {
      // armazenamento bloqueado: vale só nesta visita
    }
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
