import * as T from "three";
import type { SkinId } from "../progress";
import { paint } from "./paint";

const { randFloat } = T.MathUtils;
const TAU = Math.PI * 2;
const CELL = 64;
const GRID = 8;

type Pen = CanvasRenderingContext2D;
const path = (g: Pen, points: readonly (readonly [number, number])[], close = false) => {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  if (close) g.closePath();
};
const pixelsOf = (g: Pen, rows: string[], size: number, tones: Record<string, string>) =>
  rows.forEach((row, y) =>
    [...row].forEach((tone, x) => {
      if (!tones[tone]) return;
      g.fillStyle = tones[tone];
      g.fillRect((x - row.length / 2) * size, (y - rows.length / 2) * size, size, size);
    }),
  );
const letter = (text: string) => (g: Pen) => {
  g.font = "700 46px ui-monospace, Menlo, Consolas, monospace";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 0, 2);
};

/**
 * Os desenhos das partículas, cada um numa casa de 64 px com o zero no meio.
 * Os brancos pegam a cor de quem usa. Os que têm direção apontam para a direita.
 */
const GLYPHS = {
  luz(g) {
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 30);
    glow.addColorStop(0, "#fff");
    glow.addColorStop(0.3, "rgba(255,255,255,.55)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = glow;
    g.fillRect(-32, -32, 64, 64);
  },
  bolinha(g) {
    g.arc(0, 0, 26, 0, TAU);
    g.fill();
  },
  aro(g) {
    g.lineWidth = 3;
    g.arc(0, 0, 27, 0, TAU);
    g.stroke();
  },
  raio(g) {
    path(g, [[-29, 2], [-13, -9], [-8, 5], [7, -8], [11, 6], [30, -1]]);
    g.lineWidth = 4;
    g.stroke();
    path(g, [[-8, 5], [2, 15], [12, 13]]);
    g.lineWidth = 2;
    g.stroke();
  },
  risco(g) {
    const tail = g.createLinearGradient(-30, 0, 30, 0);
    tail.addColorStop(0, "rgba(255,255,255,0)");
    tail.addColorStop(1, "#fff");
    g.fillStyle = tail;
    path(g, [[-30, 0], [24, -5], [30, 0], [24, 5]], true);
    g.fill();
  },
  bolha(g) {
    g.fillStyle = "rgba(255,255,255,.16)";
    g.arc(0, 0, 25, 0, TAU);
    g.fill();
    g.lineWidth = 4;
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 16, 3.5, 4.5);
    g.lineWidth = 5;
    g.stroke();
  },
  triangulo(g) {
    path(g, [[24, 0], [-14, -23], [-14, 23]], true);
    g.lineWidth = 6;
    g.stroke();
  },
  quadrado(g) {
    g.lineWidth = 6;
    g.strokeRect(-18, -18, 36, 36);
  },
  folha(g) {
    g.beginPath();
    g.moveTo(-28, 0);
    g.bezierCurveTo(-14, -20, 12, -18, 29, 0);
    g.bezierCurveTo(12, 18, -14, 20, -28, 0);
    g.fill();
    g.strokeStyle = "rgba(0,0,0,.4)";
    g.lineWidth = 2.5;
    path(g, [[-28, 0], [22, 0]]);
    g.stroke();
    for (const x of [-12, 0, 11]) {
      path(g, [[x + 7, -8], [x, 0], [x + 7, 8]]);
      g.stroke();
    }
  },
  pastel(g) {
    g.fillStyle = "#c8782a";
    g.beginPath();
    g.roundRect(-29, -19, 58, 38, 7);
    g.fill();
    g.fillStyle = "#f0b04e";
    g.beginPath();
    g.roundRect(-23, -13, 46, 26, 9);
    g.fill();
    g.fillStyle = "#ffd98c";
    g.beginPath();
    g.ellipse(-6, -5, 12, 4, -0.15, 0, TAU);
    g.fill();
    // As marcas do garfo.
    g.strokeStyle = "#8a4a14";
    g.lineWidth = 2;
    for (let x = -24; x <= 24; x += 6) for (const y of [-16, 16]) {
      path(g, [[x, y - 2], [x, y + 2]]);
      g.stroke();
    }
  },
  farelo(g) {
    path(g, [[-20, -9], [-3, -23], [19, -13], [23, 7], [4, 21], [-17, 14]], true);
    g.fill();
  },
  chama(g) {
    for (const [scale, color] of [[1, "#e8330c"], [0.72, "#ff8a1a"], [0.42, "#ffe68a"]] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(2, 28 - 58 * scale);
      g.bezierCurveTo(8 * scale, 28 - 38 * scale, 22 * scale, 28 - 26 * scale, 19 * scale, 28 - 13 * scale);
      g.bezierCurveTo(16 * scale, 28, -16 * scale, 28, -19 * scale, 28 - 13 * scale);
      g.bezierCurveTo(-22 * scale, 28 - 28 * scale, -4 * scale, 28 - 32 * scale, 2, 28 - 58 * scale);
      g.fill();
    }
  },
  zero: letter("0"),
  um: letter("1"),
  cursor(g) {
    path(g, [[-20, -16], [-2, 0], [-20, 16]]);
    g.lineWidth = 7;
    g.stroke();
    g.fillRect(4, 12, 22, 7);
  },
  gema(g) {
    pixelsOf(g, ["..aaaa..", ".abbbbc.", "abwbbbcc", "abbbbccd", ".bbbbcd.", "..bbcd..", "...cd..."], 7, { a: "#d8fffb", w: "#ffffff", b: "#6ff0e4", c: "#33c6bd", d: "#178a86" });
  },
  pixel(g) {
    g.fillRect(-24, -24, 48, 48);
  },
  esporo(g) {
    GLYPHS.luz(g);
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(0, 0, 9, 0, TAU);
    g.fill();
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, 20, 0, TAU);
    g.stroke();
  },
  brilho(g) {
    g.beginPath();
    for (let at = 0; at < 8; at++) {
      const far = at % 2 ? 6 : 30;
      g.lineTo(Math.cos((at * TAU) / 8) * far, Math.sin((at * TAU) / 8) * far);
    }
    g.fill();
  },
  moeda(g) {
    for (const [radius, color] of [[27, "#a86a0c"], [24, "#ffd24a"], [18, "#d99a1e"], [16, "#f7bd36"]] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(0, 0, radius, 0, TAU);
      g.fill();
    }
    g.fillStyle = "#fff0b8";
    g.scale(0.4, 0.4);
    GLYPHS.brilho(g);
  },
  fio(g) {
    const wire = () => {
      g.beginPath();
      g.moveTo(-22, 8);
      g.bezierCurveTo(-8, -18, 8, 18, 22, -8);
      g.stroke();
    };
    // As pontas de cobre, desencapadas.
    g.strokeStyle = "#e8a25a";
    g.lineWidth = 4;
    path(g, [[-28, 15], [-21, 7]]);
    g.stroke();
    path(g, [[28, -15], [21, -7]]);
    g.stroke();
    g.strokeStyle = "#fff";
    g.lineWidth = 9;
    wire();
  },
  poeira(g) {
    for (const [x, y, radius] of [[-10, 4, 20], [9, 7, 19], [1, -9, 20]] as const) {
      const puff = g.createRadialGradient(x, y, 0, x, y, radius);
      puff.addColorStop(0, "rgba(255,255,255,.7)");
      puff.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = puff;
      g.fillRect(-32, -32, 64, 64);
    }
  },
  rosto(g) {
    g.fillStyle = "#e0701a";
    g.beginPath();
    g.roundRect(-30, -25, 60, 50, 11);
    g.fill();
    g.fillStyle = "#0c0c11";
    g.beginPath();
    g.roundRect(-24, -19, 48, 38, 7);
    g.fill();
    pixelsOf(g, [".##....##.", ".##....##.", "..........", "..#....#..", "...####..."], 4, { "#": "#fff6ec" });
  },
  certo(g) {
    path(g, [[-22, 1], [-7, 16], [22, -16]]);
    g.lineWidth = 10;
    g.stroke();
  },
  floco(g) {
    g.lineWidth = 3.5;
    for (let arm = 0; arm < 6; arm++) {
      g.rotate(TAU / 6);
      path(g, [[0, 0], [28, 0]]);
      g.stroke();
      path(g, [[23, -8], [15, 0], [23, 8]]);
      g.stroke();
    }
  },
  gota(g) {
    g.moveTo(30, 0);
    g.quadraticCurveTo(4, -17, -14, -14);
    g.arc(-14, 0, 14, -Math.PI / 2, Math.PI / 2, true);
    g.quadraticCurveTo(4, 17, 30, 0);
    g.fill();
  },
  enfeite(g) {
    const shine = g.createRadialGradient(-8, -6, 2, 0, 3, 24);
    shine.addColorStop(0, "#fff");
    shine.addColorStop(0.35, "#c4c4c4");
    shine.addColorStop(1, "#6a6a6a");
    g.fillStyle = "#d8b04a";
    g.fillRect(-5, -28, 10, 9);
    g.fillStyle = shine;
    g.beginPath();
    g.arc(0, 3, 23, 0, TAU);
    g.fill();
  },
} satisfies Record<string, (g: Pen) => void>;
type Glyph = keyof typeof GLYPHS;
const NAMES = Object.keys(GLYPHS) as Glyph[];

type Range = readonly [from: number, to: number];
/** Um punhado de partículas iguais. Medidas em metros e segundos. */
type Bits = {
  glyph: Glyph | readonly Glyph[];
  many: number;
  size: Range;
  life: Range;
  colors?: readonly string[];
  /** Para longe do alvo, e o empurrão para cima. */
  speed?: Range;
  up?: number;
  /** Negativo sobe. */
  fall?: number;
  drag?: number;
  /** De quão longe do meio elas saem. */
  from?: number;
  /** Em volta por igual, e não no sorteio. */
  even?: boolean;
  /** Aponta para onde vai. */
  point?: boolean;
  spin?: number;
  /** Vira de lado, como moeda no ar. */
  flip?: number;
  /** Largura sobre altura, para o que é visto deitado. */
  flat?: number;
  sway?: number;
  /** De que tamanho termina, em vezes. */
  grow?: number;
  /** 0 = tinta, 1 = luz. Só luz some em cenário claro. */
  glow?: number;
  fade?: number;
  wait?: Range;
};

/** Uma vez por alvo: rajada não repete os aros e clarões. */
const ring = (color: string, size: number, grow: number, life = 0.35): Bits => ({ glyph: "aro", many: 1, size: [size, size], life: [life, life], colors: [color], grow, glow: 0.5, fade: 0.8 });
const flash = (color: string, size: number): Bits => ({ glyph: "luz", many: 1, size: [size, size], life: [0.14, 0.14], colors: [color], glow: 0.8, fade: 0.9 });
const sparks = (many: number, colors: readonly string[], fall = 6): Bits => ({ glyph: "risco", many, size: [0.14, 0.26], life: [0.22, 0.42], colors, speed: [3, 6], up: 0.8, fall, drag: 2, point: true, glow: 0.6 });

/** O que sai do alvo com cada skin. A grafite fica com os estilhaços do próprio alvo. */
export const HITS: Record<Exclude<SkinId, "grafite">, readonly Bits[]> = {
  eletrico: [
    flash("#8fd0ff", 1.3),
    { glyph: "raio", many: 9, size: [0.4, 0.75], life: [0.1, 0.24], colors: ["#e6f6ff", "#8fd4ff", "#4d9dff"], speed: [0.8, 2], from: 0.24, even: true, point: true, glow: 0.6, wait: [0, 0.08] },
    sparks(12, ["#ffffff", "#8fd4ff"]),
  ],
  precisao: [
    ring("#ffffff", 0.7, 1.7),
    ring("#2f7bff", 0.3, 2.2, 0.42),
    { glyph: "risco", many: 4, size: [0.34, 0.34], life: [0.4, 0.4], colors: ["#ffffff"], speed: [3.4, 3.4], drag: 7, from: 0.12, even: true, point: true, glow: 0.3 },
    { glyph: "bolinha", many: 1, size: [0.1, 0.1], life: [0.4, 0.4], colors: ["#2f7bff"] },
  ],
  mar: [
    ring("#c8fff6", 0.4, 2),
    { glyph: "bolha", many: 13, size: [0.08, 0.22], life: [0.5, 0.95], colors: ["#d8fffa", "#8ff5ea"], speed: [0.5, 1.7], drag: 2.5, fall: -2.4, sway: 0.7, glow: 0.2 },
    { glyph: "bolinha", many: 16, size: [0.04, 0.09], life: [0.35, 0.6], colors: ["#5ff2dc", "#1fb7c9", "#ffffff"], speed: [1.5, 3.4], up: 1.8, fall: 11 },
  ],
  neon: [
    ring("#35f0ff", 0.4, 2.4),
    { glyph: ["triangulo", "quadrado", "aro"], many: 13, size: [0.14, 0.32], life: [0.4, 0.75], colors: ["#ff4fc3", "#35f0ff", "#b06bff"], speed: [1.6, 4], drag: 3, spin: 7, glow: 0.4 },
    sparks(8, ["#ff4fc3", "#35f0ff"], 0),
  ],
  camuflagem: [
    { glyph: "folha", many: 18, size: [0.2, 0.36], life: [0.7, 1.05], colors: ["#a3c45a", "#7da043", "#d8b85e", "#c9813f"], speed: [1.2, 3.2], up: 0.9, drag: 3, fall: 2.6, sway: 1.1, spin: 5, flip: 6 },
    { glyph: "poeira", many: 3, size: [0.35, 0.5], life: [0.4, 0.6], colors: ["#b9b48c"], speed: [0.2, 0.6], grow: 1.8, fade: 0.9 },
  ],
  pastel: [
    { glyph: "pastel", many: 4, size: [0.26, 0.36], life: [0.65, 0.85], speed: [0.9, 1.9], up: 2.2, fall: 8, spin: 5 },
    { glyph: "farelo", many: 18, size: [0.04, 0.1], life: [0.4, 0.75], colors: ["#f0b04e", "#d98a34", "#b3641a"], speed: [1.4, 3.6], up: 1.6, fall: 10, spin: 9 },
    { glyph: "bolinha", many: 6, size: [0.06, 0.1], life: [0.45, 0.7], colors: ["#ffe27a", "#ffd24a"], speed: [1, 2.4], up: 1.4, fall: 7 },
    { glyph: "poeira", many: 3, size: [0.3, 0.4], life: [0.5, 0.8], colors: ["#ffffff"], speed: [0.1, 0.4], fall: -2, grow: 1.7, fade: 0.9 },
  ],
  dragao: [
    flash("#ff9a3a", 1.4),
    { glyph: "chama", many: 17, size: [0.24, 0.5], life: [0.3, 0.65], speed: [0.4, 1.9], drag: 2, fall: -4, grow: 0.35, glow: 0.35 },
    { glyph: "luz", many: 14, size: [0.07, 0.14], life: [0.45, 0.85], colors: ["#ffd27a", "#ff8a2a"], speed: [1.6, 3.6], drag: 2, fall: -2, sway: 0.8, glow: 0.6 },
  ],
  terminal: [
    { glyph: ["zero", "um"], many: 20, size: [0.15, 0.26], life: [0.45, 0.9], colors: ["#7dff9a", "#35d968", "#d2ffdc"], speed: [0.8, 2.8], drag: 4, fall: 4, glow: 0.25, wait: [0, 0.1] },
    { glyph: "cursor", many: 1, size: [0.42, 0.42], life: [0.5, 0.5], colors: ["#d2ffdc"], fade: 0.3 },
  ],
  diamante: [
    { glyph: "gema", many: 7, size: [0.16, 0.28], life: [0.6, 0.85], speed: [1, 2.4], up: 2.4, fall: 9 },
    { glyph: "pixel", many: 18, size: [0.04, 0.09], life: [0.35, 0.7], colors: ["#d8fffb", "#6ff0e4", "#33c6bd"], speed: [1.4, 3.6], up: 1.2, fall: 9 },
    { glyph: "brilho", many: 5, size: [0.16, 0.3], life: [0.18, 0.34], colors: ["#ffffff"], from: 0.45, glow: 0.4, wait: [0.02, 0.3] },
  ],
  abissal: [
    ring("#ff5fd2", 0.35, 2.8, 0.55),
    { glyph: "esporo", many: 20, size: [0.1, 0.26], life: [0.55, 1.05], colors: ["#ff7fdc", "#7df2ff", "#a88bff"], speed: [0.8, 2.8], drag: 3.2, fall: -0.6, sway: 1.2, glow: 0.6 },
  ],
  ovni: [
    { glyph: "aro", many: 5, size: [1.05, 1.05], life: [0.5, 0.5], colors: ["#7dff9a"], fall: -11, flat: 0.3, grow: 0.45, glow: 0.4, wait: [0, 0.24] },
    { glyph: "risco", many: 22, size: [0.35, 0.65], life: [0.35, 0.6], colors: ["#b8ffc8", "#7dff9a", "#ffffff"], from: 0.45, up: 0.6, fall: -11, point: true, glow: 0.5, wait: [0, 0.16] },
    { glyph: "bolinha", many: 1, size: [0.42, 0.42], life: [0.5, 0.5], colors: ["#d8ffe0"], fall: -11, grow: 0.15, glow: 0.4, fade: 0.2 },
  ],
  ouro: [
    { glyph: "moeda", many: 15, size: [0.15, 0.24], life: [0.65, 0.95], speed: [0.8, 2.4], up: 2.8, fall: 9, flip: 15 },
    { glyph: "brilho", many: 8, size: [0.14, 0.32], life: [0.18, 0.36], colors: ["#fff6cf", "#ffd24a"], from: 0.5, glow: 0.4, wait: [0, 0.35] },
  ],
  desarme: [
    ring("#ff4030", 0.35, 2.2),
    { glyph: "fio", many: 10, size: [0.22, 0.36], life: [0.55, 0.85], colors: ["#e8382c", "#2f7bff", "#ffd24a", "#3fbf62", "#f4f4f4"], speed: [1, 2.8], up: 1.8, fall: 8, spin: 7 },
    sparks(12, ["#fff2c4", "#ffb648"]),
  ],
  horizonte: [
    { glyph: "poeira", many: 7, size: [0.4, 0.65], life: [0.5, 0.95], colors: ["#e3c39a", "#b58a62", "#ffb878"], speed: [0.4, 1.3], drag: 2, fall: -0.5, grow: 1.8, fade: 0.9 },
    { glyph: "farelo", many: 12, size: [0.04, 0.09], life: [0.4, 0.7], colors: ["#3b2c22", "#6d4a35"], speed: [1.4, 3.4], up: 1.8, fall: 10, spin: 9 },
    sparks(10, ["#ffd27a", "#ff8a4d"]),
  ],
  pipo: [
    { glyph: "rosto", many: 3, size: [0.3, 0.42], life: [0.65, 0.85], speed: [0.9, 1.7], even: true, up: 1.7, fall: 5 },
    { glyph: "certo", many: 6, size: [0.14, 0.22], life: [0.4, 0.7], colors: ["#5fd97f"], speed: [1.2, 2.6], drag: 2.5, fall: -0.8 },
    { glyph: "pixel", many: 14, size: [0.04, 0.08], life: [0.35, 0.65], colors: ["#f08a2a", "#fff1df", "#dd6a12"], speed: [1.4, 3.4], up: 1, fall: 8 },
  ],
  organismo: [
    flash("#c8ff4a", 1),
    { glyph: "gota", many: 20, size: [0.12, 0.27], life: [0.45, 0.8], colors: ["#c8ff4a", "#9be82a", "#efffb0"], speed: [1.3, 3.8], up: 1.5, fall: 11, point: true, glow: 0.35 },
    { glyph: "bolha", many: 7, size: [0.08, 0.18], life: [0.3, 0.6], colors: ["#d8ff7a"], from: 0.3, up: 0.4, fall: -1, sway: 0.6, glow: 0.3, wait: [0.05, 0.3] },
    { glyph: "poeira", many: 5, size: [0.3, 0.5], life: [0.6, 1], colors: ["#cfd9b0"], speed: [0.2, 0.6], fall: -2.2, grow: 1.9, fade: 0.9, wait: [0.05, 0.2] },
  ],
  natal: [
    { glyph: "floco", many: 14, size: [0.12, 0.28], life: [0.65, 1.1], colors: ["#ffffff", "#dff1ff"], speed: [0.9, 2.8], drag: 3, fall: 1.4, sway: 0.9, spin: 2.5 },
    { glyph: "enfeite", many: 7, size: [0.13, 0.21], life: [0.55, 0.85], colors: ["#ff4a4a", "#3fd070", "#ffd24a", "#5aa8ff"], speed: [0.9, 2.4], up: 2.2, fall: 9 },
    { glyph: "brilho", many: 6, size: [0.12, 0.24], life: [0.18, 0.34], colors: ["#ffe27a"], from: 0.45, glow: 0.4, wait: [0, 0.35] },
  ],
  reveillon: [
    flash("#ffe9b0", 1.2),
    { glyph: "risco", many: 24, size: [0.24, 0.34], life: [0.45, 0.7], colors: ["#ffd66e", "#fff3cc", "#ff9ac0", "#8ec9ff"], speed: [3, 3.8], drag: 3, fall: 2.4, even: true, point: true, glow: 0.45 },
    { glyph: "brilho", many: 16, size: [0.08, 0.2], life: [0.1, 0.24], colors: ["#ffffff", "#ffd66e"], from: 0.95, glow: 0.4, wait: [0.22, 0.6] },
  ],
};

type Bit = { of: Bits; glyph: number; at: T.Vector3; speed: T.Vector3; color: T.Color; size: number; age: number; life: number; angle: number; spin: number; phase: number };

/** Mais que isto na tela, as mais velhas dão lugar. */
const MOST = 160;

/** As partículas do acerto. Todas num desenho só da placa de vídeo, seja qual for a skin. */
export function createHits() {
  const sheet = paint(CELL * GRID, CELL * Math.ceil(NAMES.length / GRID), (g) => {
    NAMES.forEach((name, at) => {
      g.save();
      g.translate(((at % GRID) + 0.5) * CELL, (Math.floor(at / GRID) + 0.5) * CELL);
      g.fillStyle = g.strokeStyle = "#fff";
      g.lineCap = g.lineJoin = "round";
      g.beginPath();
      GLYPHS[name](g);
      g.restore();
    });
  });
  // A cor vai direto para a tela. Sem versões menores da folha: nelas, um desenho vazaria no vizinho.
  sheet.colorSpace = T.NoColorSpace;
  sheet.premultiplyAlpha = true;
  sheet.generateMipmaps = false;
  sheet.minFilter = T.LinearFilter;

  const geometry = new T.BufferGeometry();
  const attribute = (name: string, size: number) => {
    const made = new T.BufferAttribute(new Float32Array(MOST * size), size);
    made.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name, made);
    return made;
  };
  const places = attribute("position", 3);
  /** Desenho, tamanho, giro e largura. */
  const looks = attribute("look", 4);
  /** Cor, e quanto dela é luz. */
  const tints = attribute("tint", 4);
  const alphas = attribute("alpha", 1);
  const material = new T.ShaderMaterial({
    uniforms: { sheet: { value: sheet }, height: { value: 1 } },
    vertexShader: `
      attribute vec4 look, tint;
      attribute float alpha;
      uniform float height;
      varying vec4 vLook, vTint;
      varying float vAlpha;
      void main() {
        vLook = look; vTint = tint; vAlpha = alpha;
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = look.y * projectionMatrix[1][1] * height * 0.5 / max(0.1, -seen.z);
      }`,
    fragmentShader: `
      uniform sampler2D sheet;
      varying vec4 vLook, vTint;
      varying float vAlpha;
      const vec2 GRID = vec2(${GRID}.0, ${Math.ceil(NAMES.length / GRID)}.0);
      void main() {
        vec2 at = gl_PointCoord - 0.5;
        float c = cos(vLook.z), s = sin(vLook.z);
        at = vec2(c * at.x - s * at.y, s * at.x + c * at.y);
        at.y /= vLook.w;
        if (max(abs(at.x), abs(at.y)) > 0.49) discard;
        vec2 cell = vec2(mod(vLook.x, GRID.x), floor(vLook.x / GRID.x));
        vec2 uv = (cell + at + 0.5) / GRID;
        vec4 ink = texture2D(sheet, vec2(uv.x, 1.0 - uv.y)) * vAlpha;
        gl_FragColor = vec4(ink.rgb * vTint.rgb, ink.a * (1.0 - vTint.a));
      }`,
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    fog: false,
    toneMapped: false,
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  // Só enfeite: o tiro passa.
  points.raycast = () => {};

  const bits: Bit[] = [];
  const pick = <V>(list: readonly V[]) => list[Math.floor(Math.random() * list.length)];

  return {
    points,
    sheet,
    /** `share` é quanto do efeito sai: 1 por alvo, bem menos por bala de rajada. */
    burst(skin: keyof typeof HITS, at: T.Vector3, share = 1) {
      for (const of of HITS[skin]) {
        if (share < 1 && of.many === 1) continue;
        const wanted = of.many * share;
        const many = Math.floor(wanted) + Number(Math.random() < wanted % 1);
        for (let index = 0; index < many; index++) {
          const angle = of.even && share === 1 ? (index / many) * TAU : Math.random() * TAU;
          const far = (of.from ?? 0) * (of.even ? 1 : Math.sqrt(Math.random()));
          const way = new T.Vector3(Math.cos(angle), Math.sin(angle), 0);
          const spread = randFloat(...(of.speed ?? [0, 0]));
          bits.push({
            of,
            glyph: NAMES.indexOf(pick([of.glyph].flat())),
            at: way.clone().multiplyScalar(far).add(at),
            speed: way.multiplyScalar(spread).add(new T.Vector3(0, of.up ?? 0, spread * randFloat(0, 0.4))),
            color: new T.Color().setStyle(pick(of.colors ?? ["#fff"]), T.LinearSRGBColorSpace),
            size: randFloat(...of.size) * (share < 1 ? 0.8 : 1),
            age: -randFloat(...(of.wait ?? [0, 0])) * share,
            life: randFloat(...of.life),
            angle: of.spin ? Math.random() * TAU : of.point ? angle : 0,
            spin: (of.spin ?? 0) * randFloat(-1, 1),
            phase: Math.random() * TAU,
          });
        }
      }
      bits.splice(0, bits.length - MOST);
    },
    /** Some com o que ainda está no ar. */
    clear() {
      bits.length = 0;
    },
    /** `height` é a altura da tela em pixels de verdade. */
    update(delta: number, height: number) {
      points.visible = bits.length > 0;
      if (!bits.length) return;
      material.uniforms.height.value = height;
      for (let index = bits.length - 1; index >= 0; index--) {
        const bit = bits[index];
        const { of, at, speed } = bit;
        bit.age += delta;
        if (bit.age >= bit.life) {
          bits.splice(index, 1);
          continue;
        }
        if (bit.age <= 0) continue;
        speed.multiplyScalar(Math.exp(-delta * (of.drag ?? 0)));
        speed.y -= (of.fall ?? 0) * delta;
        at.addScaledVector(speed, delta);
        if (of.sway) at.x += Math.sin(bit.age * 7 + bit.phase) * of.sway * delta;
        bit.angle = of.point ? Math.atan2(speed.y, speed.x) : bit.angle + bit.spin * delta;
      }
      bits.forEach(({ of, glyph, at, color, size, age, life, angle, phase }, index) => {
        const part = Math.max(0, age / life);
        const fade = of.fade ?? 0.4;
        places.setXYZ(index, at.x, at.y, at.z);
        looks.setXYZW(index, glyph, size * (1 + ((of.grow ?? 1) - 1) * (1 - (1 - part) ** 2)), angle, of.flat ?? (of.flip ? Math.max(0.12, Math.abs(Math.cos(age * of.flip + phase))) : 1));
        tints.setXYZW(index, color.r, color.g, color.b, of.glow ?? 0);
        alphas.setX(index, age <= 0 ? 0 : Math.min(1, (1 - part) / fade));
      });
      geometry.setDrawRange(0, bits.length);
      for (const changed of [places, looks, tints, alphas]) changed.needsUpdate = true;
    },
    dispose() {
      sheet.dispose();
    },
  };
}
