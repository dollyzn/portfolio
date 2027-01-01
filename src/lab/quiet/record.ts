const KEY = "nsantos:lab-sossego";
const listeners = new Set<() => void>();
let fallback = 0;

/** O maior tempo sem mexer, em segundos inteiros. Fica só neste navegador. */
export const record = {
  read() {
    try {
      const kept = Number(localStorage.getItem(KEY) ?? fallback);
      return Number.isFinite(kept) && kept > 0 ? Math.floor(kept) : 0;
    } catch {
      return fallback;
    }
  },
  keep(seconds: number) {
    if (Math.floor(seconds) <= record.read()) return;
    fallback = Math.floor(seconds);
    try {
      localStorage.setItem(KEY, String(fallback));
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
