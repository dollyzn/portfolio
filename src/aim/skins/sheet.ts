import * as T from "three";
import { COARSE, createBrush, type Brush } from "./brush";

export type Paint = (brush: Brush) => void;
/** As texturas de um material: cor, relevo, brilho com metal, e luz. */
export type Cloth = { map: T.Texture; normalMap: T.Texture; roughnessMap: T.Texture; metalnessMap: T.Texture; emissiveMap: T.Texture };

/** Os limites da pintura numa arma, nas medidas dela. `band` é a altura do corpo, onde o desenho cabe inteiro, e `focus`, o ponto livre de peças, de 0 a 1. */
export type Bounds = { x: [number, number]; y: [number, number]; z: number; band: [number, number]; focus: number };

/** Altura do relevo, nas medidas da arma. */
const DEPTH = 0.16;

const blank = () => {
  const texture = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  texture.needsUpdate = true;
  return texture;
};

function textureOf(canvas: HTMLCanvasElement, tiled: boolean, isColor: boolean) {
  const texture = new T.CanvasTexture(canvas);
  if (isColor) texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = tiled ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** O relevo desenhado em tons vira a inclinação de cada ponto. `scale` é quantos pontos cabem numa medida da arma. */
function normals(relief: HTMLCanvasElement, scale: number, tiled: boolean) {
  const { width, height } = relief;
  const from = relief.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, width, height).data;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(width, height);
  const to = image.data;
  const steep = (DEPTH * scale) / 255 / 2;
  const edge = (value: number, size: number) => (tiled ? (value + size) % size : Math.min(size - 1, Math.max(0, value)));
  for (let y = 0; y < height; y++) {
    const up = edge(y - 1, height) * width;
    const down = edge(y + 1, height) * width;
    for (let x = 0; x < width; x++) {
      const dx = (from[(y * width + edge(x - 1, width)) * 4] - from[(y * width + edge(x + 1, width)) * 4]) * steep;
      const dy = (from[(down + x) * 4] - from[(up + x) * 4]) * steep;
      const long = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
      const at = (y * width + x) * 4;
      to[at] = dx * long + 127.5;
      to[at + 1] = dy * long + 127.5;
      to[at + 2] = long + 127.5;
      to[at + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function weave(brush: Brush, scale: number, tiled: boolean, lit = brush.lit()): Cloth {
  const rough = textureOf(brush.relief.canvas, tiled, false);
  return {
    map: textureOf(brush.color.canvas, tiled, true),
    normalMap: textureOf(normals(brush.relief.canvas, scale * COARSE, tiled), tiled, false),
    roughnessMap: rough,
    metalnessMap: rough,
    emissiveMap: lit ? textureOf(brush.glow.canvas, tiled, true) : blank(),
  };
}

export const discard = (cloth: Cloth) => Object.values(cloth).forEach((texture) => texture.dispose());

/** Um padrão que se repete, para cabo, coronha e guarda-mão. */
export const TILE = 8;
export function tile(paint: Paint, size: number) {
  const brush = createBrush(size, size);
  paint(brush);
  return weave(brush, size / TILE, true);
}

/** Folga entre as três faixas, para uma não vazar na outra de longe. */
const GAP = 4;

/** Onde cada faixa fica na folha, em pontos: um lado, o topo e o outro lado. */
export function layout({ x, y, z }: Bounds, width: number) {
  const scale = width / (x[1] - x[0]);
  const side = Math.round((y[1] - y[0]) * scale);
  const top = Math.round(z * 2 * scale);
  return { scale, side, top, first: GAP, middle: side + GAP * 3, last: side + top + GAP * 5, height: side * 2 + top + GAP * 6 };
}

/**
 * A folha de uma arma: o desenho nos dois lados e dobrando por cima, sem emenda.
 * Com `reads`, o outro lado é virado, para o texto não sair ao contrário.
 */
export function sheet(paint: Paint, bounds: Bounds, width: number, reads: boolean) {
  const { scale, side, top, first, middle, last, height } = layout(bounds, width);
  const [low, high] = bounds.band;
  const draw = (focus: number, turned = false) => {
    const panel = createBrush(width, Math.round((high - low) * scale), focus * width, turned);
    paint(panel);
    return panel;
  };
  const panel = draw(bounds.focus);
  // Por cima passa só o fundo do desenho: o motivo principal sairia cortado ao meio.
  const cover = draw(-3);
  // Virado, o motivo principal iria parar na outra ponta: este é pintado já contando com isso.
  const back = reads ? draw(1 - bounds.focus, true) : panel;
  const whole = createBrush(width, height);
  const start = (bounds.y[1] - high) * scale;
  for (const layer of ["color", "relief", "glow"] as const) {
    const to = whole[layer];
    const put = (from: Brush, y: number, tall: number, offset: number, flipX: boolean, flipY = false) => {
      to.save();
      to.beginPath();
      to.rect(0, y - GAP, width, tall + GAP * 2);
      to.clip();
      // Fora do corpo, o desenho continua espelhado: a emenda não aparece.
      for (let k = -Math.ceil((offset + GAP) / panel.h) - 1; k * panel.h + offset < tall + GAP; k++) {
        const turned = (k % 2 !== 0) !== flipY;
        to.save();
        to.translate(flipX ? width : 0, y + offset + (k + (turned ? 1 : 0)) * panel.h);
        to.scale(flipX ? -1 : 1, turned ? -1 : 1);
        to.drawImage(from[layer].canvas, 0, 0, width, panel.h);
        to.restore();
      }
      to.restore();
    };
    put(panel, first, side, start, false);
    put(back, last, side, start, reads);
    if (reads) put(cover, middle, top, (top - panel.h) / 2, false);
    else {
      put(cover, middle, top / 2, start, false);
      put(cover, middle + top / 2, top / 2, top / 2 - start - panel.h, false, true);
    }
  }
  return weave(whole, scale, false, panel.lit());
}
