import { createNoise } from "../band/kit";
import { RAYS } from "./light";
import type { Part } from "./score";

/** A mesa desenhada, para quem não quer ou não pode usar a câmera: madeira e oito coisas de qualquer casa. */
export const TOYS = ["cap", "eraser", "mug", "key", "pencil", "button", "spoon", "orange"] as const;
export type Toy = (typeof TOYS)[number];
export const PLAYS: Record<Toy, Part> = { cap: "kick", eraser: "bass", mug: "chords", key: "hat", pencil: "piano", button: "clap", spoon: "organ", orange: "voice" };
/** O lado maior de cada coisa, em partes do lado menor da mesa. */
const LONG: Record<Toy, number> = { cap: 0.105, eraser: 0.17, mug: 0.31, key: 0.25, pencil: 0.42, button: 0.1, spoon: 0.4, orange: 0.18 };
const SIZE = 360;
type Pen = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const fillOf = (c: Pen, from: [number, number, number], to: [number, number, number], stops: readonly string[]) => {
  const shade = c.createRadialGradient(...from, ...to);
  stops.forEach((ink, at) => shade.addColorStop(at / (stops.length - 1), ink));
  return shade;
};
const slant = (c: Pen, x0: number, y0: number, x1: number, y1: number, stops: readonly string[]) => {
  const shade = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((ink, at) => shade.addColorStop(at / (stops.length - 1), ink));
  return shade;
};
const round = (c: Pen, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
};
const disc = (c: Pen, x: number, y: number, r: number) => {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
};

/** Cada coisa em um quadrado de 2 por 2, com o meio em zero. A luz vem de cima, à esquerda. */
const DRAW: Record<Toy, (c: Pen) => void> = {
  cap(c) {
    c.beginPath();
    for (let at = 0; at <= 84; at++) {
      const [a, r] = [(at / 84) * TAU, 0.93 + 0.055 * Math.sin((at / 84) * TAU * 21)];
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.fillStyle = fillOf(c, [-0.3, -0.4, 0.1], [0, 0, 1], ["#ef6a54", "#c93a2b", "#7d1f17"]);
    c.fill();
    c.fillStyle = slant(c, -0.6, -0.7, 0.6, 0.7, ["#f0614b", "#cf3f2f", "#b93325"]);
    disc(c, 0, 0, 0.76);
    c.fill();
    c.strokeStyle = "#f6dfb8";
    c.lineWidth = 0.055;
    disc(c, 0, 0, 0.58);
    c.stroke();
    // Uma estrela de cinco pontas: é por ela que se vê a tampinha girar.
    c.fillStyle = "#f6dfb8";
    c.beginPath();
    for (let at = 0; at < 10; at++) c.lineTo(Math.sin((at / 10) * TAU) * (at % 2 ? 0.17 : 0.42), -Math.cos((at / 10) * TAU) * (at % 2 ? 0.17 : 0.42));
    c.fill();
    c.strokeStyle = "rgb(255 255 255 / 0.5)";
    c.lineWidth = 0.05;
    c.beginPath();
    c.arc(0, 0, 0.84, 3.5, 4.6);
    c.stroke();
  },
  eraser(c) {
    c.fillStyle = slant(c, 0, -0.42, 0, 0.42, ["#fffdf7", "#f0ece2", "#cfc9bb"]);
    round(c, -0.96, -0.42, 1.92, 0.84, 0.12);
    c.fill();
    c.fillStyle = "rgb(60 60 70 / 0.16)";
    round(c, -0.96, 0.02, 0.3, 0.38, 0.12);
    c.fill();
    c.fillStyle = slant(c, 0, -0.43, 0, 0.43, ["#3c6fd0", "#2c57ae", "#1e3f84"]);
    round(c, -0.34, -0.43, 1.22, 0.86, 0.05);
    c.fill();
    c.fillStyle = "#f4f0e6";
    c.fillRect(-0.34, -0.17, 1.22, 0.1);
    c.fillRect(-0.34, 0.1, 1.22, 0.1);
    c.fillStyle = "rgb(255 255 255 / 0.24)";
    c.fillRect(-0.34, -0.43, 1.22, 0.09);
  },
  mug(c) {
    c.lineCap = "round";
    c.strokeStyle = slant(c, 0.4, -0.2, 0.5, 0.3, ["#58a9ae", "#1f5d64"]);
    c.lineWidth = 0.2;
    c.beginPath();
    c.moveTo(0.48, 0);
    c.lineTo(0.88, 0);
    c.stroke();
    c.fillStyle = fillOf(c, [-0.45, -0.3, 0.05], [-0.2, 0, 0.78], ["#6fc2c4", "#3a8a90", "#1e5a61"]);
    disc(c, -0.2, 0, 0.77);
    c.fill();
    c.fillStyle = fillOf(c, [0, 0.22, 0.1], [-0.2, 0, 0.68], ["#d9efec", "#8cc2c2", "#3b8287"]);
    disc(c, -0.2, 0, 0.67);
    c.fill();
    c.fillStyle = fillOf(c, [-0.35, -0.2, 0.05], [-0.18, 0.03, 0.6], ["#7a4a2b", "#4a2815", "#26130a"]);
    disc(c, -0.18, 0.03, 0.59);
    c.fill();
    c.strokeStyle = "rgb(214 160 108 / 0.7)";
    c.lineWidth = 0.03;
    disc(c, -0.18, 0.03, 0.565);
    c.stroke();
    c.fillStyle = "rgb(255 236 210 / 0.2)";
    c.beginPath();
    c.ellipse(-0.38, -0.2, 0.2, 0.09, -0.6, 0, TAU);
    c.fill();
    for (const [x, y, r] of [[0.06, 0.3, 0.05], [0.15, 0.2, 0.035], [-0.02, 0.37, 0.03]]) {
      c.strokeStyle = "rgb(232 190 140 / 0.65)";
      c.lineWidth = 0.014;
      disc(c, x, y, r);
      c.stroke();
    }
  },
  key(c) {
    const metal = slant(c, -0.8, -0.5, 0.8, 0.5, ["#f6e3a8", "#c79a3c", "#8f6a1e", "#dcb65a"]);
    c.fillStyle = metal;
    c.beginPath();
    c.moveTo(-0.3, -0.1);
    c.lineTo(0.9, -0.1);
    c.lineTo(0.98, 0);
    for (const [x, y] of [[0.9, 0.13], [0.8, 0.04], [0.7, 0.2], [0.6, 0.06], [0.5, 0.17], [0.38, 0.05], [0.28, 0.13], [-0.3, 0.12]]) c.lineTo(x, y);
    c.closePath();
    c.fill();
    disc(c, -0.6, 0, 0.38);
    c.fill();
    c.globalCompositeOperation = "destination-out";
    disc(c, -0.76, 0, 0.11);
    c.fill();
    c.globalCompositeOperation = "source-over";
    c.strokeStyle = "rgb(90 60 10 / 0.5)";
    c.lineWidth = 0.025;
    disc(c, -0.6, 0, 0.3);
    c.stroke();
    c.beginPath();
    c.moveTo(-0.2, -0.01);
    c.lineTo(0.86, -0.01);
    c.stroke();
    c.strokeStyle = "rgb(255 250 220 / 0.7)";
    c.beginPath();
    c.arc(-0.6, 0, 0.35, 3.4, 5.2);
    c.stroke();
  },
  pencil(c) {
    c.fillStyle = slant(c, 0, -0.09, 0, 0.09, ["#f8c93a", "#eaa91c", "#b87a0c"]);
    c.fillRect(-0.68, -0.09, 1.26, 0.18);
    c.fillStyle = "rgb(255 255 255 / 0.35)";
    c.fillRect(-0.68, -0.06, 1.26, 0.03);
    c.fillStyle = slant(c, 0, -0.09, 0, 0.09, ["#e9eef0", "#9aa6ab", "#66727a"]);
    c.fillRect(-0.82, -0.092, 0.15, 0.184);
    c.fillStyle = "#e98a96";
    round(c, -0.98, -0.085, 0.18, 0.17, 0.05);
    c.fill();
    c.fillStyle = slant(c, 0, -0.09, 0, 0.09, ["#f6d9ac", "#e0b47c", "#b98a52"]);
    c.beginPath();
    c.moveTo(0.58, -0.09);
    c.quadraticCurveTo(0.63, -0.045, 0.58, -0.03);
    c.quadraticCurveTo(0.63, 0, 0.58, 0.03);
    c.quadraticCurveTo(0.63, 0.045, 0.58, 0.09);
    c.lineTo(0.97, 0.004);
    c.lineTo(0.97, -0.004);
    c.fill();
    c.fillStyle = "#2c2a2e";
    c.beginPath();
    c.moveTo(0.86, -0.029);
    c.lineTo(0.985, 0);
    c.lineTo(0.86, 0.029);
    c.fill();
  },
  button(c) {
    c.fillStyle = fillOf(c, [-0.3, -0.35, 0.05], [0, 0, 0.95], ["#a9e08a", "#5fae4c", "#2f6f2b"]);
    disc(c, 0, 0, 0.94);
    c.fill();
    c.fillStyle = fillOf(c, [0.2, 0.25, 0.05], [0, 0, 0.66], ["#8ed06f", "#58a746", "#3c8334"]);
    disc(c, 0, 0, 0.64);
    c.fill();
    c.globalCompositeOperation = "destination-out";
    for (const [x, y] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
      disc(c, x, y, 0.1);
      c.fill();
    }
    c.globalCompositeOperation = "source-over";
    c.strokeStyle = "#f7f0dc";
    c.lineWidth = 0.1;
    c.lineCap = "round";
    for (const y of [-0.2, 0.2]) {
      c.beginPath();
      c.moveTo(-0.2, y);
      c.lineTo(0.2, y);
      c.stroke();
    }
    c.strokeStyle = "rgb(255 255 255 / 0.5)";
    c.lineWidth = 0.05;
    c.beginPath();
    c.arc(0, 0, 0.82, 3.5, 4.7);
    c.stroke();
  },
  spoon(c) {
    const steel = slant(c, 0, -0.25, 0, 0.25, ["#ffffff", "#c3ccd2", "#7c8890", "#dfe5e8"]);
    c.fillStyle = steel;
    c.beginPath();
    c.moveTo(-0.32, -0.035);
    c.bezierCurveTo(0.2, -0.03, 0.6, -0.06, 0.9, -0.085);
    c.quadraticCurveTo(1, 0, 0.9, 0.085);
    c.bezierCurveTo(0.6, 0.06, 0.2, 0.03, -0.32, 0.035);
    c.fill();
    c.beginPath();
    c.ellipse(-0.63, 0, 0.36, 0.23, 0, 0, TAU);
    c.fill();
    c.fillStyle = fillOf(c, [-0.55, 0.1, 0.02], [-0.63, 0, 0.32], ["#f7fafb", "#a9b4bb", "#6d7982"]);
    c.beginPath();
    c.ellipse(-0.63, 0, 0.3, 0.18, 0, 0, TAU);
    c.fill();
    c.fillStyle = "rgb(255 255 255 / 0.75)";
    c.beginPath();
    c.ellipse(-0.74, -0.07, 0.1, 0.028, -0.35, 0, TAU);
    c.fill();
  },
  orange(c) {
    c.fillStyle = fillOf(c, [-0.3, -0.3, 0.2], [0, 0, 0.97], ["#ffb347", "#f58a1f", "#d9650c"]);
    disc(c, 0, 0, 0.96);
    c.fill();
    c.fillStyle = "#fff0d2";
    disc(c, 0, 0, 0.86);
    c.fill();
    for (let at = 0; at < 9; at++) {
      c.save();
      c.rotate((at / 9) * TAU);
      c.fillStyle = fillOf(c, [0.5, -0.05, 0.05], [0.45, 0, 0.5], at === 0 ? ["#ffd78a", "#ffc05a", "#f5a02c"] : ["#ffc35e", "#ff9f2e", "#f2811a"]);
      c.beginPath();
      c.moveTo(0.13, 0);
      c.lineTo(0.72, -0.235);
      c.quadraticCurveTo(0.84, 0, 0.72, 0.235);
      c.closePath();
      c.lineJoin = "round";
      c.lineWidth = 0.05;
      c.strokeStyle = c.fillStyle;
      c.fill();
      c.stroke();
      c.restore();
    }
  },
};

type Sprite = { canvas: HTMLCanvasElement; outline: [number, number][]; radius: number };
/** Desenha uma coisa e mede a silhueta dela, no mesmo formato que a câmera devolve. */
function spriteOf(toy: Toy): Sprite {
  const canvas = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.setTransform(SIZE / 2.1, 0, 0, SIZE / 2.1, SIZE / 2, SIZE / 2);
  DRAW[toy](c);
  const { data } = c.getImageData(0, 0, SIZE, SIZE);
  let area = 0;
  for (let at = 3; at < data.length; at += 4) area += data[at] > 128 ? 1 : 0;
  const outline = Array.from({ length: RAYS }, (_, ray): [number, number] => {
    const [x, y] = [Math.cos((ray / RAYS) * TAU), Math.sin((ray / RAYS) * TAU)];
    let far = 1;
    for (let r = 1; r < SIZE / 2; r++) if (data[(Math.round(SIZE / 2 + y * r) * SIZE + Math.round(SIZE / 2 + x * r)) * 4 + 3] > 128) far = r;
    return [(x * far) / SIZE, (y * far) / SIZE];
  });
  return { canvas, outline, radius: Math.sqrt(area / Math.PI) / SIZE };
}

/** Madeira: veios compridos que ondulam, com um nó ou outro. */
function wood(width: number, height: number, night: boolean) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const c = canvas.getContext("2d")!;
  const sheet = c.createImageData(width, height);
  const random = createNoise(night ? 7 : 12);
  const grid = Array.from({ length: 64 * 64 }, () => random() * 0.5 + 0.5);
  const soft = (x: number, y: number) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [(x - i) ** 2 * (3 - 2 * (x - i)), (y - j) ** 2 * (3 - 2 * (y - j))];
    const at = (a: number, b: number) => grid[(b & 63) * 64 + (a & 63)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
  const [dark, pale] = night ? [[52, 31, 21], [104, 68, 45]] : [[168, 122, 78], [222, 182, 132]];
  const plank = height / Math.max(3, Math.round(height / 190));
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / plank);
    const seam = Math.min(1, Math.abs(y - Math.round(y / plank) * plank) / 1.6);
    const tint = 0.9 + 0.2 * grid[row * 7 + 3];
    for (let x = 0; x < width; x++) {
      const [u, v] = [x + row * 977, y + row * 31];
      const bend = soft(u / 310, v / 46) * 5.5 + soft(u / 90, v / 15) * 0.9;
      const vein = 0.5 + 0.5 * Math.sin((v / 11 + bend * 2.6) * 1.9);
      const fine = soft(u / 38, v / 1.7);
      const part = Math.min(1, Math.max(0, 0.18 + vein * 0.42 + fine * 0.4)) * tint;
      const at = (y * width + x) * 4;
      for (let band = 0; band < 3; band++) sheet.data[at + band] = (dark[band] + (pale[band] - dark[band]) * part) * (0.62 + 0.38 * seam);
      sheet.data[at + 3] = 255;
    }
  }
  c.putImageData(sheet, 0, 0);
  return canvas;
}

export type Placed = { toy: Toy; x: number; y: number; angle: number; /** 1 na mesa, mais quando a mão ergue. */ lift: number };

export function createBoard() {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d")!;
  const sprites = Object.fromEntries(TOYS.map((toy) => [toy, spriteOf(toy)])) as Record<Toy, Sprite>;
  let top: HTMLCanvasElement | null = null;
  let [wide, tall, k] = [1, 1, 1];
  const boxOf = (toy: Toy) => LONG[toy] * 1.05 * Math.min(wide * 1.25, tall, Math.max(wide, tall) * 0.66);
  return {
    canvas,
    size(width: number, height: number, night: boolean) {
      [wide, tall] = [width, height];
      k = Math.min(1.6, 1500 / Math.max(width, height));
      Object.assign(canvas, { width: Math.round(width * k), height: Math.round(height * k) });
      top = wood(canvas.width, canvas.height, night);
    },
    /** O raio e o contorno, em pontos da tela. */
    shape(toy: Toy) {
      const box = boxOf(toy);
      const { outline, radius } = sprites[toy];
      return { radius: radius * box, outline: outline.map(([x, y]): [number, number] => [x * box, y * box]) };
    },
    thumb: (toy: Toy) => sprites[toy].canvas.toDataURL(),
    draw(things: readonly Placed[]) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(top!, 0, 0);
      for (const { toy, x, y, angle, lift } of things) {
        const box = boxOf(toy) * k * (1 + lift * 0.05);
        c.setTransform(1, 0, 0, 1, x * k, y * k);
        // A sombra de contato e a da altura: a segunda cresce quando a coisa é erguida.
        c.shadowColor = "rgb(20 8 2 / 0.55)";
        c.shadowBlur = (7 + lift * 16) * k;
        [c.shadowOffsetX, c.shadowOffsetY] = [(3 + lift * 9) * k, (5 + lift * 15) * k];
        c.rotate(angle);
        c.drawImage(sprites[toy].canvas, -box / 2, -box / 2, box, box);
        c.shadowColor = "transparent";
      }
    },
  };
}
export type Board = ReturnType<typeof createBoard>;
