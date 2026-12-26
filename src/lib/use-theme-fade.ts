import { useCallback } from "react";
import { useTheme } from "@wrksz/themes/client";
import { LOOK_IDS, wearLook, type Look } from "@/lib/look";
import { goWide } from "@/lib/wide";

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

const isLook = (to: string): to is Look => (LOOK_IDS as readonly string[]).includes(to);

/** Entre dois temas escuros, a biblioteca não vê troca: as transições de cor são desligadas aqui. */
function atOnce(change: () => void) {
  const still = document.createElement("style");
  still.textContent = "*,*::before,*::after{transition:none!important}";
  document.head.append(still);
  change();
  void getComputedStyle(document.body).color;
  requestAnimationFrame(() => requestAnimationFrame(() => still.remove()));
}

/**
 * Troca o tema da tela inteira de uma vez. As cores mudam no mesmo instante
 * (`disableTransitionOnChange` no layout) e o que se vê é uma foto da tela
 * virando a outra, sem cada elemento no seu ritmo.
 */
export function useThemeFade() {
  const { setTheme } = useTheme();
  return useCallback(
    (to: "light" | "dark" | "other" | Look) => {
      // Lê a tela na hora de trocar: em cliques seguidos, o React ainda não sabe do anterior.
      const change = () => {
        // Clarear ou escurecer também tira o tema escondido.
        atOnce(() => wearLook(isLook(to) ? to : null));
        setTheme(isLook(to) ? "dark" : to === "other" ? (document.documentElement.classList.contains("dark") ? "light" : "dark") : to);
      };
      if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
      // A foto não pega a reserva da barra de rolagem, e aquelas faixas trocariam de cor em outro ritmo.
      let giveBack = goWide();
      const fade = document.startViewTransition(() => {
        change();
        // Cada tema escondido cuida da própria barra: pergunta de novo.
        giveBack();
        giveBack = goWide();
        return imagesReady();
      });
      const done = () => giveBack();
      fade.finished.then(done, done);
      // Clicou de novo no meio: a anterior é pulada, e isso não é erro.
      fade.ready.catch(() => {});
    },
    [setTheme],
  );
}
