import type { Beast } from "./chart.ts";

/** As tintas da gravura: a madeira entalhada aparece clara, e o resto é tinta. */
export type Ink = { ink: string; paper: string; dim: string; accent: string };
type Draw = (c: CanvasRenderingContext2D, ink: Ink, time: number) => void;

const oval = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, turn = 0) => (c.beginPath(), c.ellipse(x, y, w, h, turn, 0, 7));
/** Corpo de tinta com contorno entalhado. */
const body = (c: CanvasRenderingContext2D, { ink, paper }: Ink) => {
  c.fillStyle = ink;
  c.strokeStyle = paper;
  c.lineWidth = 0.05;
  c.fill();
  c.stroke();
};
const eye = (c: CanvasRenderingContext2D, { paper, ink }: Ink, x: number, y: number, size = 0.07, time = 0) => {
  const shut = Math.sin(time * 0.9 + x * 7) > 0.985;
  c.fillStyle = paper;
  oval(c, x, y, size, shut ? size * 0.15 : size);
  c.fill();
  if (shut) return;
  c.fillStyle = ink;
  oval(c, x + size * 0.25, y, size * 0.5, size * 0.5);
  c.fill();
};
const cuts = (c: CanvasRenderingContext2D, { paper }: Ink, lines: readonly (readonly [number, number, number, number, number, number])[]) => {
  c.strokeStyle = paper;
  c.lineWidth = 0.035;
  for (const [ax, ay, bx, by, x, y] of lines) {
    c.beginPath();
    c.moveTo(ax, ay);
    c.quadraticCurveTo(bx, by, x, y);
    c.stroke();
  }
};

/** Cada um cabe em um quadrado de lado um, com os pés em zero e a cabeça para cima, em y negativo. */
export const DRAW: Record<Beast, Draw> = {
  crab(c, ink, time) {
    c.strokeStyle = ink.paper;
    c.lineWidth = 0.05;
    for (const side of [-1, 1])
      for (let leg = 0; leg < 3; leg++) {
        c.beginPath();
        c.moveTo(side * 0.25, -0.2);
        c.lineTo(side * (0.42 + leg * 0.05), -0.26 + leg * 0.07);
        c.lineTo(side * (0.46 + leg * 0.03), 0);
        c.stroke();
      }
    for (const side of [-1, 1]) {
      const snap = 0.25 + Math.max(0, Math.sin(time * 5 + side)) * 0.25;
      c.beginPath();
      c.moveTo(side * 0.3, -0.3);
      c.lineTo(side * 0.44, -0.5);
      c.stroke();
      c.beginPath();
      c.arc(side * 0.45, -0.62, 0.13, -1.57 + snap, -1.57 - snap + 6.28);
      c.lineTo(side * 0.45, -0.62);
      c.closePath();
      c.fillStyle = ink.accent;
      c.fill();
    }
    oval(c, 0, -0.24, 0.34, 0.2);
    body(c, ink);
    cuts(c, ink, [[-0.2, -0.17, 0, -0.08, 0.2, -0.17]]);
    for (const x of [-0.1, 0.1]) {
      cuts(c, ink, [[x, -0.4, x, -0.45, x, -0.5]]);
      eye(c, ink, x, -0.53, 0.065, time);
    }
  },
  seal(c, ink, time) {
    c.beginPath();
    c.moveTo(-0.5, 0);
    c.quadraticCurveTo(-0.62, -0.2, -0.45, -0.16);
    c.quadraticCurveTo(-0.2, -0.3, -0.05, -0.62);
    c.quadraticCurveTo(0.02, -0.95, 0.24, -0.88);
    c.quadraticCurveTo(0.44, -0.84, 0.4, -0.66);
    c.quadraticCurveTo(0.3, -0.5, 0.32, 0);
    c.closePath();
    body(c, ink);
    cuts(c, ink, [[0.02, -0.4, 0.1, -0.2, 0.04, -0.04], [0.12, -0.44, 0.2, -0.24, 0.15, -0.04], [0.34, -0.68, 0.46, -0.7, 0.54, -0.76], [0.34, -0.66, 0.46, -0.65, 0.55, -0.66]]);
    eye(c, ink, 0.24, -0.74, 0.055, time);
    c.fillStyle = ink.accent;
    oval(c, 0.4, -0.72, 0.045, 0.035);
    c.fill();
  },
  gull(c, ink, time) {
    c.strokeStyle = ink.accent;
    c.lineWidth = 0.045;
    for (const x of [-0.04, 0.1]) {
      c.beginPath();
      c.moveTo(x, -0.2);
      c.lineTo(x, 0);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(-0.5, -0.34);
    c.quadraticCurveTo(-0.1, -0.1, 0.18, -0.3);
    c.quadraticCurveTo(0.34, -0.5, 0.3, -0.68);
    c.quadraticCurveTo(0.2, -0.86, 0.06, -0.72);
    c.quadraticCurveTo(0.04, -0.54, -0.5, -0.34);
    c.closePath();
    c.fillStyle = ink.paper;
    c.fill();
    c.strokeStyle = ink.ink;
    c.lineWidth = 0.03;
    for (const x of [-0.3, -0.18, -0.06]) {
      c.beginPath();
      c.moveTo(x, -0.36);
      c.quadraticCurveTo(x + 0.06, -0.3, x + 0.16, -0.3);
      c.stroke();
    }
    const open = Math.max(0, Math.sin(time * 2.1)) * 0.05;
    c.fillStyle = ink.accent;
    c.beginPath();
    c.moveTo(0.28, -0.72);
    c.lineTo(0.5, -0.68 - open);
    c.lineTo(0.29, -0.66);
    c.lineTo(0.47, -0.64 + open);
    c.lineTo(0.28, -0.6);
    c.fill();
    c.fillStyle = ink.ink;
    oval(c, 0.2, -0.7, 0.03, 0.035);
    c.fill();
  },
  octopus(c, ink, time) {
    c.strokeStyle = ink.accent;
    c.lineWidth = 0.09;
    c.lineCap = "round";
    for (let leg = 0; leg < 6; leg++) {
      const x = (leg - 2.5) * 0.17;
      const wave = Math.sin(time * 2.4 + leg) * 0.06;
      c.beginPath();
      c.moveTo(x * 0.5, -0.32);
      c.quadraticCurveTo(x * 1.1 + wave, -0.14, x * 1.25 - wave, 0);
      c.stroke();
    }
    c.lineCap = "butt";
    oval(c, 0, -0.56, 0.32, 0.36);
    body(c, ink);
    cuts(c, ink, [[-0.2, -0.72, -0.04, -0.88, 0.14, -0.8], [-0.24, -0.62, -0.18, -0.74, -0.12, -0.76]]);
    for (const x of [-0.11, 0.13]) eye(c, ink, x, -0.5, 0.09, time);
  },
  penguin(c, ink, time) {
    const flap = Math.sin(time * 3) * 0.1;
    for (const side of [-1, 1]) {
      oval(c, side * 0.27, -0.42, 0.07, 0.24, side * (-0.35 - flap));
      body(c, ink);
    }
    oval(c, 0, -0.45, 0.26, 0.45);
    body(c, ink);
    c.fillStyle = ink.paper;
    oval(c, 0.02, -0.34, 0.17, 0.3);
    c.fill();
    for (const x of [-0.07, 0.1]) eye(c, ink, x, -0.72, 0.05, time);
    c.fillStyle = ink.accent;
    c.beginPath();
    c.moveTo(-0.02, -0.66);
    c.lineTo(0.13, -0.6);
    c.lineTo(-0.01, -0.57);
    c.fill();
    for (const x of [-0.1, 0.1]) {
      oval(c, x, -0.01, 0.09, 0.035);
      c.fill();
    }
  },
  turtle(c, ink, time) {
    const peek = Math.sin(time * 0.8) * 0.04;
    oval(c, 0.44 + peek, -0.34, 0.12, 0.1);
    body(c, ink);
    eye(c, ink, 0.48 + peek, -0.37, 0.04, time);
    for (const x of [-0.24, 0.24]) {
      oval(c, x, -0.06, 0.1, 0.07);
      body(c, ink);
    }
    c.beginPath();
    c.moveTo(-0.44, -0.12);
    c.quadraticCurveTo(-0.38, -0.62, 0, -0.62);
    c.quadraticCurveTo(0.36, -0.6, 0.42, -0.12);
    c.closePath();
    body(c, ink);
    c.strokeStyle = ink.accent;
    c.lineWidth = 0.04;
    c.beginPath();
    for (const x of [-0.22, 0, 0.22]) {
      c.moveTo(x - 0.11, -0.3);
      c.lineTo(x, -0.4);
      c.lineTo(x + 0.11, -0.3);
      c.lineTo(x, -0.2);
      c.closePath();
    }
    c.stroke();
  },
};
export function drawBeast(c: CanvasRenderingContext2D, beast: Beast, x: number, y: number, size: number, ink: Ink, time: number, flip = false) {
  c.save();
  c.translate(x, y);
  c.scale(flip ? -size : size, size);
  DRAW[beast](c, ink, time);
  c.restore();
}
