"use client";

import { useEffect } from "react";

/**
 * A entrada da tela toca uma vez, ao abrir o site. Depois disto, quem anima a
 * troca de tela é o `lib/morph`, e as duas juntas brigariam.
 */
export function IntroGate() {
  useEffect(() => {
    const end = () => document.documentElement.removeAttribute("data-intro");
    const timer = setTimeout(end, 2600);
    document.addEventListener("click", end, { capture: true, once: true });
    document.addEventListener("keydown", end, { capture: true, once: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", end, { capture: true });
      document.removeEventListener("keydown", end, { capture: true });
    };
  }, []);
  return null;
}
