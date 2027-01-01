import { PARTS, type Mask, type Point } from "../senses/vision.worker";
import { frameOf, SHEET } from "./frame";
import type { Order } from "./portrait.worker";
import { STYLES, type Drawn } from "./sketch";

export { SHEET };
export type Sitting = Order;
/** As três desenhadas a partir das formas do rosto, e a cheia, que segue cada claro e escuro da foto. */
export const LOOK_IDS = [...STYLES, "full"] as const;
export type LookId = (typeof LOOK_IDS)[number];
export type Drawings = Record<LookId, Drawn>;

/** Prepara a folha: recorta, espelha e leva para ela o claro, as partes e os pontos do rosto. */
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
  const maps = mask && readMask(mask, (cloth) => {
    paint.clearRect(0, 0, width, height);
    return lay(cloth, mask.width);
  });
  if (face) {
    const spots = face.map(({ x, y }) => {
      const across = ((x * image.width - frame.x) / frame.width) * width;
      return { x: mirrored ? width - across : across, y: ((y * image.height - frame.y) / frame.height) * height };
    });
    const none = () => new Float32Array(light.length);
    const skin = maps ? maps.face.map((value, at) => Math.max(value, maps.skin[at])) : none();
    return { kind: "face", scene: { width, height, light, face: mirrored ? flip(spots) : spots, parts: { hair: maps?.hair ?? none(), face: maps?.face ?? none(), skin, cloth: maps?.cloth ?? none(), other: maps?.other ?? none() } } };
  }
  // Sem rosto, um bicho ou uma paisagem é desenhado inteiro, seguindo a luz da foto.
  let person: Float32Array | null = maps ? maps.back.map((value, at) => (1 - value) * inside[at]) : null;
  if (person && person.reduce((sum, part) => sum + part, 0) < light.length * 0.06) person = null;
  if (!person && inside.some((part) => part < 1)) person = inside;
  return { kind: "thing", plate: { width, height, light, mask: person } };
}

/** Três partes por vez cabem nas cores de uma imagem, e o navegador faz o resto do trabalho. */
function readMask(mask: Mask, lay: (cloth: OffscreenCanvas) => Uint8ClampedArray) {
  const out = {} as Record<(typeof PARTS)[number], Float32Array>;
  for (const trio of [PARTS.slice(0, 3), PARTS.slice(3)]) {
    const cloth = new OffscreenCanvas(mask.width, mask.height);
    const pixels = new ImageData(mask.width, mask.height);
    for (let at = 0; at < mask.width * mask.height; at++) pixels.data.set([mask[trio[0]][at] * 255, mask[trio[1]][at] * 255, mask[trio[2]][at] * 255, 255], at * 4);
    cloth.getContext("2d")!.putImageData(pixels, 0, 0);
    const shape = lay(cloth);
    trio.forEach((part, colour) => {
      const map = new Float32Array(SHEET.width * SHEET.height);
      for (let at = 0; at < map.length; at++) map[at] = (shape[at * 4 + colour] / 255) * (shape[at * 4 + 3] / 255);
      out[part] = map;
    });
  }
  return out;
}

/** No espelho, o olho esquerdo vira o direito: os pontos trocam de nome para o desenhista não se perder. */
function flip<Spot>(spots: readonly Spot[]): Spot[] {
  const out = [...spots];
  for (const [left, right] of PAIRS) [out[left], out[right]] = [spots[right], spots[left]];
  return out;
}
// prettier-ignore
const PAIRS: readonly (readonly [number, number])[] = [[7, 249], [18, 18], [21, 251], [33, 263], [37, 267], [39, 269], [40, 270], [46, 276], [48, 278], [50, 280], [52, 282], [53, 283], [54, 284], [55, 285], [58, 288], [61, 291], [63, 293], [64, 294], [65, 295], [66, 296], [67, 297], [70, 300], [78, 308], [80, 310], [81, 311], [91, 321], [93, 323], [97, 326], [98, 327], [101, 330], [103, 332], [105, 334], [107, 336], [108, 337], [109, 338], [127, 356], [132, 361], [133, 362], [136, 365], [144, 373], [145, 374], [146, 375], [148, 377], [149, 378], [150, 379], [153, 380], [154, 381], [155, 382], [157, 384], [158, 385], [159, 386], [160, 387], [161, 388], [162, 389], [163, 390], [172, 397], [173, 398], [176, 400], [178, 402], [181, 405], [185, 409], [191, 415], [193, 417], [196, 419], [205, 425], [210, 430], [212, 432], [214, 434], [234, 454], [245, 465], [246, 466], [3, 248], [236, 456], [468, 473], [469, 476], [470, 475], [471, 474], [472, 477]];

/** As quatro versões saem juntas, em uma linha de trabalho, para a caneta não parar no meio. */
export function draw(sitting: Sitting, signal: AbortSignal) {
  return new Promise<Drawings>((done, fail) => {
    const worker = new Worker(new URL("./portrait.worker.ts", import.meta.url), { type: "module" });
    signal.addEventListener("abort", () => (worker.terminate(), fail(signal.reason)));
    worker.onerror = () => (worker.terminate(), fail(new Error("retrato")));
    worker.onmessage = ({ data }: MessageEvent<Drawings>) => (worker.terminate(), done(data));
    worker.postMessage(sitting);
  });
}

/** Largura do retrato em uma folha A4, em metros. */
const A4 = 0.19;
export const metresOf = (long: number) => (long / SHEET.width) * A4;

const pathOf = (line: Float32Array) => {
  let path = `M${line[0].toFixed(1)} ${line[1].toFixed(1)}L`;
  for (let at = 4; at < line.length; at += 4) path += `${line[at].toFixed(1)} ${line[at + 1].toFixed(1)} `;
  return path.trim();
};
export const thumbOf = pathOf;

/** O mesmo caminho em SVG: um elemento só. */
export const svgOf = (line: Float32Array, ink: string, page: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHEET.width} ${SHEET.height}"><path fill="${page}" d="M0 0h${SHEET.width}v${SHEET.height}H0z"/><path fill="none" stroke="${ink}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="${pathOf(line)}"/></svg>`;
