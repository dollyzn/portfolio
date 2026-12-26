let holders = 0;

/**
 * Janela e granada não alcançam a reserva da barra de rolagem, e sobraria uma faixa de cada lado.
 * Enquanto alguém pede, a barra e a reserva saem e viram margem do mesmo tamanho: nada da página muda de lugar.
 */
export function goWide(): () => void {
  const root = document.documentElement;
  if (root.dataset.wide === undefined) {
    if (!getComputedStyle(root).scrollbarGutter?.includes("both-edges")) return () => {};
    root.style.setProperty("--bar", `${root.getBoundingClientRect().left}px`);
    root.dataset.wide = "";
  }
  holders++;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    if (--holders > 0) return;
    delete root.dataset.wide;
    root.style.removeProperty("--bar");
  };
}
