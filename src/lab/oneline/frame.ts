import type { Spot } from "./face.ts";

/** A folha onde a linha é calculada. O desenho na tela cresce a partir dela sem perder nada: é só um caminho. */
export const SHEET = { width: 300, height: 375 };

/** O pedaço da imagem que vira retrato: o rosto com cabelo e ombros, ou o meio da foto se não houver rosto. */
export function frameOf(face: readonly Spot[] | undefined, width: number, height: number) {
  const ratio = SHEET.width / SHEET.height;
  if (!face) {
    const across = Math.min(width, height * ratio);
    return { x: (width - across) / 2, y: (height - across / ratio) / 2, width: across, height: across / ratio };
  }
  const xs = face.map(({ x }) => x * width);
  const ys = face.map(({ y }) => y * height);
  const [left, right, top, low] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // De perfil a largura encolhe; a altura do rosto é mais firme.
  const tall = Math.max(low - top, (right - left) * 1.2) * 2.4;
  return { x: (left + right) / 2 - (tall * ratio) / 2, y: (top + low) / 2 - tall * 0.5, width: tall * ratio, height: tall };
}
