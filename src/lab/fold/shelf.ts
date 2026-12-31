import { BEASTS, type BeastId } from "./beasts.ts";

const KEY = "nsantos:lab-origami";
const listeners = new Set<() => void>();
let fallback = "";

export const readShelf = (text: string): BeastId[] => BEASTS.filter((id) => text.split(",").includes(id));
/** Os bichos que já saíram do papel. Fica só neste navegador. */
export const shelf = {
  read() {
    try {
      return localStorage.getItem(KEY) ?? fallback;
    } catch {
      return fallback;
    }
  },
  add(id: BeastId) {
    fallback = BEASTS.filter((one) => one === id || readShelf(this.read()).includes(one)).join(",");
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
