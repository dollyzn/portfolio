let holders = 0;

/**
 * Janela e granada não alcançam a reserva da barra de rolagem, e sobraria uma faixa de cada lado.
 * Enquanto alguém pede, a barra e a reserva saem e viram margem do mesmo tamanho: nada da página muda de lugar.
 */
export function goWide(): () => void {
  const root = document.documentElement;
  if (root.dataset.wide === undefined) {
    const style = getComputedStyle(root);
    if (!style.scrollbarGutter?.includes("both-edges")) return () => {};
    // A posição vem antes: é ela que faz o navegador refazer as contas se a reserva acabou de voltar.
    root.style.setProperty("--bar", `${root.getBoundingClientRect().left}px`);
    // O texto medido pela largura da tela fica do tamanho que está.
    root.style.setProperty("--vw", style.getPropertyValue("--vw"));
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
    // Pedir a posição faz o navegador notar que a reserva voltou; antes disso, a medida solta ainda seria a larga.
    root.getBoundingClientRect();
    root.style.removeProperty("--vw");
  };
}
