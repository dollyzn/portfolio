import { drawBeast } from "./beasts";
import { shine, drawMoon } from "./sets";
import type { Prop } from "./tales";

type Paint = CanvasRenderingContext2D;
const blob = (paint: Paint, x: number, y: number, rx: number, ry: number, turn = 0) => {
  paint.beginPath();
  paint.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, 7);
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

const DRAW: Partial<Record<Prop["kind"], (paint: Paint, prop: Prop) => void>> = {
  /** Uma bola de penugem com bico e duas asas que ainda não servem para nada. */
  chick(paint, { act }) {
    const { head, open, low, air, a, eye } = act;
    paint.lineWidth = 2.6;
    if (!air && low < 0.5)
      for (const x of [-5, 5]) {
        paint.beginPath();
        paint.moveTo(x, -9);
        paint.lineTo(x, -1.5);
        paint.lineTo(x + 6, -1.5);
        paint.stroke();
      }
    const y = -23 + low * 8;
    blob(paint, 0, y, 18 + low * 3, 16 - low * 3);
    for (let tuft = 0; tuft < 9; tuft++) blob(paint, Math.cos(tuft * 0.7) * 16, y + Math.sin(tuft * 0.7) * 14, 4.5, 3.4, tuft * 0.7);
    paint.save();
    paint.translate(-6, y - 2);
    paint.rotate(-0.2 - (air ? 0.6 + a * 0.8 : 0));
    blob(paint, -9, 2, 12, 6);
    paint.restore();
    paint.save();
    paint.translate(10, y - 15 + low * 7);
    paint.rotate(head * 0.5);
    blob(paint, 0, 0, 12.5, 11.5);
    for (const turn of [-0.35, 0, 0.35]) blob(paint, Math.sin(turn) * 13 - 1, -Math.cos(turn) * 13, 1.5, 4.5, turn);
    for (const side of [-1, 1]) {
      paint.save();
      paint.translate(9, 1);
      paint.rotate(side * open * 0.5);
      shape(paint, () => [[0, side < 0 ? -4.5 : 4], [12, side < 0 ? 0.5 : 1], [0, 1]].forEach(([x, py]) => paint.lineTo(x, py)));
      paint.restore();
    }
    cut(paint, () => {
      if (eye > 0.3) return blob(paint, 4, -2.5, 2.6, 2.6);
      paint.lineWidth = 1.6;
      paint.beginPath();
      paint.arc(4, -4, 3, 0.3, 2.8);
      paint.stroke();
    });
    paint.restore();
  },
  egg(paint, { part }) {
    shape(paint, () => {
      paint.moveTo(-19, -18);
      paint.bezierCurveTo(-20, -40, -9, -54, 0, -54);
      paint.bezierCurveTo(9, -54, 20, -40, 19, -18);
      paint.bezierCurveTo(17, 2, -17, 2, -19, -18);
    });
    if (part <= 0.02) return;
    cut(paint, () => {
      paint.lineWidth = 2.6;
      paint.beginPath();
      const steps = [[-20, -30], [-12, -24], [-7, -33], [0, -25], [6, -34], [12, -26], [20, -31]];
      const count = Math.ceil(part * (steps.length - 1)) + 1;
      steps.slice(0, count).forEach(([x, y]) => paint.lineTo(x, y));
      paint.stroke();
    });
  },
  log(paint) {
    blob(paint, 0, -24, 25, 25);
    shape(paint, () => paint.rect(-6, -50, 12, 7));
    cut(paint, () => {
      paint.lineWidth = 2;
      for (const size of [17, 10.5, 4.5]) {
        paint.beginPath();
        paint.ellipse(1, -24, size, size * 0.94, 0.3, 0, 5.6);
        paint.stroke();
      }
    });
  },
  cap(paint, { show }) {
    const tall = 74 * show;
    shape(paint, () => {
      paint.moveTo(-36, 0);
      paint.quadraticCurveTo(-28, -tall * 0.5, -34, -tall * 0.8);
      paint.lineTo(-22, -tall * 0.8);
      paint.quadraticCurveTo(-20, -tall * 0.5, -23, 0);
    });
    shape(paint, () => {
      paint.moveTo(-76 * show, -tall * 0.78);
      paint.bezierCurveTo(-62 * show, -tall * 1.55, 24 * show, -tall * 1.55, 44 * show, -tall * 0.78);
      paint.quadraticCurveTo(-16, -tall * 0.98, -76 * show, -tall * 0.78);
    });
    cut(paint, () => [[-46, 1.02, 6], [-20, 1.2, 8], [8, 1.06, 6]].forEach(([x, y, r]) => blob(paint, x * show, -tall * y, r * show, r * 0.8 * show)));
  },
  kitten(paint, { act }) {
    const { low, head, open, eye, time, step } = act;
    const tail = Math.sin(time * 1.6) * 8;
    paint.lineWidth = 7;
    paint.beginPath();
    paint.moveTo(-18, -8);
    paint.bezierCurveTo(-44, -4, -46 + low * 20, -32 + low * 28, -34 + tail * (1 - low) + low * 46, -46 + low * 42);
    paint.stroke();
    const tall = 1 - low * 0.55;
    shape(paint, () => {
      paint.moveTo(-24 - low * 7, 0);
      paint.bezierCurveTo(-28 - low * 7, -30 * tall, -10, -44 * tall, 6, -44 * tall);
      paint.bezierCurveTo(20, -40 * tall, 20 + low * 12, -14, 19 + low * 9, 0);
    });
    if (low < 0.5) for (const x of [8, 16]) shape(paint, () => paint.rect(x - 4 + Math.sin(step + x) * 5, -20, 7.5, 20));
    paint.save();
    paint.translate(11 + low * 8, -52 + low * 36);
    paint.rotate(head * 0.22 + low * 0.2);
    shape(paint, () => {
      paint.moveTo(-17, 2);
      paint.lineTo(-17, -21);
      paint.lineTo(-7, -13);
      paint.lineTo(7, -13);
      paint.lineTo(17, -21);
      paint.lineTo(17, 2);
      paint.bezierCurveTo(15, 15, -15, 15, -17, 2);
    });
    cut(paint, () => {
      paint.lineWidth = 1.7;
      for (const x of [-7, 7]) {
        if (eye > 0.3) blob(paint, x, -1, 3.3, 3.9 * eye);
        else {
          paint.beginPath();
          paint.arc(x, -3, 3.6, 0.3, 2.84);
          paint.stroke();
        }
      }
      blob(paint, 0, 6.5, 2, 1.4 + open * 3.4);
    });
    paint.restore();
  },
  tail(paint) {
    shape(paint, () => {
      paint.moveTo(-14, 60);
      paint.bezierCurveTo(-10, 20, -8, 0, -7, -14);
      paint.bezierCurveTo(-30, -26, -58, -28, -78, -52);
      paint.bezierCurveTo(-46, -58, -16, -50, 0, -30);
      paint.bezierCurveTo(16, -50, 46, -58, 78, -52);
      paint.bezierCurveTo(58, -28, 30, -26, 7, -14);
      paint.bezierCurveTo(8, 0, 10, 20, 14, 60);
    });
  },
};

/** As peças de sombra, no papel dos bichos. */
export function drawProp(paint: Paint, prop: Prop, x: number, y: number, scale: number) {
  if (prop.kind === "moon") return;
  if (prop.kind === "hen") return drawBeast(paint, "bird", x, y, scale * 0.9, prop.face, prop.act);
  if (prop.kind === "baby") {
    paint.globalAlpha = Math.min(1, prop.show);
    drawBeast(paint, "turtle", x, y, scale * 0.44, prop.face, prop.act, prop.turn);
    paint.globalAlpha = 1;
    return;
  }
  paint.save();
  paint.fillStyle = paint.strokeStyle = "#000";
  paint.lineCap = paint.lineJoin = "round";
  paint.globalAlpha = Math.min(1, prop.show * 1.2);
  paint.translate(x, y);
  paint.scale(scale * prop.face, scale);
  // O tronco gira em volta do próprio meio; o resto balança no chão.
  const middle = prop.kind === "log" ? -24 : 0;
  paint.translate(0, middle);
  paint.rotate(prop.turn * (prop.kind === "log" ? prop.face : 1));
  paint.translate(0, -middle);
  DRAW[prop.kind]?.(paint, prop);
  paint.restore();
}
/** As que têm luz própria, somadas à parede. */
export function drawGlowing(paint: Paint, prop: Prop, x: number, y: number, scale: number) {
  if (prop.kind !== "moon") return;
  drawMoon(paint, x, y, scale * 40, prop.show, prop.turn);
  shine(paint, x, y, scale * 260, "255 214 150", prop.show * 0.12);
}
