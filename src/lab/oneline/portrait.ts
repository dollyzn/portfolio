import type { Mask, Point } from "../senses/reader";
import { facePieces } from "./face";
import type { Order } from "./portrait.worker";
import type { LookId } from "./strokes";

/** A folha onde a linha é calculada. O desenho na tela cresce a partir dela sem perder nada: é só um caminho. */
export const SHEET = { width: 300, height: 375 };
export type Sitting = Omit<Order, "look">;

/** O pedaço da imagem que vira retrato: o rosto com cabelo e ombros, ou o meio da foto se não houver rosto. */
export function frameOf(face: readonly Point[] | undefined, width: number, height: number) {
  const ratio = SHEET.width / SHEET.height;
  if (!face) {
    const across = Math.min(width, height * ratio);
    return { x: (width - across) / 2, y: (height - across / ratio) / 2, width: across, height: across / ratio };
  }
  const xs = face.map(({ x }) => x * width);
  const ys = face.map(({ y }) => y * height);
  const [left, right, top, low] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // De perfil a largura encolhe; a altura do rosto é mais firme.
  const tall = Math.max(low - top, (right - left) * 1.2) * 2.05;
  return { x: (left + right) / 2 - (tall * ratio) / 2, y: (top + low) / 2 - tall * 0.47, width: tall * ratio, height: tall };
}

/** Prepara a folha: recorta, espelha, separa a pessoa do fundo e acha os traços do rosto. */
export function sit(image: ImageBitmap, face: readonly Point[] | undefined, mask: Mask | null, mirrored: boolean): Sitting {
  const { width, height } = SHEET;
  const frame = frameOf(face, image.width, image.height);
  const canvas = new OffscreenCanvas(width, height);
  const paint = canvas.getContext("2d", { willReadFrequently: true })!;
  const lay = (source: CanvasImageSource, across: number) => {
    const size = (width / frame.width) * (image.width / across);
    paint.setTransform(mirrored ? -size : size, 0, 0, size, mirrored ? width + (frame.x * width) / frame.width : (-frame.x * width) / frame.width, (-frame.y * height) / frame.height);
    paint.imageSmoothingQuality = "high";
    paint.drawImage(source, 0, 0);
    paint.setTransform(1, 0, 0, 1, 0, 0);
    return paint.getImageData(0, 0, width, height).data;
  };
  const colours = lay(image, image.width);
  const light = new Float32Array(width * height);
  const inside = new Float32Array(width * height);
  for (let at = 0; at < light.length; at++) {
    const [red, green, blue, clear] = [colours[at * 4], colours[at * 4 + 1], colours[at * 4 + 2], colours[at * 4 + 3] / 255];
    light[at] = ((red * 0.3 + green * 0.59 + blue * 0.11) / 255) * clear + (1 - clear);
    inside[at] = clear;
  }
  let cut: Float32Array | null = null;
  if (mask) {
    const cloth = new OffscreenCanvas(mask.width, mask.height);
    const pixels = new ImageData(mask.width, mask.height);
    mask.data.forEach((part, at) => pixels.data.set([part * 255, 0, 0, 255], at * 4));
    cloth.getContext("2d")!.putImageData(pixels, 0, 0);
    paint.clearRect(0, 0, width, height);
    const shape = lay(cloth, mask.width);
    let sum = 0;
    cut = light.map((_, at) => {
      const part = (shape[at * 4] / 255) * (shape[at * 4 + 3] / 255);
      sum += part;
      return part;
    });
    // Sem gente na foto, o recorte sai vazio: um bicho ou uma paisagem é desenhado inteiro.
    if (sum < cut.length * 0.06) cut = null;
  }
  if (!cut && inside.some((part) => part < 1)) cut = inside;
  if (!face) return { plate: { width, height, light, mask: cut }, pieces: [], marks: [] };
  const at = (index: number) => {
    const x = ((face[index].x * image.width - frame.x) / frame.width) * width;
    return { x: mirrored ? width - x : x, y: ((face[index].y * image.height - frame.y) / frame.height) * height };
  };
  const wide = Math.hypot(at(454).x - at(234).x, at(454).y - at(234).y);
  const spot = (a: number, b: number, far: number, loud: number) => ({ x: (at(a).x + at(b).x) / 2, y: (at(a).y + at(b).y) / 2, far: wide * far, loud });
  return { plate: { width, height, light, mask: cut }, pieces: facePieces(at), marks: [spot(33, 133, 0.14, 1.5), spot(362, 263, 0.14, 1.5), spot(61, 291, 0.2, 1.3), spot(48, 278, 0.12, 1.2)] };
}

/** A linha sai de uma linha de trabalho, para a caneta não parar no meio. */
export function draw(sitting: Sitting, look: LookId, signal: AbortSignal) {
  return new Promise<Float32Array>((done, fail) => {
    const worker = new Worker(new URL("./portrait.worker.ts", import.meta.url), { type: "module" });
    signal.addEventListener("abort", () => (worker.terminate(), fail(signal.reason)));
    worker.onerror = () => (worker.terminate(), fail(new Error("retrato")));
    worker.onmessage = ({ data }: MessageEvent<Float32Array>) => (worker.terminate(), done(data));
    worker.postMessage({ ...sitting, look } satisfies Order);
  });
}

/** Largura do retrato em uma folha A4, em metros. */
const A4 = 0.19;
export const metresOf = (long: number) => (long / SHEET.width) * A4;

/** O mesmo caminho em SVG: um elemento só. */
export function svgOf(line: Float32Array, ink: string, page: string) {
  let path = `M${line[0].toFixed(1)} ${line[1].toFixed(1)}L`;
  for (let at = 4; at < line.length; at += 4) path += `${line[at].toFixed(1)} ${line[at + 1].toFixed(1)} `;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHEET.width} ${SHEET.height}"><path fill="${page}" d="M0 0h${SHEET.width}v${SHEET.height}H0z"/><path fill="none" stroke="${ink}" stroke-width=".75" stroke-linecap="round" stroke-linejoin="round" d="${path.trim()}"/></svg>`;
}
