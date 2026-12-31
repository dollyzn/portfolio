/**
 * Entrega um arquivo para a pessoa. No celular abre o menu de compartilhar, que
 * também salva; no computador, baixa. Nada passa pelo servidor. Chamar em um clique.
 */
export async function keep(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (error) {
      // Fechar o menu é desistir, e não um erro.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

export async function keepCanvas(canvas: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob | null>((ready) => canvas.toBlob(ready, "image/png"));
  if (blob) await keep(blob, name);
}
