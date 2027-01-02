import type { Spot } from "./flat";

type Dot = readonly [x: number, y: number];
export type Line = { ink: string; thick: number; dots: Dot[] };
/** As canetas do estojo. */
export const PENS = ["#1d1b22", "#e5352b", "#1f5fd6", "#12924f", "#f08a13"] as const;
export const THICK = 0.016;
const LONG = 1280;
type Look = { mat: string; grid: string };
const LOOKS: Record<"light" | "dark", Look> = { light: { mat: "#178a78", grid: "rgba(255,255,255,0.17)" }, dark: { mat: "#12323b", grid: "rgba(255,255,255,0.1)" } };

/** Uma mesa de corte com uma folha em cima: aqui se desenha, e aqui uma foto enviada descansa. */
export function createPad(aspect: number, tone: "light" | "dark", dock: number) {
  const [width, height] = aspect > 1 ? [LONG, Math.round(LONG / aspect)] : [Math.round(LONG * aspect), LONG];
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  const lines: Line[] = [];
  const room = { top: height * 0.1, low: height * (1 - Math.max(0.06, dock + 0.03)) };
  const ratio = aspect > 1 ? 1.36 : 0.82;
  const tall = Math.min(room.low - room.top, (width * 0.9) / ratio);
  const box = { w: tall * ratio, h: tall, x: (width - tall * ratio) / 2, y: room.top + (room.low - room.top - tall) / 2 };

  const table = () => {
    pen.fillStyle = LOOKS[tone].mat;
    pen.fillRect(0, 0, width, height);
    pen.strokeStyle = LOOKS[tone].grid;
    const step = LONG / 22;
    for (let at = step / 2, count = 0; at < LONG; at += step, count++) {
      pen.lineWidth = count % 5 ? 1.2 : 2.6;
      pen.beginPath();
      pen.moveTo(at, 0);
      pen.lineTo(at, height);
      pen.moveTo(0, at);
      pen.lineTo(width, at);
      pen.stroke();
    }
  };
  const page = () => {
    pen.save();
    pen.shadowColor = "rgba(0,0,0,0.35)";
    [pen.shadowBlur, pen.shadowOffsetY] = [26, 9];
    pen.fillStyle = "#fbf8f0";
    pen.fillRect(box.x, box.y, box.w, box.h);
    pen.restore();
  };
  const ink = ({ ink: colour, thick, dots }: Line, from = 0) => {
    const at = ([x, y]: Dot) => [box.x + x * box.h, box.y + y * box.h] as const;
    Object.assign(pen, { strokeStyle: colour, fillStyle: colour, lineCap: "round", lineJoin: "round", lineWidth: thick * box.h });
    pen.save();
    pen.beginPath();
    pen.rect(box.x, box.y, box.w, box.h);
    pen.clip();
    pen.beginPath();
    const [x, y] = at(dots[Math.max(0, from - 1)]);
    pen.moveTo(x, y);
    if (dots.length === 1) pen.lineTo(x + 0.1, y);
    for (let one = Math.max(1, from); one < dots.length; one++) pen.lineTo(...at(dots[one]));
    pen.stroke();
    pen.restore();
  };
  const redraw = () => (table(), page(), lines.forEach((line) => ink(line)));
  redraw();
  return {
    canvas,
    lines,
    ratio,
    /** De um ponto da tela, de 0 a 1, para a folha. Fora dela, nada. */
    spot(x: number, y: number): Dot | null {
      const [px, py] = [(x * width - box.x) / box.h, (y * height - box.y) / box.h];
      return px >= 0 && py >= 0 && px <= ratio && py <= 1 ? [px, py] : null;
    },
    begin: (line: Line) => (lines.push(line), ink(line)),
    extend(dot: Dot) {
      const line = lines.at(-1)!;
      line.dots.push(dot);
      ink(line, line.dots.length - 1);
    },
    undo: () => (lines.pop(), redraw()),
    clear: () => ((lines.length = 0), redraw()),
    /** Os cantos da folha, de 0 a 1 na tela. */
    corners: [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]].map(([x, y]): Spot => [x / width, y / height]),
    /** Uma foto enviada, inteira, no meio da mesa. Diz onde ela ficou. */
    lay(image: CanvasImageSource & { width: number; height: number }) {
      table();
      const fit = Math.min((width * 0.94) / image.width, (room.low - room.top) / image.height);
      const [w, h] = [image.width * fit, image.height * fit];
      const [x, y] = [(width - w) / 2, room.top + (room.low - room.top - h) / 2];
      pen.fillStyle = "#ffffff";
      pen.fillRect(x, y, w, h);
      pen.drawImage(image, x, y, w, h);
      return { x, y, w, h };
    },
  };
}
export type Pad = ReturnType<typeof createPad>;

/** O pedaço da imagem que cabe na tela, do tamanho pedido. É assim que a câmera aparece. */
export function frame(source: HTMLVideoElement | HTMLCanvasElement, aspect: number, long: number) {
  const [w, h] = source instanceof HTMLVideoElement ? [source.videoWidth, source.videoHeight] : [source.width, source.height];
  const [cw, ch] = w / h > aspect ? [h * aspect, h] : [w, w / aspect];
  const scale = Math.min(1, long / Math.max(cw, ch));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(16, Math.round(cw * scale)), height: Math.max(16, Math.round(ch * scale)) });
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.drawImage(source, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height);
  return canvas;
}
export const pixels = (canvas: HTMLCanvasElement) => {
  const { data, width, height } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
  return { data, width, height };
};

/** Uma linha que passa macia pelos pontos. */
function curve(points: readonly Dot[], each = 7): Dot[] {
  const out: Dot[] = [];
  for (let at = 0; at < points.length - 1; at++) {
    const [a, b, c, d] = [points[Math.max(0, at - 1)], points[at], points[at + 1], points[Math.min(points.length - 1, at + 2)]];
    for (let step = 0; step < each; step++) {
      const t = step / each;
      const mix = (side: 0 | 1) => 0.5 * (2 * b[side] + (c[side] - a[side]) * t + (2 * a[side] - 5 * b[side] + 4 * c[side] - d[side]) * t * t + (3 * b[side] - a[side] - 3 * c[side] + d[side]) * t ** 3);
      out.push([mix(0), mix(1)]);
    }
  }
  return [...out, points.at(-1)!];
}
const [BLACK, RED, BLUE, GREEN, ORANGE] = PENS;
const draw = (ink: string, ...points: Dot[]): Line => ({ ink, thick: THICK, dots: points.length > 2 ? curve(points) : points });
/** Os bichos que já vêm desenhados, para mostrar o que acontece. Em alturas de folha, com o meio em zero. */
export const SAMPLES: readonly (readonly Line[])[] = [
  [
    draw(ORANGE, [-0.3, 0.0], [-0.38, -0.12], [-0.42, -0.25], [-0.36, -0.28], [-0.32, -0.15], [-0.24, -0.07], [-0.05, -0.08], [0.12, -0.1], [0.16, -0.2], [0.15, -0.34], [0.22, -0.26], [0.3, -0.27], [0.37, -0.35], [0.38, -0.22], [0.43, -0.13], [0.4, -0.04], [0.31, 0.0], [0.26, 0.02], [0.27, 0.14], [0.27, 0.31], [0.19, 0.32], [0.18, 0.16], [0.14, 0.14], [0.13, 0.31], [0.06, 0.31], [0.06, 0.15], [-0.08, 0.15], [-0.09, 0.31], [-0.17, 0.31], [-0.17, 0.14], [-0.22, 0.13], [-0.22, 0.31], [-0.3, 0.3], [-0.31, 0.12], [-0.3, 0.0]),
    draw(BLACK, [0.24, -0.16], [0.245, -0.155]),
    draw(BLACK, [0.34, -0.16], [0.345, -0.155]),
    draw(BLACK, [0.25, -0.08], [0.29, -0.05], [0.32, -0.08], [0.35, -0.05], [0.38, -0.08]),
    draw(RED, [-0.18, -0.06], [-0.17, 0.02], [-0.19, 0.08]),
    draw(RED, [-0.06, -0.06], [-0.05, 0.03], [-0.07, 0.09]),
    draw(RED, [0.06, -0.07], [0.07, 0.02], [0.05, 0.09]),
  ],
  [
    draw(BLUE, [0.02, -0.02], [0.06, -0.16], [0.16, -0.24], [0.27, -0.2], [0.3, -0.1], [0.28, 0.04], [0.16, 0.14], [0.0, 0.16], [-0.14, 0.1], [-0.34, 0.14], [-0.3, 0.05], [-0.38, 0.0], [-0.2, -0.0], [-0.08, -0.02], [0.02, -0.02]),
    draw(RED, [0.1, 0.02], [0.02, -0.14], [-0.12, -0.3], [-0.24, -0.36], [-0.22, -0.24], [-0.24, -0.18], [-0.14, -0.1], [-0.06, 0.02], [0.04, 0.06], [0.1, 0.02]),
    draw(ORANGE, [0.3, -0.13], [0.42, -0.09], [0.3, -0.05]),
    draw(BLACK, [0.2, -0.12], [0.205, -0.115]),
    draw(BLACK, [0.02, 0.17], [0.01, 0.26], [-0.04, 0.27]),
    draw(BLACK, [0.1, 0.16], [0.1, 0.25], [0.05, 0.27]),
  ],
  [
    draw(GREEN, [0.38, -0.02], [0.3, -0.13], [0.16, -0.2], [0.0, -0.2], [-0.14, -0.12], [-0.22, -0.02], [-0.38, -0.18], [-0.36, 0.0], [-0.38, 0.18], [-0.22, 0.04], [-0.12, 0.13], [0.02, 0.19], [0.18, 0.17], [0.31, 0.09], [0.38, -0.02]),
    draw(ORANGE, [0.06, -0.2], [0.0, -0.32], [-0.12, -0.3], [-0.1, -0.16]),
    draw(ORANGE, [0.06, 0.02], [-0.04, 0.0], [-0.1, 0.08], [0.0, 0.1], [0.06, 0.02]),
    draw(BLACK, [0.25, -0.05], [0.255, -0.045]),
    draw(BLACK, [0.35, 0.03], [0.3, 0.05], [0.27, 0.04]),
    draw(BLUE, [0.15, -0.14], [0.11, 0.0], [0.15, 0.12]),
  ],
];
