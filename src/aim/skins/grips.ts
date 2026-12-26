import type { Brush } from "./brush";
import { seeded } from "./paint";
import type { Paint } from "./sheet";

/** Os acabamentos de cabo e coronha. Todos se repetem sem emenda: o que sai de um lado entra pelo outro. */

const SIDES = [-1, 0, 1];
/** Pinta também nas voltas vizinhas, para o que cruza a borda continuar do outro lado. */
const around = ({ w, h }: Brush, x: number, y: number, act: (x: number, y: number) => void) => {
  for (const i of SIDES) for (const j of SIDES) act(x + i * w, y + j * h);
};

/** Plástico texturizado, com bolinhas para a mão não escorregar. */
export const polymer = (color: string, dot = color): Paint => (b) => {
  b.base({ color, rough: 0.72, metal: 0.05, height: 0.3 });
  b.grain(0.07, 5, 0.6);
  const step = b.w / 22;
  for (let y = 0; y < 22; y++)
    for (let x = 0; x < 22; x++) {
      const [cx, cy] = [(x + (y % 2 ? 0.75 : 0.25)) * step, (y + 0.5) * step];
      b.faint(0.35, () => b.fill((p) => p.arc(cx, cy, step * 0.2, 0, 7), { color: dot }));
      b.dome(cx, cy, step * 0.45, 0.28);
    }
};

/** Tubos lado a lado, com anéis: cartilagem. */
export const cartilage: Paint = (b) => {
  b.base({ color: "#080c0e", rough: 0.4, metal: 0.4, height: 0.15 });
  const step = b.w / 8;
  for (let x = 0; x < 8; x++) {
    b.rect(x * step + step * 0.12, 0, step * 0.76, b.h, { color: "#1a2226", height: 0.5, rough: 0.28, metal: 0.5 });
    for (let y = 0; y < 24; y++) b.dome((x + 0.5) * step, ((y + (x % 2) / 2 + 0.25) * b.h) / 24, step * 0.42, 0.34);
    b.faint(0.4, () => b.rect(x * step + step * 0.32, 0, step * 0.1, b.h, { color: "#90a7b0" }));
  }
};

/** Fibra de carbono trançada. */
export const carbon = (dark: string, light: string): Paint => (b) => {
  b.base({ color: dark, rough: 0.34, metal: 0.4, height: 0.4 });
  const cell = b.w / 16;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const over = (x + y) % 4 < 2;
      b.rect(x * cell, y * cell, cell, cell, { color: over ? light : dark, height: over ? 0.55 : 0.4, rough: over ? 0.26 : 0.42, metal: 0.4 });
      for (let i = 0; i < 4; i++) b.rect(x * cell + (over ? 0 : (i * cell) / 4), y * cell + (over ? (i * cell) / 4 : 0), over ? cell : cell / 14, over ? cell / 14 : cell, { color: "rgba(0,0,0,.35)" });
    }
};

/** Madeira envernizada, com os veios correndo de ponta a ponta. */
export const wood = (color: string, dark: string): Paint => (b) => {
  const random = seeded(12);
  b.base({ color, rough: 0.42, height: 0.5 });
  for (let i = 0; i < 46; i++) {
    const y = random() * b.h;
    // Vizinhos ondulam quase juntos: veio de madeira não se cruza.
    const swing = 5 * b.u;
    const turn = Math.sin((y / b.h) * Math.PI * 2) * 1.2;
    const width = (0.3 + random() * 1.6) * b.u;
    around(b, 0, y, (x, at) => {
      if (x !== 0) return;
      b.faint(0.25 + random() * 0.5, () =>
        b.stroke((p) => {
          p.moveTo(0, at + Math.sin(turn) * swing);
          for (let k = 1; k <= 24; k++) p.lineTo((k / 24) * b.w, at + Math.sin((k / 24) * Math.PI * 2 + turn) * swing);
        }, width, { color: dark, height: 0.3, rough: 0.6 }),
      );
    });
  }
};

/** Tábuas em pixels, como cabo de ferramenta de mundo de blocos. */
export const planks: Paint = (b) => {
  const random = seeded(16);
  const dots = 32;
  const size = b.w / dots;
  b.base({ color: "#4a2f15", rough: 0.85, height: 0.5 });
  const tones = ["#4a2f15", "#573a1c", "#3d2611", "#654422"];
  for (let y = 0; y < dots; y++)
    for (let x = 0; x < dots; x++) {
      const gap = y % 8 === 7 || x === (Math.floor(y / 8) % 2 ? 4 : 20);
      b.rect(x * size, y * size, size + 0.5, size + 0.5, { color: gap ? "#2e1c0b" : tones[Math.floor(random() * 4)], height: gap ? 0.15 : 0.45 + random() * 0.25, rough: 0.85 });
    }
};

export const camo: Paint = (b) => {
  const random = seeded(77);
  const dots = 64;
  const size = b.w / dots;
  b.base({ color: "#3b3f2a", rough: 0.85, height: 0.5 });
  for (const color of ["#23271a", "#55573a", "#171a11"])
    for (let i = 0; i < 9; i++) {
      let [x, y] = [Math.floor(random() * dots), Math.floor(random() * dots)];
      for (let j = 0; j < 24; j++) {
        around(b, x * size, y * size, (cx, cy) => b.rect(cx, cy, size * 4, size * 2, { color }));
        x = (x + Math.floor(random() * 7) - 3 + dots) % dots;
        y = (y + Math.floor(random() * 5) - 2 + dots) % dots;
      }
    }
  for (let i = 0; i < 900; i++) b.dome(random() * b.w, random() * b.h, b.u * 1.6, 0.25);
};

/** Lona, com a trama à mostra. */
export const canvas = (color: string, dark: string): Paint => (b) => {
  b.base({ color, rough: 0.92, height: 0.4 });
  const cell = b.w / 48;
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) if ((x + y) % 2) b.rect(x * cell, y * cell, cell, cell, { color: dark, height: 0.62, rough: 0.95 });
  b.faint(0.35, () => b.rect(0, 0, b.w, b.h, { color }));
  b.grain(0.1, 3);
};

/** Tricô, ponto a ponto, com floco de neve. */
export const knit: Paint = (b) => {
  b.base({ color: "#0d4a28", rough: 0.95, height: 0.2 });
  const cols = 24;
  const rows = 30;
  const [cw, ch] = [b.w / cols, b.h / rows];
  const flake = ["...#....", ".#.#.#..", "..###...", "#######.", "..###...", ".#.#.#..", "...#....", "........"];
  for (let y = -1; y <= rows; y++)
    for (let x = 0; x < cols; x++) {
      const row = (y + rows) % rows;
      const white = row === 9 || row === 19 ? x % 2 === 0 : row < 9 ? flake[row - 1]?.[x % 8] === "#" : false;
      const red = row === 10 || row === 18 || row === 0;
      const color = white ? "#f1efe6" : red ? "#b01624" : row > 10 && row < 18 ? "#12603a" : "#0d4a28";
      for (const side of [-1, 1])
        b.at((x + 0.5 + side * 0.23) * cw, (y + 0.5) * ch, side * -0.42, () => {
          b.fill((p) => p.ellipse(0, 0, cw * 0.22, ch * 0.66, 0, 0, 7), { color, height: 0.72, rough: 0.95 });
          b.stroke((p) => { p.moveTo(0, -ch * 0.5); p.lineTo(0, ch * 0.5); }, cw * 0.05, { color: "rgba(0,0,0,.25)" });
        });
    }
};

/** Couro de dragão: escamas pequenas e escuras. */
export const leather: Paint = (b) => {
  b.base({ color: "#1c0405", rough: 0.55, height: 0.2 });
  const cols = 10;
  const rows = 14;
  const [cw, ch] = [b.w / cols, b.h / rows];
  for (let y = -2; y <= rows; y++)
    for (let x = -1; x <= cols; x++) {
      const cx = (x + (Math.abs(y) % 2 ? 1 : 0.5)) * cw;
      const cy = y * ch;
      const tone = b.color.createLinearGradient(0, cy, 0, cy + ch * 1.7);
      tone.addColorStop(0, "#2a0607");
      tone.addColorStop(1, "#7a1414");
      const scale = new Path2D();
      scale.moveTo(cx - cw * 0.5, cy);
      scale.quadraticCurveTo(cx - cw * 0.5, cy + ch * 1.2, cx, cy + ch * 1.75);
      scale.quadraticCurveTo(cx + cw * 0.5, cy + ch * 1.2, cx + cw * 0.5, cy);
      b.fill(scale, { color: tone, height: 0.55, rough: 0.42 });
      b.dome(cx, cy + ch * 1.1, cw * 0.4, 0.35);
      b.stroke(scale, cw * 0.05, { color: "#0c0102", height: 0.1, rough: 0.8 });
    }
};

export const waves: Paint = (b) => {
  b.base({ color: "#021624", rough: 0.4, metal: 0.2, height: 0.35 });
  const step = b.w / 5;
  for (let row = -1; row <= 10; row++)
    for (let col = -1; col <= 5; col++) {
      const cx = (col + (Math.abs(row) % 2 ? 0.5 : 0)) * step;
      const cy = (row + 1) * step * 0.5;
      [["#03202f", 0.5], ["#063547", 0.38], ["#03202f", 0.27], ["#0a4f5f", 0.16]].forEach(([color, size], i) => {
        b.fill((p) => p.arc(cx, cy, step * (size as number), 0, 7), { color: color as string, height: 0.42 + i * 0.12, rough: 0.35, metal: 0.2 });
        b.stroke((p) => p.arc(cx, cy, step * (size as number), 0, 7), step * 0.018, { color: "#1d7f8a", height: 0.35 + i * 0.12, rough: 0.3 });
      });
    }
};

/** A grade do chão de um pôr do sol dos anos 80. */
export const grid: Paint = (b) => {
  b.base({ color: "#170732", rough: 0.4, metal: 0.4, height: 0.5 });
  const step = b.w / 4;
  for (let i = 0; i <= 4; i++)
    for (const [width, alpha, glow] of [[6, 0.25, "#3a0a4c"], [1.3, 1, "#a3216f"]] as const)
      b.faint(alpha, () => {
        b.rect(i * step - (width * b.u) / 4, 0, (width * b.u) / 2, b.h, { color: "#8a1c62", glow, height: 0.35, rough: 0.4 });
        b.rect(0, i * step - (width * b.u) / 4, b.w, (width * b.u) / 2, { color: "#8a1c62", glow, height: 0.35, rough: 0.4 });
      });
};

/** Placa de circuito: trilhas em ângulo reto e pontos de solda. */
export const circuit: Paint = (b) => {
  const random = seeded(404);
  b.base({ color: "#06130b", rough: 0.55, metal: 0.1, height: 0.4 });
  const cells = 12;
  const step = b.w / cells;
  for (let i = 0; i < 34; i++) {
    let [x, y] = [Math.floor(random() * cells), Math.floor(random() * cells)];
    const live = random() < 0.12;
    const trace = [[x, y]];
    for (let k = 0; k < 4; k++) {
      const long = 1 + Math.floor(random() * 3);
      if (k % 2) y += random() < 0.5 ? long : -long;
      else x += random() < 0.5 ? long : -long;
      trace.push([x, y]);
    }
    const ink = live ? { color: "#3fbf6c", glow: "#1f8a44", height: 0.62, rough: 0.35 } : { color: "#0f3a20", height: 0.6, rough: 0.35, metal: 0.5 };
    around(b, 0, 0, (dx, dy) => {
      b.stroke((p) => trace.forEach(([tx, ty], k) => (k ? p.lineTo(dx + (tx + 0.5) * step, dy + (ty + 0.5) * step) : p.moveTo(dx + (tx + 0.5) * step, dy + (ty + 0.5) * step))), step * 0.11, ink);
      for (const [tx, ty] of [trace[0], trace[4]]) b.fill((p) => p.arc(dx + (tx + 0.5) * step, dy + (ty + 0.5) * step, step * 0.2, 0, 7), { ...ink, height: 0.75, metal: 0.8 });
    });
  }
};

/** Pele de bicho do fundo do mar, com pontos que acendem. */
export const spores: Paint = (b) => {
  const random = seeded(1100);
  b.base({ color: "#050a1c", rough: 0.3, metal: 0.2, height: 0.35 });
  for (let i = 0; i < 90; i++) {
    const [x, y, size] = [random() * b.w, random() * b.h, (3 + random() * 9) * b.u];
    around(b, x, y, (cx, cy) => {
      b.haze(cx, cy, size * 1.3, "20,60,120", 0.35);
      b.dome(cx, cy, size, 0.45);
    });
  }
  for (let i = 0; i < 46; i++) {
    const [x, y] = [random() * b.w, random() * b.h];
    const pink = random() < 0.35;
    around(b, x, y, (cx, cy) => b.haze(cx, cy, (2 + random() * 3) * b.u, pink ? "255,80,205" : "70,235,255", 0.95, true));
  }
};

/** Casca de nave: hexágonos de metal com luz na fresta. */
export const cells: Paint = (b) => {
  b.base({ color: "#0b2a1e", rough: 0.5, metal: 0.2, height: 0.12, glow: "#0f5c38" });
  const cols = 6;
  const rows = 7 - 1;
  const [cw, ch] = [b.w / cols, b.h / rows];
  const random = seeded(51);
  for (let y = -1; y <= rows; y++)
    for (let x = -1; x <= cols; x++) {
      const [cx, cy] = [(x + ((y + rows) % 2 ? 1 : 0.5)) * cw, (y + 0.5) * ch];
      const tone = 34 + Math.round(random() * 16);
      b.fill((p) => {
        for (let k = 0; k < 6; k++) {
          const turn = (k / 6) * Math.PI * 2 + Math.PI / 6;
          p.lineTo(cx + Math.cos(turn) * cw * 0.54, cy + Math.sin(turn) * ch * 0.62);
        }
        p.closePath();
      }, { color: `rgb(${tone},${tone + 8},${tone + 20})`, height: 0.6, rough: 0.3, metal: 0.95 });
      b.dome(cx, cy, cw * 0.42, 0.2);
    }
};
