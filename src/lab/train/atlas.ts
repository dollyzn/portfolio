import { dice } from "./route.ts";

/**
 * Tudo que passa pela janela, recortado em papel escuro e guardado em uma folha só. O
 * vermelho diz o tom da silhueta e o verde, onde há luz acesa: as cores vêm depois, da
 * hora do dia. Cada figura ocupa a caixa dela de 0 a 1, com o pé embaixo.
 */
type Brush = CanvasRenderingContext2D;
const COLUMNS = 8;
const ROWS = 5;
const SIDE = 256;
const EDGE = 6;
const dark = (tone: number) => `rgb(${Math.round(tone * 255)} 0 0)`;
const lamp = (light: number) => `rgb(60 ${Math.round(light * 255)} 0)`;

const shape = (paint: Brush, points: readonly (readonly [number, number])[], tone = 0.3) => {
  paint.fillStyle = dark(tone);
  paint.beginPath();
  points.forEach(([x, y], at) => (at ? paint.lineTo(x, 1 - y) : paint.moveTo(x, 1 - y)));
  paint.fill();
};
const box = (paint: Brush, x: number, y: number, wide: number, tall: number, tone = 0.3) => {
  paint.fillStyle = dark(tone);
  paint.fillRect(x, 1 - y - tall, wide, tall);
};
const lit = (paint: Brush, x: number, y: number, wide: number, tall: number, light = 1) => {
  paint.fillStyle = lamp(light);
  paint.fillRect(x, 1 - y - tall, wide, tall);
};
const glow = (paint: Brush, x: number, y: number, size: number, light = 1) => {
  paint.fillStyle = lamp(light);
  paint.beginPath();
  paint.arc(x, 1 - y, size, 0, 7);
  paint.fill();
};
const leafy =
  (seed: number, { wide = 0.46, low = 0.2, tall = 0.95 } = {}) =>
  (paint: Brush) => {
    const random = dice(seed);
    shape(paint, [[0.475, 0], [0.49, low + 0.15], [0.52, low + 0.15], [0.54, 0]], 0.2);
    for (let at = 0; at < 42; at++) {
      const [angle, far] = [random() * 7, Math.sqrt(random())];
      const y = low + (tall - low) * (0.5 + Math.sin(angle) * far * 0.42);
      paint.fillStyle = dark(0.22 + 0.2 * ((y - low) / (tall - low)) + random() * 0.08);
      paint.beginPath();
      paint.arc(0.5 + Math.cos(angle) * far * wide * 0.72, 1 - y, 0.05 + random() * 0.085, 0, 7);
      paint.fill();
    }
  };
const pine = (seed: number, wide: number) => (paint: Brush) => {
  const random = dice(seed);
  box(paint, 0.485, 0, 0.03, 0.2, 0.18);
  for (let at = 0; at < 9; at++) {
    const [y, half] = [0.1 + at * 0.095, wide * (1 - at / 9.6)];
    shape(paint, [[0.5 - half * (0.86 + random() * 0.2), y], [0.5, y + 0.2], [0.5 + half * (0.86 + random() * 0.2), y], [0.5, y + 0.03]], 0.2 + at * 0.02);
  }
};
const house = (seed: number, { tall = 0.5, roof = 0.34, wide = 0.84 } = {}) => (paint: Brush) => {
  const random = dice(seed);
  const left = (1 - wide) / 2;
  box(paint, left + 0.05, 0, wide - 0.1, tall, 0.34);
  shape(paint, [[left, tall - 0.01], [left + wide * 0.24, tall + roof], [left + wide * 0.76, tall + roof], [left + wide, tall - 0.01]], 0.22);
  box(paint, left + wide * 0.62, tall + roof * 0.5, 0.07, roof * 0.85, 0.26);
  const count = 3;
  for (let at = 0; at < count; at++) if (random() < 0.75 || !at) lit(paint, left + 0.14 + at * (wide - 0.22) / count, tall * 0.34, 0.11, tall * 0.34, 0.7 + random() * 0.3);
};
const tower = (seed: number, columns: number, rows: number, wide: number, top: number) => (paint: Brush) => {
  const random = dice(seed);
  const left = (1 - wide) / 2;
  box(paint, left, 0, wide, 0.9, 0.3);
  box(paint, left + wide * 0.2, 0.9, wide * top, 0.05, 0.26);
  if (seed % 2) {
    box(paint, 0.495, 0.9, 0.012, 0.1, 0.26);
    glow(paint, 0.5, 0.985, 0.012, 0.9);
  }
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) if (random() < 0.42) lit(paint, left + wide * 0.09 + (column * wide * 0.86) / columns, 0.05 + (row * 0.83) / rows, (wide * 0.5) / columns, 0.46 / rows, 0.35 + random() ** 2 * 0.65);
};
const person = (lean: number) => (paint: Brush) => {
  shape(paint, [[0.4, 0], [0.43, 0.42], [0.57, 0.42], [0.6, 0], [0.53, 0], [0.5, 0.34], [0.47, 0]], 0.16);
  shape(paint, [[0.36, 0.38], [0.38 + lean, 0.78], [0.62 + lean, 0.78], [0.64, 0.38]], 0.2);
  paint.fillStyle = dark(0.2);
  paint.beginPath();
  paint.ellipse(0.5 + lean, 0.12, 0.085, 0.1, 0, 0, 7);
  paint.fill();
  box(paint, 0.64, 0.05, 0.14, 0.2, 0.24);
};
const beast = (grazing: boolean) => (paint: Brush) => {
  for (const x of [0.22, 0.3, 0.64, 0.71]) box(paint, x, 0, 0.035, 0.5, 0.15);
  shape(paint, [[0.18, 0.44], [0.2, 0.66], [0.46, 0.62], [0.72, 0.68], [0.76, 0.46], [0.5, 0.4]], 0.18);
  shape(paint, grazing ? [[0.68, 0.64], [0.78, 0.6], [0.92, 0.2], [0.98, 0.1], [0.88, 0.08], [0.82, 0.22], [0.7, 0.46]] : [[0.66, 0.6], [0.8, 0.92], [0.84, 1], [0.87, 0.93], [0.98, 0.8], [0.95, 0.75], [0.85, 0.79], [0.77, 0.5]], 0.18);
  shape(paint, [[0.19, 0.64], [0.1, 0.52], [0.08, 0.22], [0.14, 0.3], [0.17, 0.5]], 0.14);
};

/** O nome, a figura e a proporção dela: largura sobre altura. */
const FIGURES = {
  tree1: [leafy(3), 1], tree2: [leafy(8, { wide: 0.5, low: 0.12 }), 1.05], tree3: [leafy(21, { wide: 0.3, low: 0.1, tall: 0.98 }), 0.8], tree4: [leafy(34, { wide: 0.6, low: 0.34, tall: 0.9 }), 1.3],
  pine1: [pine(2, 0.24), 0.8], pine2: [pine(9, 0.3), 0.8], pine3: [pine(14, 0.19), 0.7], bush: [leafy(5, { wide: 0.66, low: 0, tall: 0.9 }), 2],
  house1: [house(4), 1.5], house2: [house(11, { tall: 0.58, roof: 0.24 }), 1.3], house3: [house(23, { tall: 0.42, roof: 0.42 }), 1.7], barn: [(paint: Brush) => { box(paint, 0.1, 0, 0.56, 0.5, 0.3); shape(paint, [[0.06, 0.48], [0.18, 0.74], [0.38, 0.84], [0.58, 0.74], [0.7, 0.48]], 0.22); box(paint, 0.74, 0, 0.16, 0.8, 0.26); glow(paint, 0.82, 0.8, 0.08, 0); paint.fillStyle = dark(0.22); paint.beginPath(); paint.arc(0.82, 0.2, 0.08, 0, 7); paint.fill(); lit(paint, 0.34, 0.1, 0.09, 0.2, 0.9); }, 1.5],
  church: [(paint: Brush) => { box(paint, 0.34, 0, 0.56, 0.34, 0.3); shape(paint, [[0.3, 0.33], [0.42, 0.52], [0.84, 0.52], [0.94, 0.33]], 0.22); box(paint, 0.14, 0, 0.2, 0.62, 0.34); shape(paint, [[0.11, 0.61], [0.24, 0.95], [0.37, 0.61]], 0.2); box(paint, 0.236, 0.93, 0.01, 0.07, 0.2); lit(paint, 0.205, 0.42, 0.07, 0.12, 0.9); for (const x of [0.45, 0.58, 0.71]) lit(paint, x, 0.1, 0.05, 0.14, 0.7); }, 1],
  tower1: [tower(3, 5, 16, 0.52, 0.5), 0.6], tower2: [tower(8, 8, 11, 0.8, 0.3), 1], tower3: [tower(15, 4, 20, 0.36, 0.6), 0.5], tower4: [tower(22, 9, 7, 0.9, 0.7), 1.5], tower5: [tower(31, 6, 13, 0.64, 0.4), 0.8],
  chimneys: [(paint: Brush) => { box(paint, 0.02, 0, 0.96, 0.26, 0.28); for (let at = 0; at < 4; at++) shape(paint, [[0.02 + at * 0.16, 0.25], [0.02 + at * 0.16, 0.38], [0.18 + at * 0.16, 0.25]], 0.24); for (const [x, tall] of [[0.72, 0.92], [0.86, 0.78]]) { shape(paint, [[x - 0.035, 0], [x - 0.022, tall], [x + 0.022, tall], [x + 0.035, 0]], 0.22); glow(paint, x, tall, 0.014, 1); } for (let at = 0; at < 7; at++) lit(paint, 0.05 + at * 0.09, 0.08, 0.05, 0.07, at % 3 ? 0.8 : 0.3); }, 1.5],
  crane: [(paint: Brush) => { box(paint, 0.3, 0, 0.035, 0.92, 0.22); box(paint, 0.04, 0.8, 0.94, 0.026, 0.22); paint.strokeStyle = dark(0.22); paint.lineWidth = 0.008; paint.beginPath(); paint.moveTo(0.06, 0.18); paint.lineTo(0.32, 0.04); paint.lineTo(0.96, 0.18); paint.moveTo(0.8, 0.18); paint.lineTo(0.8, 0.52); paint.stroke(); box(paint, 0.05, 0.7, 0.1, 0.1, 0.2); glow(paint, 0.317, 0.95, 0.014, 1); glow(paint, 0.97, 0.83, 0.011, 1); }, 1],
  tank: [(paint: Brush) => { for (const x of [0.24, 0.48, 0.72]) box(paint, x, 0, 0.03, 0.58, 0.2); box(paint, 0.16, 0.54, 0.68, 0.28, 0.28); shape(paint, [[0.12, 0.81], [0.5, 1], [0.88, 0.81]], 0.22); glow(paint, 0.5, 0.97, 0.018, 0.9); }, 0.7],
  mill: [(paint: Brush) => { shape(paint, [[0.48, 0], [0.49, 0.62], [0.51, 0.62], [0.52, 0]], 0.34); for (const turn of [0.5, 2.594, 4.689]) { paint.save(); paint.translate(0.5, 0.38); paint.rotate(turn); paint.fillStyle = dark(0.38); paint.fillRect(-0.011, -0.37, 0.022, 0.37); paint.restore(); } glow(paint, 0.5, 0.63, 0.013, 1); }, 0.9],
  lighthouse: [(paint: Brush) => { shape(paint, [[0.3, 0], [0.38, 0.16], [0.64, 0.16], [0.74, 0]], 0.16); shape(paint, [[0.42, 0.14], [0.455, 0.84], [0.545, 0.84], [0.58, 0.14]], 0.42); box(paint, 0.43, 0.83, 0.14, 0.02, 0.2); lit(paint, 0.463, 0.85, 0.074, 0.07, 1); shape(paint, [[0.44, 0.92], [0.5, 0.985], [0.56, 0.92]], 0.2); }, 0.7],
  boat: [(paint: Brush) => { shape(paint, [[0.06, 0.24], [0.16, 0.04], [0.84, 0.04], [0.97, 0.3]], 0.2); box(paint, 0.3, 0.22, 0.24, 0.22, 0.28); box(paint, 0.6, 0.2, 0.014, 0.7, 0.2); lit(paint, 0.34, 0.3, 0.05, 0.08, 1); lit(paint, 0.44, 0.3, 0.05, 0.08, 1); glow(paint, 0.607, 0.9, 0.022, 1); }, 1.5],
  pole: [(paint: Brush) => { box(paint, 0.48, 0, 0.04, 1, 0.14); box(paint, 0.2, 0.9, 0.6, 0.02, 0.14); box(paint, 0.28, 0.82, 0.44, 0.016, 0.14); for (const x of [0.22, 0.48, 0.76]) box(paint, x, 0.91, 0.025, 0.04, 0.3); }, 0.34],
  light: [(paint: Brush) => { box(paint, 0.475, 0, 0.05, 0.86, 0.14); shape(paint, [[0.2, 0.86], [0.34, 0.96], [0.66, 0.96], [0.8, 0.86]], 0.16); lit(paint, 0.26, 0.82, 0.48, 0.045, 1); }, 0.5],
  bench: [(paint: Brush) => { box(paint, 0.06, 0.4, 0.88, 0.09, 0.2); box(paint, 0.06, 0.62, 0.88, 0.2, 0.22); box(paint, 0.14, 0, 0.05, 0.42, 0.14); box(paint, 0.8, 0, 0.05, 0.42, 0.14); }, 2],
  board: [(paint: Brush) => { box(paint, 0.16, 0, 0.03, 0.6, 0.14); box(paint, 0.8, 0, 0.03, 0.6, 0.14); box(paint, 0.06, 0.56, 0.88, 0.36, 0.2); lit(paint, 0.09, 0.6, 0.82, 0.28, 0.55); paint.fillStyle = dark(0.2); paint.beginPath(); paint.arc(0.2, 0.26, 0.05, 0, 7); paint.fill(); box(paint, 0.3, 0.76, 0.5, 0.03, 0.2); box(paint, 0.3, 0.68, 0.34, 0.03, 0.2); }, 1.6],
  person1: [person(0), 0.5], person2: [person(0.03), 0.5],
  horse1: [beast(true), 1.35], horse2: [beast(false), 1.3],
  fire: [(paint: Brush) => { shape(paint, [[0.1, 0], [0.44, 0.9], [0.56, 0], [0.48, 0]], 0.3); shape(paint, [[0.44, 0.9], [0.56, 0], [0.3, 0]], 0.24); glow(paint, 0.78, 0.1, 0.07, 1); glow(paint, 0.79, 0.2, 0.035, 0.8); }, 1.4],
  wagon: [(paint: Brush) => { box(paint, 0, 0.12, 1, 0.84, 0.16); box(paint, 0, 0.44, 1, 0.02, 0.4); for (let at = 0; at < 5; at++) lit(paint, 0.05 + at * 0.19, 0.5, 0.14, 0.3, at === 3 ? 0.5 : 0.95); box(paint, 0.1, 0, 0.14, 0.14, 0.08); box(paint, 0.76, 0, 0.14, 0.14, 0.08); }, 4.4],
  truss: [(paint: Brush) => { box(paint, 0.46, 0, 0.08, 1, 0.13); paint.strokeStyle = dark(0.13); paint.lineWidth = 0.035; paint.beginPath(); paint.moveTo(0.5, 0.02); paint.lineTo(0.02, 0.98); paint.moveTo(0.5, 0.02); paint.lineTo(0.98, 0.98); paint.stroke(); }, 1],
  cypress: [(paint: Brush) => { paint.fillStyle = dark(0.24); paint.beginPath(); paint.ellipse(0.5, 0.48, 0.13, 0.46, 0, 0, 7); paint.fill(); box(paint, 0.48, 0, 0.04, 0.12, 0.18); }, 0.5],
  reeds: [(paint: Brush) => { const random = dice(77); for (let at = 0; at < 34; at++) { const x = 0.04 + random() * 0.92; const tall = 0.4 + random() * 0.55; shape(paint, [[x - 0.008, 0], [x + (random() - 0.5) * 0.1, tall], [x + 0.008, 0]], 0.18 + random() * 0.14); } }, 2.4],
} as const satisfies Record<string, readonly [(paint: Brush) => void, number]>;

export type Figure = keyof typeof FIGURES;
const NAMES = Object.keys(FIGURES) as Figure[];
export const ratioOf = (figure: Figure) => FIGURES[figure][1];
/** O canto e o tamanho de uma figura na folha, de 0 a 1, com o zero embaixo. */
export function placeOf(figure: Figure) {
  const at = NAMES.indexOf(figure);
  return { x: ((at % COLUMNS) * SIDE + EDGE) / (COLUMNS * SIDE), y: 1 - (Math.floor(at / COLUMNS) * SIDE + SIDE - EDGE) / (ROWS * SIDE), wide: (SIDE - EDGE * 2) / (COLUMNS * SIDE), tall: (SIDE - EDGE * 2) / (ROWS * SIDE) };
}
export function paintAtlas() {
  if (NAMES.length > COLUMNS * ROWS) throw new Error("atlas");
  const sheet = Object.assign(document.createElement("canvas"), { width: COLUMNS * SIDE, height: ROWS * SIDE });
  const paint = sheet.getContext("2d")!;
  NAMES.forEach((name, at) => {
    paint.save();
    paint.translate((at % COLUMNS) * SIDE + EDGE, Math.floor(at / COLUMNS) * SIDE + EDGE);
    paint.scale(SIDE - EDGE * 2, SIDE - EDGE * 2);
    paint.beginPath();
    paint.rect(0, 0, 1, 1);
    paint.clip();
    (FIGURES[name][0] as (paint: Brush) => void)(paint);
    paint.restore();
  });
  return sheet;
}
