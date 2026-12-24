/** Leva o foco sem desenhar o contorno: quem moveu foi o site, não a pessoa com o Tab. */
export function quietFocus(element: HTMLElement | null | undefined) {
  if (!element) return;
  element.dataset.quiet = "";
  const onBlur = () => {
    // Trocou de aba ou de janela: o foco continua aqui.
    if (document.activeElement === element) return;
    delete element.dataset.quiet;
    element.removeEventListener("blur", onBlur);
  };
  element.addEventListener("blur", onBlur);
  element.focus({ preventScroll: true });
}
