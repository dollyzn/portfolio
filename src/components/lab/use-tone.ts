import { useSyncExternalStore } from "react";
import { motionFlag } from "@/lib/flag";
import { useReducedMotion } from "@/lib/pipo/use-awake";

type Tone = "light" | "dark";
/** O tema neste instante. Quem espera algo carregar antes de montar a cena lê aqui: o de quando a espera começou pode já ter mudado. */
export const toneNow = (): Tone => (document.documentElement.classList.contains("dark") ? "dark" : "light");

/** O tema que está na tela agora, para o que é desenhado em canvas. */
export const useTone = () =>
  useSyncExternalStore(
    (listener) => {
      const observer = new MutationObserver(listener);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      return () => observer.disconnect();
    },
    toneNow,
    (): Tone => "light",
  );

/** A pessoa pediu menos movimento, no sistema ou no botão da home. */
export function useStill() {
  const reduced = useReducedMotion();
  const on = useSyncExternalStore(motionFlag.subscribe, motionFlag.read, () => true);
  return reduced || !on;
}
