import { CanvasTexture, NearestFilter, RepeatWrapping, SRGBColorSpace } from "three";

export type Draw = (context: CanvasRenderingContext2D, width: number, height: number) => void;

/** Textura desenhada em código: nenhuma imagem para baixar. */
export function paint(w: number, h: number, draw: Draw, pixels = false) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  // Pixel aparente, sem borrar.
  if (pixels) t.magFilter = NearestFilter;
  return t;
}

/** Sorteio previsível, para a textura sair igual toda vez. */
export function seeded(n: number) {
  return () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
}
