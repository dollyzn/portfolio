import { useCallback } from "react";
import { useTheme } from "@wrksz/themes/client";

/** O quanto a troca espera as imagens do outro tema, que só agora vão carregar. */
const PATIENCE = 300;

const onScreen = (element: Element) => {
  const { top, bottom, width } = element.getBoundingClientRect();
  return width > 0 && bottom > 0 && top < innerHeight;
};

async function imagesReady() {
  const late = [...document.images].filter((image) => !image.complete && onScreen(image));
  if (late.length === 0) return;
  const loads = late.map((image) => {
    image.loading = "eager";
    return image.decode();
  });
  await Promise.race([Promise.allSettled(loads), new Promise((done) => setTimeout(done, PATIENCE))]);
}

/**
 * Troca o tema da tela inteira de uma vez. As cores mudam no mesmo instante
 * (`disableTransitionOnChange` no layout) e o que se vê é uma foto da tela
 * virando a outra, sem cada elemento no seu ritmo.
 */
export function useThemeFade() {
  const { setTheme } = useTheme();
  return useCallback(
    (to: "light" | "dark" | "other") => {
      // Lê a tela na hora de trocar: em cliques seguidos, o React ainda não sabe do anterior.
      const change = () => setTheme(to === "other" ? (document.documentElement.classList.contains("dark") ? "light" : "dark") : to);
      if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
      const fade = document.startViewTransition(() => {
        change();
        return imagesReady();
      });
      // Clicou de novo no meio: a anterior é pulada, e isso não é erro.
      fade.ready.catch(() => {});
    },
    [setTheme],
  );
}
