/** Preferência ligada por padrão, guardada no navegador. Feita para `useSyncExternalStore`. */
export function flag(key: string) {
  const listeners = new Set<() => void>();
  let fallback = true;
  const read = () => {
    try {
      return localStorage.getItem(key) !== "off";
    } catch {
      return fallback;
    }
  };
  return {
    read,
    write(value: boolean) {
      fallback = value;
      try {
        if (value) localStorage.removeItem(key);
        else localStorage.setItem(key, "off");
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
}

/** As animações que não param sozinhas. */
export const motionFlag = flag("nsantos:animacoes");

/** Quem pede menos movimento, no sistema ou no botão da home, não leva clarão nem fumaça na cara. */
export const canFlash = () => motionFlag.read() && !matchMedia("(prefers-reduced-motion: reduce)").matches;
