import { CALM, SCENES, type Mood, type Scene } from "./mood";
import type { Papers, Tone } from "./wall";

export { CALM, SCENES, type Mood, type Scene };

/** A tela em medidas de quem desenha: largura, chão, altura inteira e o tamanho de um bicho. */
export type Frame = { width: number; height: number; ground: number; scale: number };
type Paint = CanvasRenderingContext2D;

type Look = { tone: Tone; papers: Papers };
export const LOOKS: Record<Scene, Record<"light" | "dark", Look>> = {
  forest: {
    light: { tone: { glow: "#fff4cf", wall: "#f2cf86", edge: "#b9873f", shelf: "#7c4a22", rim: "#e6ae62" }, papers: { far: "#c9bd7c", mid: "#76754a", front: "#54502f", cast: "#1d150c" } },
    dark: { tone: { glow: "#ffcf73", wall: "#a8671d", edge: "#1e1206", shelf: "#2c1708", rim: "#c77f2c" }, papers: { far: "#8d8b4b", mid: "#454a28", front: "#272a16", cast: "#0b0703" } },
  },
  sea: {
    light: { tone: { glow: "#fff3da", wall: "#f6cb9e", edge: "#c17f62", shelf: "#875036", rim: "#efb183" }, papers: { far: "#d9a896", mid: "#8c8f93", front: "#5c6a74", cast: "#1c1416" } },
    dark: { tone: { glow: "#ffc885", wall: "#a5512f", edge: "#1c0d12", shelf: "#2b1210", rim: "#cc7240" }, papers: { far: "#94646a", mid: "#45576a", front: "#24303f", cast: "#0a0507" } },
  },
  roofs: {
    light: { tone: { glow: "#fff1dc", wall: "#f3c6a0", edge: "#b0787c", shelf: "#74443e", rim: "#e3a57c" }, papers: { far: "#caa0a6", mid: "#7c6678", front: "#584a60", cast: "#1a1218" } },
    dark: { tone: { glow: "#ffc27e", wall: "#98462f", edge: "#170b18", shelf: "#27100f", rim: "#c46a3d" }, papers: { far: "#80586c", mid: "#433352", front: "#241b33", cast: "#090510" } },
  },
};

/** Os lugares que a história usa, em pixels. */
export const placesOf = ({ width, ground, scale }: Frame) => ({
  nest: { x: width - Math.min(width * 0.2, scale * 190), y: ground * 0.4 },
  moon: { x: width * 0.5 + Math.min(width * 0.2, scale * 190), y: ground * 0.19, size: Math.min(ground * 0.085, scale * 44) },
  lighthouse: { x: Math.min(width * 0.17, scale * 150), y: ground * 0.36 },
  shore: width - Math.min(width * 0.27, scale * 250),
  chimney: { x: Math.min(width * 0.19, scale * 165), y: ground * 0.52 },
});

const blob = (paint: Paint, x: number, y: number, rx: number, ry: number, turn = 0) => {
  paint.beginPath();
  paint.ellipse(x, y, rx, ry, turn, 0, 7);
  paint.fill();
};
const shape = (paint: Paint, draw: () => void) => {
  paint.beginPath();
  draw();
  paint.fill();
};
const cut = (paint: Paint, draw: () => void) => {
  paint.save();
  paint.globalCompositeOperation = "destination-out";
  draw();
  paint.restore();
};
/** Sorteio que se repete: o cenário é o mesmo cada vez que é redesenhado. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Um ramo que se divide, com folhas no fim. */
function branch(paint: Paint, random: () => number, x: number, y: number, turn: number, long: number, wide: number, leaf: number, left: number) {
  const bend = (random() - 0.5) * 0.5;
  const [mx, my] = [x + Math.sin(turn) * long * 0.5, y - Math.cos(turn) * long * 0.5];
  const [ex, ey] = [mx + Math.sin(turn + bend) * long * 0.5, my - Math.cos(turn + bend) * long * 0.5];
  paint.lineWidth = wide;
  paint.beginPath();
  paint.moveTo(x, y);
  paint.quadraticCurveTo(mx, my, ex, ey);
  paint.stroke();
  if (left <= 1)
    for (let at = 0; at < 5; at++) {
      const part = 0.25 + at * 0.19;
      const side = at % 2 ? 1 : -1;
      blob(paint, x + (ex - x) * part + Math.cos(turn) * side * leaf * 0.8, y + (ey - y) * part + Math.sin(turn) * side * leaf * 0.8, leaf * 0.48, leaf * (0.95 + random() * 0.3), turn + side * 0.9);
    }
  if (left <= 0) return void blob(paint, ex, ey, leaf * 0.5, leaf, turn + bend);
  for (const side of [-1, 1]) branch(paint, random, ex, ey, turn + bend + side * (0.35 + random() * 0.35), long * (0.68 + random() * 0.16), wide * 0.62, leaf, left - 1);
}
function tree(paint: Paint, x: number, ground: number, tall: number, lean: number, seed: number, leaf: number, limbs: readonly (readonly [height: number, turn: number, long: number])[]) {
  const random = dice(seed);
  const wide = tall * 0.085;
  shape(paint, () => {
    paint.moveTo(x - wide * 1.7, ground + 2);
    paint.bezierCurveTo(x - wide * 0.7, ground - wide, x - wide * 0.6 + lean * 0.3, ground - tall * 0.5, x - wide * 0.34 + lean, ground - tall);
    paint.lineTo(x + wide * 0.34 + lean, ground - tall);
    paint.bezierCurveTo(x + wide * 0.6 + lean * 0.3, ground - tall * 0.5, x + wide * 0.75, ground - wide, x + wide * 1.9, ground + 2);
  });
  cut(paint, () => blob(paint, x + lean * 0.42, ground - tall * 0.5, wide * 0.2, wide * 0.34));
  branch(paint, random, x + lean, ground - tall * 0.97, 0.05, tall * 0.34, wide * 0.55, leaf, 3);
  for (const [height, turn, long] of limbs) branch(paint, random, x + lean * height, ground - tall * height, turn, tall * long, wide * 0.5, leaf, 2);
}
const pine = (paint: Paint, x: number, ground: number, tall: number) =>
  shape(paint, () => {
    paint.moveTo(x, ground - tall);
    for (const [part, out, inn] of [[0.3, 0.14, 0.07], [0.55, 0.2, 0.1], [0.8, 0.26, 0.04]]) {
      paint.lineTo(x + tall * out, ground - tall * (1 - part));
      paint.lineTo(x + tall * inn, ground - tall * (1 - part) - tall * 0.03);
    }
    paint.lineTo(x + tall * 0.035, ground + 2);
    paint.lineTo(x - tall * 0.035, ground + 2);
    for (const [part, out, inn] of [[0.8, 0.26, 0.04], [0.55, 0.2, 0.1], [0.3, 0.14, 0.07]]) {
      paint.lineTo(x - tall * inn, ground - tall * (1 - part) - tall * 0.03);
      paint.lineTo(x - tall * out, ground - tall * (1 - part));
    }
  });
const fern = (paint: Paint, x: number, y: number, long: number, turn: number, bend: number) => {
  let [px, py, way] = [x, y, turn];
  for (let at = 0; at < 15; at++) {
    const part = at / 15;
    way += bend / 15;
    const step = long / 15;
    for (const side of [-1, 1]) blob(paint, px + Math.cos(way) * side * long * 0.13 * (1 - part), py + Math.sin(way) * side * long * 0.13 * (1 - part), long * 0.15 * (1.08 - part), long * 0.028, way + side * 0.45);
    paint.lineWidth = long * 0.018;
    paint.beginPath();
    paint.moveTo(px, py);
    px += Math.sin(way) * step;
    py -= Math.cos(way) * step;
    paint.lineTo(px, py);
    paint.stroke();
  }
};
/** As janelas de um prédio, acesas uma de cada vez. */
type Pane = { x: number; y: number; w: number; h: number; order: number };
const panesOf = (x: number, y: number, w: number, h: number, size: number, random: () => number): Pane[] => {
  const [columns, rows] = [Math.max(1, Math.floor(w / (size * 2.1))), Math.max(1, Math.floor(h / (size * 2.6)))];
  return Array.from({ length: columns * rows }, (_, at) => ({ x: x + (w / columns) * ((at % columns) + 0.5) - size / 2, y: y + (h / rows) * (Math.floor(at / columns) + 0.5) - size * 0.7, w: size, h: size * 1.4, order: random() })).filter(() => random() < 0.8);
};
const skyline = (frame: Frame) => {
  const { width, ground, scale } = frame;
  const random = dice(4242);
  // Atrás das casas da frente não se acende nada: a luz vazaria pelo papel.
  const near = houses(frame);
  const hidden = ({ x }: Pane) => near.some((house) => x > house.x - scale * 8 && x < house.x + house.w + scale * 4);
  const list: { x: number; w: number; h: number; top: number; panes: Pane[] }[] = [];
  for (let x = -10; x < width; ) {
    const w = scale * (38 + random() * 46);
    const middle = Math.abs((x + w / 2) / width - 0.5) * 2;
    const h = ground * (0.17 + random() * 0.17 + middle * 0.14);
    list.push({ x, w, h, top: Math.floor(random() * 4), panes: panesOf(x + w * 0.12, ground - h + scale * 7, w * 0.76, h - scale * 16, scale * 5, random).filter((pane) => !hidden(pane)) });
    x += w + scale * random() * 5;
  }
  return list;
};
const houses = ({ width, ground, scale }: Frame) => {
  const random = dice(99);
  const wide = Math.min(width * 0.3, scale * 250);
  const left = { x: -scale * 30, w: wide, h: ground * 0.3, peak: ground * 0.2 };
  const right = { x: width - wide * 0.86, w: wide + scale * 30, h: ground * 0.24, peak: ground * 0.24 };
  return [left, right].map((house) => ({ ...house, panes: panesOf(house.x + house.w * 0.16, ground - house.h + scale * 6, house.w * 0.68, house.h * 0.72, scale * 15, random).map((pane) => ({ ...pane, order: pane.order * 0.5 })) }));
};
/** Todas as janelas da cidade que já se acenderam. */
export const litPanes = (frame: Frame, part: number) => ({ far: skyline(frame).flatMap(({ panes }) => panes).filter(({ order }) => order < part), mid: houses(frame).flatMap(({ panes }) => panes).filter(({ order }) => order < part) });

type Draw = (paint: Paint, frame: Frame, mood: Mood) => void;
const DRAW: Record<Scene, { far: Draw; mid: Draw; front: Draw }> = {
  forest: {
    far(paint, { width, ground, scale }) {
      shape(paint, () => {
        paint.moveTo(0, ground + 2);
        paint.lineTo(0, ground * 0.74);
        paint.bezierCurveTo(width * 0.2, ground * 0.62, width * 0.34, ground * 0.86, width * 0.52, ground * 0.83);
        paint.bezierCurveTo(width * 0.7, ground * 0.8, width * 0.82, ground * 0.64, width, ground * 0.7);
        paint.lineTo(width, ground + 2);
      });
      const random = dice(77);
      for (let x = -10; x < width + 20; x += scale * (17 + random() * 30)) {
        const middle = Math.abs(x / width - 0.5) * 2;
        pine(paint, x, ground * (0.9 - middle * 0.13), ground * (0.1 + random() * 0.14 + middle * 0.2));
      }
    },
    mid(paint, frame, { bloom }) {
      const { width, ground, scale } = frame;
      const { nest } = placesOf(frame);
      const leaf = Math.max(4.5, scale * 7.5);
      tree(paint, Math.min(width * 0.07, scale * 70), ground, ground * 0.62, scale * 12, 31, leaf, [[0.62, 0.95, 0.3], [0.8, -0.7, 0.34], [0.86, 0.75, 0.26]]);
      const x = width - Math.min(width * 0.05, scale * 46);
      tree(paint, x, ground, ground * 0.68, -scale * 10, 57, leaf, [[0.78, 0.6, 0.3], [0.9, -0.55, 0.3]]);
      // O galho do ninho sai do tronco e vem para dentro da cena.
      paint.lineWidth = ground * 0.022;
      paint.beginPath();
      paint.moveTo(x - scale * 4, ground * 0.52);
      paint.quadraticCurveTo(nest.x + scale * 46, nest.y + scale * 34, nest.x - scale * 34, nest.y + scale * 16);
      paint.stroke();
      const random = dice(8);
      branch(paint, random, nest.x - scale * 30, nest.y + scale * 17, -1.25, scale * 34, scale * 4, leaf * 0.85, 1);
      shape(paint, () => {
        paint.moveTo(nest.x - scale * 31, nest.y - scale * 2);
        paint.quadraticCurveTo(nest.x, nest.y + scale * 38, nest.x + scale * 31, nest.y - scale * 2);
        paint.quadraticCurveTo(nest.x, nest.y + scale * 9, nest.x - scale * 31, nest.y - scale * 2);
      });
      paint.lineWidth = scale * 2;
      for (let at = 0; at < 11; at++) {
        const turn = (at / 10 - 0.5) * 2.6;
        paint.beginPath();
        paint.moveTo(nest.x + turn * scale * 15, nest.y + scale * 12);
        paint.lineTo(nest.x + turn * scale * (24 + random() * 8), nest.y - scale * (1 + random() * 8));
        paint.stroke();
      }
      // Moitas e capim no pé das árvores.
      for (const [px, size] of [[0.02, 1], [0.15, 0.55], [0.86, 0.6], [0.99, 1.1]]) for (let at = 0; at < 5; at++) blob(paint, width * px + (at - 2) * scale * 17 * size, ground - scale * 9 * size, scale * 17 * size, scale * (19 + (at % 2) * 9) * size);
      paint.lineWidth = scale * 1.7;
      for (let at = 0; at < width / (scale * 7); at++) {
        const gx = at * scale * 7 + random() * scale * 5;
        const edge = Math.abs(gx / width - 0.5) * 2;
        const tall = scale * (3 + random() * 9 * (0.3 + edge));
        paint.beginPath();
        paint.moveTo(gx, ground + 1);
        paint.quadraticCurveTo(gx, ground - tall * 0.6, gx + (random() - 0.5) * tall, ground - tall);
        paint.stroke();
      }
      // Depois da chuva nascem cogumelos e flores.
      const grown = dice(404);
      for (let at = 0; at < 13; at++) {
        const [mx, size, kind, when] = [width * (0.06 + grown() * 0.88), scale * (0.6 + grown() * 0.75), grown(), grown() * 0.6];
        const up = Math.min(1, Math.max(0, (bloom - when) / 0.4));
        if (!up) continue;
        const tall = (kind < 0.55 ? 25 : 34) * size * up;
        paint.lineWidth = (kind < 0.55 ? 6 : 2.2) * size * up;
        paint.beginPath();
        paint.moveTo(mx, ground + 1);
        paint.quadraticCurveTo(mx + size * 3, ground - tall * 0.5, mx, ground - tall);
        paint.stroke();
        if (kind < 0.55) {
          shape(paint, () => {
            paint.moveTo(mx - 18 * size * up, ground - tall * 0.86);
            paint.bezierCurveTo(mx - 15 * size * up, ground - tall * 1.75, mx + 15 * size * up, ground - tall * 1.75, mx + 18 * size * up, ground - tall * 0.86);
            paint.quadraticCurveTo(mx, ground - tall * 1.08, mx - 18 * size * up, ground - tall * 0.86);
          });
          cut(paint, () => [-7, 2, 9].forEach((dot, which) => blob(paint, mx + dot * size * up, ground - tall * (1.2 + (which % 2) * 0.16), 2.4 * size * up, 1.9 * size * up)));
        } else {
          for (let petal = 0; petal < 6; petal++) blob(paint, mx + Math.sin(petal * 1.047) * 6.5 * size * up, ground - tall - Math.cos(petal * 1.047) * 6.5 * size * up, 3.6 * size * up, 6 * size * up, petal * 1.047);
          cut(paint, () => blob(paint, mx, ground - tall, 2.6 * size * up, 2.6 * size * up));
        }
      }
    },
    front(paint, { width, height, ground, scale }) {
      const big = Math.min(ground * 0.52, width * 0.42);
      fern(paint, -big * 0.05, height * 1.02, big * 1.15, 0.32, 0.75);
      fern(paint, big * 0.16, height * 1.05, big * 0.9, 0.05, 0.9);
      fern(paint, width + big * 0.04, height * 1.02, big * 1.1, -0.3, -0.8);
      fern(paint, width - big * 0.2, height * 1.06, big * 0.8, -0.02, -1);
      const random = dice(12);
      for (const [x, turn, long] of [[-0.02, 2.2, 0.34], [0.14, 2.75, 0.2], [1.02, -2.15, 0.36], [0.85, -2.8, 0.22]]) branch(paint, random, width * x, -scale * 8, turn, ground * long, scale * 8, scale * 15, 2);
    },
  },
  sea: {
    far(paint, frame) {
      const { width, ground, scale } = frame;
      const { lighthouse } = placesOf(frame);
      // O horizonte, a ilha e o farol.
      paint.fillRect(0, ground * 0.845, width, ground * 0.16);
      shape(paint, () => {
        paint.moveTo(-10, ground * 0.86);
        paint.bezierCurveTo(lighthouse.x * 0.3, ground * 0.66, lighthouse.x * 1.3, ground * 0.64, lighthouse.x + scale * 130, ground * 0.86);
      });
      const [x, top, low] = [lighthouse.x, lighthouse.y, ground * 0.74];
      shape(paint, () => {
        paint.moveTo(x - scale * 21, low);
        paint.lineTo(x - scale * 12, top + scale * 20);
        paint.lineTo(x + scale * 12, top + scale * 20);
        paint.lineTo(x + scale * 21, low);
      });
      paint.fillRect(x - scale * 18, top + scale * 14, scale * 36, scale * 6);
      paint.fillRect(x - scale * 11, top - scale * 10, scale * 22, scale * 26);
      shape(paint, () => {
        paint.moveTo(x - scale * 15, top - scale * 9);
        paint.quadraticCurveTo(x, top - scale * 32, x + scale * 15, top - scale * 9);
      });
      cut(paint, () => {
        paint.fillRect(x - scale * 7.5, top - scale * 6, scale * 15, scale * 17);
        for (const part of [0.22, 0.56]) {
          const y = top + scale * 20 + (low - top - scale * 20) * part;
          paint.fillRect(x - scale * 21, y, scale * 42, (low - top) * 0.13);
        }
      });
      // Um barco longe, que não tem pressa.
      const bx = width * 0.56;
      const by = ground * 0.85;
      shape(paint, () => {
        paint.moveTo(bx - scale * 24, by - scale * 8);
        paint.lineTo(bx + scale * 26, by - scale * 8);
        paint.lineTo(bx + scale * 17, by + 2);
        paint.lineTo(bx - scale * 17, by + 2);
      });
      shape(paint, () => {
        paint.moveTo(bx - scale * 1, by - scale * 11);
        paint.lineTo(bx - scale * 1, by - scale * 62);
        paint.quadraticCurveTo(bx + scale * 25, by - scale * 32, bx + scale * 21, by - scale * 11);
      });
      shape(paint, () => {
        paint.moveTo(bx - scale * 4, by - scale * 11);
        paint.lineTo(bx - scale * 4, by - scale * 52);
        paint.lineTo(bx - scale * 20, by - scale * 11);
      });
    },
    mid(paint, frame, { bloom }) {
      const { width, ground, scale } = frame;
      const { shore } = placesOf(frame);
      // A areia desce para o mar, com capim de duna e o resto de uma cerca.
      shape(paint, () => {
        paint.moveTo(0, ground + 2);
        paint.lineTo(0, ground - scale * 64);
        paint.bezierCurveTo(width * 0.1, ground - scale * 62, width * 0.16, ground - scale * 12, width * 0.34, ground - scale * 7);
        paint.bezierCurveTo(width * 0.5, ground - scale * 4, shore - scale * 30, ground - scale * 4, shore, ground + 2);
      });
      const random = dice(61);
      paint.lineWidth = scale * 2;
      for (let at = 0; at < 34; at++) {
        const gx = random() ** 1.6 * width * 0.19;
        const base = ground - scale * (58 * Math.max(0, 1 - gx / (width * 0.19)) ** 0.8 + 4);
        const tall = scale * (16 + random() * 34);
        paint.beginPath();
        paint.moveTo(gx, base + scale * 5);
        paint.quadraticCurveTo(gx + tall * 0.1, base - tall * 0.7, gx + tall * (0.25 + random() * 0.4), base - tall);
        paint.stroke();
      }
      for (const [part, lean] of [[0.215, -0.06], [0.262, 0.05], [0.305, 0.1]]) {
        paint.save();
        paint.translate(width * part, ground);
        paint.rotate(lean);
        paint.fillRect(-scale * 3.5, -scale * 46, scale * 7, scale * 48);
        paint.restore();
      }
      paint.lineWidth = scale * 2.2;
      paint.beginPath();
      paint.moveTo(width * 0.215, ground - scale * 36);
      paint.quadraticCurveTo(width * 0.24, ground - scale * 22, width * 0.262, ground - scale * 37);
      paint.quadraticCurveTo(width * 0.285, ground - scale * 20, width * 0.305, ground - scale * 34);
      paint.stroke();
      // Conchas e estrelas que a maré deixa.
      const left = dice(21);
      for (let at = 0; at < 9; at++) {
        const [sx, size, when] = [width * (0.3 + left() * 0.4), scale * (0.7 + left() * 0.6), left() * 0.6];
        const up = Math.min(1, Math.max(0, (bloom - when) / 0.4));
        if (!up) continue;
        if (at % 2)
          shape(paint, () => {
            for (let arm = 0; arm < 10; arm++) {
              const far = (arm % 2 ? 6 : 15) * size * up;
              paint.lineTo(sx + Math.sin(arm * 0.628) * far, ground - 9 * size - Math.cos(arm * 0.628) * far);
            }
          });
        else {
          shape(paint, () => paint.arc(sx, ground, 13 * size * up, Math.PI, 0));
          cut(paint, () => {
            paint.lineWidth = 1.5 * size;
            for (const turn of [-0.8, -0.27, 0.27, 0.8]) {
              paint.beginPath();
              paint.moveTo(sx, ground);
              paint.lineTo(sx + Math.sin(turn) * 11 * size * up, ground - Math.cos(turn) * 11 * size * up);
              paint.stroke();
            }
          });
        }
      }
    },
    front(paint, { width, height, ground, scale }) {
      // Folhas de coqueiro em cima e uma corda de barco embaixo.
      const big = Math.min(ground * 0.6, width * 0.5);
      for (const [turn, bend, long] of [[1.15, 0.95, 1], [1.7, 0.7, 0.86], [2.35, 0.5, 0.62]]) {
        let [x, y, way] = [-scale * 20, -scale * 14, turn];
        for (let at = 0; at < 20; at++) {
          way += bend / 20;
          const step = (big * long) / 20;
          for (const side of [0, 1]) blob(paint, x + Math.sin(way + 0.85 * (side ? 1 : -1)) * big * 0.085, y - Math.cos(way + 0.85 * (side ? 1 : -1)) * big * 0.085, big * 0.016, big * 0.1 * (1.15 - at / 20), way + 0.85 * (side ? 1 : -1));
          x += Math.sin(way) * step;
          y -= Math.cos(way) * step;
        }
      }
      shape(paint, () => {
        paint.moveTo(width * 1.02, height * 1.02);
        paint.lineTo(width * 1.02, ground + (height - ground) * 0.06);
        paint.bezierCurveTo(width * 0.93, ground + (height - ground) * 0.2, width * 0.86, ground + (height - ground) * 0.55, width * 0.82, height * 1.02);
      });
      paint.lineWidth = scale * 9;
      paint.beginPath();
      paint.moveTo(-10, ground + (height - ground) * 0.5);
      paint.quadraticCurveTo(width * 0.08, height * 1.02, width * 0.2, height * 1.04);
      paint.stroke();
    },
  },
  roofs: {
    far(paint, frame, { windows }) {
      const { ground, scale } = frame;
      for (const { x, w, h, top } of skyline(frame)) {
        paint.fillRect(x, ground - h, w, h + 2);
        if (top === 0)
          shape(paint, () => {
            paint.moveTo(x - scale * 3, ground - h);
            paint.lineTo(x + w / 2, ground - h - scale * 22);
            paint.lineTo(x + w + scale * 3, ground - h);
          });
        if (top === 1) {
          paint.fillRect(x + w * 0.3, ground - h - scale * 20, w * 0.36, scale * 15);
          for (const leg of [0.34, 0.58]) paint.fillRect(x + w * leg, ground - h - scale * 7, scale * 2, scale * 8);
        }
        if (top === 2) {
          paint.fillRect(x + w * 0.5, ground - h - scale * 32, scale * 1.8, scale * 33);
          for (const [up, half] of [[30, 9], [24, 7], [18, 5]]) paint.fillRect(x + w * 0.5 - scale * half, ground - h - scale * up, scale * half * 2, scale * 1.5);
        }
      }
      cut(paint, () => litPanes(frame, windows).far.forEach(({ x, y, w, h }) => paint.fillRect(x, y, w, h)));
    },
    mid(paint, frame, { windows, bloom }) {
      const { width, ground, scale } = frame;
      const { chimney } = placesOf(frame);
      houses(frame).forEach(({ x, w, h, peak }, which) => {
        paint.fillRect(x + w * 0.06, ground - h, w * 0.88, h + 2);
        shape(paint, () => {
          paint.moveTo(x - scale * 6, ground - h + scale * 3);
          paint.quadraticCurveTo(x + w * 0.28, ground - h - peak * 0.4, x + w * 0.5, ground - h - peak);
          paint.quadraticCurveTo(x + w * 0.72, ground - h - peak * 0.4, x + w + scale * 6, ground - h + scale * 3);
        });
        // As telhas, em fileiras de luz.
        cut(paint, () => {
          paint.lineWidth = scale * 1.2;
          for (let row = 1; row < 6; row++) {
            const part = row / 6;
            const half = w * 0.5 * part * 0.94;
            const y = ground - h - peak * (1 - part) ** 1.15;
            paint.beginPath();
            for (let tile = -half; tile < half - scale * 11; tile += scale * 12) paint.arc(x + w * 0.5 + tile + scale * 6, y, scale * 5.4, Math.PI * 0.95, Math.PI * 0.05, true);
            paint.stroke();
          }
        });
        if (which) {
          const ax = x + w * 0.42;
          const ay = ground - h - peak * 0.86;
          paint.fillRect(ax, ay - scale * 78, scale * 3, scale * 84);
          for (const [up, half] of [[76, 30], [64, 24], [52, 18], [40, 12]]) paint.fillRect(ax - scale * half + scale * 1.5, ay - scale * up, scale * half * 2, scale * 2.4);
        } else {
          paint.fillRect(chimney.x - scale * 17, chimney.y, scale * 34, ground - h - chimney.y + scale * 20);
          paint.fillRect(chimney.x - scale * 21, chimney.y - scale * 7, scale * 42, scale * 9);
          for (const side of [-9, 9]) paint.fillRect(chimney.x + scale * side - scale * 5, chimney.y - scale * 17, scale * 10, scale * 11);
        }
      });
      cut(paint, () =>
        litPanes(frame, windows).mid.forEach(({ x, y, w, h }) => {
          const gap = scale * 1.1;
          for (const [column, row] of [[0, 0], [1, 0], [0, 1], [1, 1]]) paint.fillRect(x + column * (w / 2) + gap, y + row * (h / 2) + gap, w / 2 - gap * 1.6, h / 2 - gap * 1.6);
        }),
      );
      // A cumeeira onde os bichos andam.
      for (let x = -scale * 4; x < width; x += scale * 21) shape(paint, () => paint.ellipse(x + scale * 10.5, ground + 1, scale * 12, scale * 7.5, 0, Math.PI, 0));
      // Vasos que florescem na beirada.
      const random = dice(333);
      for (let at = 0; at < 5; at++) {
        const px = width * [0.3, 0.41, 0.56, 0.66, 0.73][at];
        const up = Math.min(1, Math.max(0, (bloom - at * 0.13) / 0.4));
        if (!up) continue;
        shape(paint, () => {
          paint.moveTo(px - scale * 11, ground - scale * 23 * up);
          paint.lineTo(px + scale * 11, ground - scale * 23 * up);
          paint.lineTo(px + scale * 8, ground);
          paint.lineTo(px - scale * 8, ground);
        });
        for (let stem = -1; stem <= 1; stem++) branch(paint, random, px, ground - scale * 22 * up, stem * 0.5, scale * 24 * up, scale * 2, scale * 5 * up, 0);
      }
    },
    front(paint, { width, height, ground, scale }) {
      // O varal passa bem na frente da vela.
      const y = ground * 0.055;
      paint.lineWidth = scale * 3;
      paint.beginPath();
      paint.moveTo(-10, y);
      paint.quadraticCurveTo(width * 0.5, y + ground * 0.07, width + 10, y * 0.6);
      paint.stroke();
      const line = (part: number) => y + ground * 0.035 * 4 * part * (1 - part);
      const size = Math.min(scale * 62, width * 0.13);
      const hang = (part: number, draw: () => void) => {
        paint.save();
        paint.translate(width * part, line(part));
        draw();
        paint.restore();
      };
      hang(0.07, () => {
        shape(paint, () => [[-0.5, 0], [0.5, 0], [0.85, 0.45], [0.58, 0.58], [0.45, 0.42], [0.45, 1.25], [-0.45, 1.25], [-0.45, 0.42], [-0.58, 0.58], [-0.85, 0.45]].forEach(([px, py]) => paint.lineTo(px * size, py * size)));
      });
      hang(0.2, () => shape(paint, () => [[-0.3, 0], [0.16, 0], [0.16, 0.75], [0.5, 0.95], [0.4, 1.15], [-0.1, 1.02], [-0.3, 0.85]].forEach(([px, py]) => paint.lineTo(px * size * 0.72, py * size * 0.72))));
      hang(0.9, () => shape(paint, () => {
        paint.moveTo(-0.7 * size, 0);
        paint.lineTo(0.8 * size, 0);
        paint.quadraticCurveTo(0.7 * size, 0.7 * size, 0.85 * size, 1.5 * size);
        paint.quadraticCurveTo(0, 1.35 * size, -0.75 * size, 1.5 * size);
      }));
      // E um vaso na janela de quem olha.
      const px = width * 0.985;
      shape(paint, () => {
        paint.moveTo(px - scale * 48, height - (height - ground) * 0.42);
        paint.lineTo(px + scale * 60, height - (height - ground) * 0.42);
        paint.lineTo(px + scale * 40, height + 4);
        paint.lineTo(px - scale * 34, height + 4);
      });
      const random = dice(5);
      for (const turn of [-0.75, -0.35, 0.1]) branch(paint, random, px - scale * 4, height - (height - ground) * 0.44, turn, scale * 74, scale * 5, scale * 13, 1);
    },
  },
};

export function drawSet(paint: Paint, scene: Scene, layer: "far" | "mid" | "front", frame: Frame, mood: Mood) {
  paint.fillStyle = paint.strokeStyle = "#000";
  paint.lineCap = paint.lineJoin = "round";
  DRAW[scene][layer](paint, frame, mood);
}

/** O mar em primeiro plano: duas fileiras de ondas de papel, que correm para lados contrários. */
export function drawWaves(paint: Paint, frame: Frame, { tide }: Mood, time: number) {
  const { width, ground, scale } = frame;
  const { shore } = placesOf(frame);
  const size = scale * 46;
  for (const [row, alpha] of [[0, 0.5], [1, 0.62]] as const) {
    const high = scale * (20 + tide * 46) * (row ? 0.72 : 1);
    const start = shore - tide * scale * 130 + row * scale * 26;
    const slide = (time * scale * 13 * (row ? 1 : -0.7)) % size;
    paint.globalAlpha = alpha;
    paint.beginPath();
    paint.moveTo(start - size, ground + 2);
    const crest = (x: number) => {
      const into = Math.min(1, Math.max(0, (x - start + size * 0.6) / (size * 2.6)));
      return ground + 2 - high * into * into * (3 - 2 * into) - Math.sin(time * 0.9 + row * 2 + x * 0.006) * scale * 4 * into;
    };
    for (let x = start - size * 2 + slide; x < width + size; x += size) {
      if (x + size < start - size) continue;
      // Cada onda é uma vírgula: sobe devagar e enrola na ponta.
      paint.lineTo(x, crest(x));
      paint.bezierCurveTo(x + size * 0.34, crest(x) - scale * 3, x + size * 0.56, crest(x + size) - scale * 15, x + size * 0.86, crest(x + size) - scale * 13);
      paint.bezierCurveTo(x + size * 0.72, crest(x + size) - scale * 7, x + size * 0.78, crest(x + size), x + size, crest(x + size));
    }
    paint.lineTo(width + size, ground + 2);
    paint.fill();
  }
  paint.globalAlpha = 1;
}

/** Um clarão redondo, somado à parede. */
export const shine = (paint: Paint, x: number, y: number, size: number, rgb: string, part: number) => {
  const pool = paint.createRadialGradient(x, y, 0, x, y, size);
  pool.addColorStop(0, `rgb(${rgb} / ${part})`);
  pool.addColorStop(0.45, `rgb(${rgb} / ${part * 0.32})`);
  pool.addColorStop(1, `rgb(${rgb} / 0)`);
  paint.fillStyle = pool;
  paint.fillRect(x - size, y - size, size * 2, size * 2);
};
const CRATERS = [[-0.36, -0.28, 0.2], [0.24, -0.42, 0.13], [0.34, 0.16, 0.24], [-0.22, 0.38, 0.16], [0.02, 0.02, 0.09]] as const;
/** A lua é um furo no papel, com a luz do lado de trás. */
export function drawMoon(paint: Paint, x: number, y: number, size: number, part: number, turn = 0) {
  shine(paint, x, y, size * 3.6, "255 226 170", part * 0.42);
  paint.fillStyle = `rgb(255 241 208 / ${part * 0.94})`;
  blob(paint, x, y, size, size);
  paint.save();
  paint.translate(x, y);
  paint.rotate(turn);
  paint.globalCompositeOperation = "destination-out";
  paint.fillStyle = "rgb(0 0 0 / 0.5)";
  for (const [cx, cy, r] of CRATERS) blob(paint, cx * size, cy * size, r * size, r * size);
  paint.restore();
}
/** As manchas da lua, riscadas na parede: no claro, só a luz dela não as mostraria. */
export function drawCraters(paint: Paint, x: number, y: number, size: number, part: number, turn = 0) {
  paint.save();
  paint.translate(x, y);
  paint.rotate(turn);
  paint.globalAlpha = part * 0.34;
  for (const [cx, cy, r] of CRATERS) blob(paint, cx * size, cy * size, r * size, r * size);
  paint.restore();
}
/** Tudo que tem luz própria no cenário. */
export function drawLights(paint: Paint, scene: Scene, frame: Frame, mood: Mood, time: number, still: boolean) {
  const { width, ground, scale } = frame;
  const { moon, lighthouse } = placesOf(frame);
  if (mood.moon > 0.01) drawMoon(paint, moon.x, moon.y + (1 - mood.moon) * ground * 0.55, moon.size, Math.min(1, mood.moon * 1.6));
  if (mood.sparks > 0.01) {
    const random = dice(scene === "forest" ? 17 : 23);
    const count = Math.round(mood.sparks * (scene === "forest" ? 26 : 44));
    for (let at = 0; at < count; at++) {
      const [px, py, phase, size] = [random(), random(), random() * 7, random()];
      const tick = still ? 0.7 : 0.5 + 0.5 * Math.sin(time * (0.5 + size * 0.7) + phase);
      if (scene === "forest") {
        const drift = still ? 0 : 1;
        shine(paint, width * (0.06 + px * 0.88) + Math.sin(time * 0.31 + phase) * scale * 34 * drift, ground * (0.34 + py * 0.58) + Math.cos(time * 0.43 + phase * 2) * scale * 20 * drift, scale * (7 + size * 5), "255 224 120", tick * 0.85);
      } else shine(paint, width * px, ground * 0.62 * py ** 1.2, scale * (2.4 + size * 3.4), "255 236 205", 0.35 + tick * 0.4);
    }
  }
  if (scene === "sea" && mood.lamp > 0.01) {
    shine(paint, lighthouse.x, lighthouse.y + scale * 3, scale * 46, "255 222 150", mood.lamp * 0.9);
    // O facho gira: aparece, cresce para cá e some do outro lado.
    const spin = still ? 0.5 : time * 0.5;
    for (const way of [0, Math.PI]) {
      const look = Math.cos(spin + way);
      const long = Math.sin(spin + way) * width * 0.95;
      if (Math.abs(long) < 8) continue;
      const beam = paint.createLinearGradient(lighthouse.x, 0, lighthouse.x + long, 0);
      beam.addColorStop(0, `rgb(255 226 160 / ${0.34 * mood.lamp * (0.65 + look * 0.35)})`);
      beam.addColorStop(1, "rgb(255 226 160 / 0)");
      paint.fillStyle = beam;
      shape(paint, () => {
        paint.moveTo(lighthouse.x, lighthouse.y - scale * 3);
        paint.lineTo(lighthouse.x + long, lighthouse.y - scale * 46);
        paint.lineTo(lighthouse.x + long, lighthouse.y + scale * 62);
        paint.lineTo(lighthouse.x, lighthouse.y + scale * 9);
      });
    }
  }
  if (scene === "roofs" && mood.windows > 0.01) {
    const { far, mid } = litPanes(frame, mood.windows);
    paint.fillStyle = "rgb(255 206 120 / 0.5)";
    for (const { x, y, w, h } of far) paint.fillRect(x - 1, y - 1, w + 2, h + 2);
    for (const { x, y, w, h } of mid) shine(paint, x + w / 2, y + h / 2, w * 1.9, "255 205 120", 0.8);
  }
}
