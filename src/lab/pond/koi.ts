import type { Fish, Lily } from "./pond.ts";

/** Cada peixe tem a sua roupa: a base, as manchas e onde elas ficam no corpo, da cabeça ao rabo. */
type Coat = { base: string; fin: string; spots: { ink: string; at: number; side: number; wide: number; long: number }[]; size: number };
const RED = "#e5391b";
const INK = "#1c1a22";
const WHITE = "#fff8ee";
const COATS: Coat[] = [
  { base: WHITE, fin: "#fff3e6", size: 1.15, spots: [{ ink: RED, at: 0.1, side: 0, wide: 1, long: 0.1 }, { ink: RED, at: 0.34, side: 0.2, wide: 1.1, long: 0.13 }, { ink: RED, at: 0.62, side: -0.3, wide: 0.9, long: 0.09 }] },
  { base: "#ff7a1a", fin: "#ffb066", size: 0.95, spots: [{ ink: "#ffa24d", at: 0.3, side: 0, wide: 0.5, long: 0.28 }] },
  { base: WHITE, fin: "#fff3e6", size: 1, spots: [{ ink: RED, at: 0.09, side: 0, wide: 0.62, long: 0.055 }] },
  { base: INK, fin: "#4a4654", size: 1.2, spots: [{ ink: RED, at: 0.2, side: 0.3, wide: 0.9, long: 0.1 }, { ink: WHITE, at: 0.42, side: -0.4, wide: 0.8, long: 0.09 }, { ink: RED, at: 0.64, side: 0.1, wide: 0.9, long: 0.08 }] },
  { base: "#ffcf4d", fin: "#ffe6a0", size: 1.05, spots: [{ ink: "#ffe08a", at: 0.35, side: 0, wide: 0.45, long: 0.3 }] },
  { base: WHITE, fin: "#fff3e6", size: 0.9, spots: [{ ink: INK, at: 0.24, side: 0.5, wide: 0.6, long: 0.07 }, { ink: RED, at: 0.4, side: -0.2, wide: 1, long: 0.12 }, { ink: INK, at: 0.58, side: -0.5, wide: 0.5, long: 0.05 }, { ink: INK, at: 0.74, side: 0.3, wide: 0.6, long: 0.04 }] },
  { base: "#7d9fb8", fin: "#ff9a63", size: 1, spots: [{ ink: "#56788f", at: 0.4, side: 0, wide: 0.6, long: 0.26 }, { ink: "#f4f1e8", at: 0.07, side: 0, wide: 0.8, long: 0.06 }] },
];
const JOINTS = 10;
/** Comprimento do corpo, da boca à raiz do rabo, em pixels. */
const LONG = 78;
/** Meia largura do corpo em cada junta. */
const WIDTHS = [0.42, 0.78, 0.97, 1, 0.94, 0.8, 0.62, 0.44, 0.29, 0.18].map((part) => part * 11.5);

type Joint = { x: number; y: number };
export type Body = { joints: Joint[]; phase: number };
export const bodyOf = ({ x, y, angle }: Fish): Body => ({ phase: Math.random() * 6, joints: Array.from({ length: JOINTS }, (_, at) => ({ x: x - Math.cos(angle) * at * 8, y: y - Math.sin(angle) * at * 8 })) });

/** O corpo segue a cabeça, e a onda do nado cresce até o rabo. */
export function follow(body: Body, fish: Fish, which: number, seconds: number) {
  const size = COATS[which % COATS.length].size;
  const gap = (LONG * size) / (JOINTS - 1);
  body.phase += seconds * (2.4 + fish.speed * 0.055);
  const [head] = body.joints;
  [head.x, head.y] = [fish.x, fish.y];
  let heading = fish.angle;
  for (let at = 1; at < JOINTS; at++) {
    const joint = body.joints[at];
    const before = body.joints[at - 1];
    let angle = Math.atan2(before.y - joint.y, before.x - joint.x);
    // A espinha não dobra em cotovelo.
    const bend = Math.atan2(Math.sin(angle - heading), Math.cos(angle - heading));
    angle = heading + Math.max(-0.42, Math.min(0.42, bend));
    joint.x = before.x - Math.cos(angle) * gap;
    joint.y = before.y - Math.sin(angle) * gap;
    heading = angle;
  }
}

function spineOf({ joints, phase }: Body, fish: Fish) {
  const sway = 1.6 + Math.min(4.2, fish.speed * 0.022);
  return joints.map((joint, at) => {
    const before = joints[Math.max(0, at - 1)];
    const after = joints[Math.min(JOINTS - 1, at + 1)];
    const long = Math.hypot(before.x - after.x, before.y - after.y) || 1;
    const [tx, ty] = [(before.x - after.x) / long, (before.y - after.y) / long];
    const push = Math.sin(phase - at * 0.62) * sway * (at / JOINTS) ** 1.5 * 2;
    return { x: joint.x - ty * push, y: joint.y + tx * push, tx, ty };
  });
}

type Spine = ReturnType<typeof spineOf>;
/** Um ponto ao lado da espinha: `at` de 0 a 1 ao longo do corpo, `out` para a esquerda ou direita. */
function beside(spine: Spine, at: number, out: number) {
  const spot = Math.max(0, Math.min(JOINTS - 1.001, at * (JOINTS - 1)));
  const [low, part] = [Math.floor(spot), spot % 1];
  const [a, b] = [spine[low], spine[low + 1]];
  const [x, y, tx, ty] = [a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part, a.tx + (b.tx - a.tx) * part, a.ty + (b.ty - a.ty) * part];
  return { x: x - ty * out, y: y + tx * out, tx, ty };
}

function outline(spine: Spine, size: number) {
  const path = new Path2D();
  const [head] = spine;
  const sides = [1, -1].map((side) => spine.map((joint, at) => ({ x: joint.x - joint.ty * WIDTHS[at] * size * side, y: joint.y + joint.tx * WIDTHS[at] * size * side })));
  const nose = { x: head.x + head.tx * 9 * size, y: head.y + head.ty * 9 * size };
  const run = (points: Joint[]) => {
    for (let at = 0; at < points.length - 1; at++) path.quadraticCurveTo(points[at].x, points[at].y, (points[at].x + points[at + 1].x) / 2, (points[at].y + points[at + 1].y) / 2);
  };
  path.moveTo(nose.x, nose.y);
  run(sides[0]);
  const tail = spine[JOINTS - 1];
  path.lineTo(tail.x, tail.y);
  run([...sides[1]].reverse());
  path.quadraticCurveTo(sides[1][0].x, sides[1][0].y, nose.x, nose.y);
  path.closePath();
  return path;
}

function fins(spine: Spine, size: number, phase: number) {
  const path = new Path2D();
  for (const [at, long, back, wide] of [[0.27, 21, 15, 9], [0.62, 12, 11, 6]]) {
    for (const side of [1, -1]) {
      const root = beside(spine, at, side * 7.5 * size);
      const end = beside(spine, at + 0.05, side * 7 * size);
      const beat = 1 + Math.sin(phase * 0.55 + side) * 0.13;
      const tip = { x: root.x - root.ty * side * long * size * beat - root.tx * back * size, y: root.y + root.tx * side * long * size * beat - root.ty * back * size };
      path.moveTo(root.x, root.y);
      path.quadraticCurveTo(root.x - root.ty * side * long * size, root.y + root.tx * side * long * size, tip.x, tip.y);
      path.quadraticCurveTo(tip.x - root.tx * wide * size + root.ty * side * wide * size, tip.y - root.ty * wide * size - root.tx * side * wide * size, end.x - root.tx * wide * size, end.y - root.ty * wide * size);
      path.closePath();
    }
  }
  // O rabo é um véu que chega atrasado na onda.
  const base = spine[JOINTS - 1];
  const lag = Math.sin(phase - JOINTS * 0.62 - 0.9) * 0.5;
  for (const side of [1, -1]) {
    const angle = Math.atan2(-base.ty, -base.tx) + side * 0.36 + lag;
    const tip = { x: base.x + Math.cos(angle) * 34 * size, y: base.y + Math.sin(angle) * 34 * size };
    const inner = { x: base.x + Math.cos(angle - side * 0.36) * 17 * size, y: base.y + Math.sin(angle - side * 0.36) * 17 * size };
    path.moveTo(base.x + base.tx * 5, base.y + base.ty * 5);
    path.quadraticCurveTo(base.x + Math.cos(angle + side * 0.7) * 17 * size, base.y + Math.sin(angle + side * 0.7) * 17 * size, tip.x, tip.y);
    path.quadraticCurveTo(inner.x, inner.y, base.x, base.y);
    path.closePath();
  }
  return path;
}

export function drawFish(paint: CanvasRenderingContext2D, body: Body, fish: Fish, which: number, shade: string) {
  const { base, fin, spots, size } = COATS[which % COATS.length];
  const spine = spineOf(body, fish);
  const skin = outline(spine, size);
  const veil = fins(spine, size, body.phase);
  // A sombra no fundo diz o quanto o peixe está longe dele.
  paint.save();
  paint.translate(13, 22);
  paint.fillStyle = shade;
  paint.globalAlpha = 0.55;
  paint.fill(skin);
  paint.globalAlpha = 0.3;
  paint.fill(veil);
  paint.restore();

  paint.fillStyle = fin;
  paint.globalAlpha = 0.72;
  paint.fill(veil);
  paint.globalAlpha = 1;
  paint.fillStyle = base;
  paint.fill(skin);
  paint.save();
  paint.clip(skin);
  for (const { ink, at, side, wide, long } of spots) {
    const spot = beside(spine, at, side * 8 * size);
    paint.fillStyle = ink;
    paint.beginPath();
    paint.ellipse(spot.x, spot.y, long * LONG * size * 1.25, wide * 10.5 * size, Math.atan2(spot.ty, spot.tx), 0, Math.PI * 2);
    paint.fill();
  }
  // Volume: a barriga some na água, e o dorso pega a luz.
  paint.lineJoin = paint.lineCap = "round";
  paint.strokeStyle = "rgb(20 30 60 / 0.16)";
  paint.lineWidth = 6 * size;
  paint.stroke(skin);
  paint.strokeStyle = "rgb(255 255 255 / 0.3)";
  paint.lineWidth = 2.6 * size;
  paint.beginPath();
  for (let at = 2; at < JOINTS - 2; at++) paint.lineTo(spine[at].x, spine[at].y);
  paint.stroke();
  paint.restore();
  paint.fillStyle = INK;
  for (const side of [1, -1]) {
    const eye = beside(spine, 0.03, side * 5.6 * size);
    paint.beginPath();
    paint.arc(eye.x, eye.y, 1.7 * size, 0, Math.PI * 2);
    paint.fill();
  }
}

export type Greens = { pad: string; rim: string; vein: string; petal: string; heart: string };
export function drawLily(paint: CanvasRenderingContext2D, { x, y, size, turn, flower }: Lily, { pad, rim, vein, petal, heart }: Greens) {
  paint.save();
  paint.translate(x, y);
  paint.rotate(turn);
  paint.beginPath();
  paint.moveTo(size * 0.12, 0);
  paint.arc(0, 0, size, 0.2, Math.PI * 2 - 0.2);
  paint.closePath();
  paint.fillStyle = pad;
  paint.fill();
  paint.strokeStyle = rim;
  paint.lineWidth = 2;
  paint.stroke();
  paint.strokeStyle = vein;
  paint.lineWidth = 1.2;
  paint.beginPath();
  for (let ray = 1; ray < 12; ray++) {
    const angle = 0.2 + (ray / 12) * (Math.PI * 2 - 0.4);
    paint.moveTo(Math.cos(angle) * size * 0.14, Math.sin(angle) * size * 0.14);
    paint.lineTo(Math.cos(angle) * size * 0.84, Math.sin(angle) * size * 0.84);
  }
  paint.stroke();
  if (flower) {
    for (const [count, long, tone] of [[9, 0.72, 0.8], [7, 0.5, 1]]) {
      paint.globalAlpha = tone;
      paint.fillStyle = petal;
      for (let leaf = 0; leaf < count; leaf++) {
        paint.save();
        paint.rotate((leaf / count) * Math.PI * 2 + long);
        paint.beginPath();
        paint.moveTo(0, 0);
        paint.quadraticCurveTo(size * long * 0.5, -size * 0.2, size * long, 0);
        paint.quadraticCurveTo(size * long * 0.5, size * 0.2, 0, 0);
        paint.fill();
        paint.strokeStyle = "rgb(120 20 60 / 0.18)";
        paint.lineWidth = 1;
        paint.stroke();
        paint.restore();
      }
    }
    paint.globalAlpha = 1;
    paint.fillStyle = heart;
    paint.beginPath();
    paint.arc(0, 0, size * 0.13, 0, Math.PI * 2);
    paint.fill();
  }
  paint.restore();
}
