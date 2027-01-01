import type { Beast, Spot } from "./hands";

/**
 * Os bichos, sempre andando para a direita, com o chão em y = 0. Tudo é sombra: preto
 * chapado, e branco só onde a luz passa. `step` é o ciclo do passo, em radianos.
 */
type Paint = CanvasRenderingContext2D;
const blob = (paint: Paint, x: number, y: number, rx: number, ry: number, turn = 0) => {
  paint.beginPath();
  paint.ellipse(x, y, rx, ry, turn, 0, 7);
  paint.fill();
};
const line = (paint: Paint, width: number, ...points: [number, number][]) => {
  paint.lineWidth = width;
  paint.beginPath();
  points.forEach(([x, y]) => paint.lineTo(x, y));
  paint.stroke();
};
const curve = (paint: Paint, width: number, [ax, ay, bx, by, cx, cy]: number[]) => {
  paint.lineWidth = width;
  paint.beginPath();
  paint.moveTo(ax, ay);
  paint.quadraticCurveTo(bx, by, cx, cy);
  paint.stroke();
};
const light = (paint: Paint, draw: () => void) => {
  paint.save();
  paint.fillStyle = paint.strokeStyle = "#fff";
  draw();
  paint.restore();
};
const eye = (paint: Paint, x: number, y: number, r: number) => light(paint, () => blob(paint, x, y, r, r));

/** Uma perna de dois ossos: o pé dá o passo e o joelho se arranja. `bend` diz para que lado ele dobra. */
function leg(paint: Paint, x: number, y: number, step: number, { stride, lift, bend, wide }: { stride: number; lift: number; bend: number; wide: number }) {
  const tall = -y;
  const foot = { x: x + Math.cos(step) * stride, y: -Math.max(0, -Math.sin(step)) * lift };
  const bone = tall * 0.54;
  const [dx, dy] = [foot.x - x, foot.y - y];
  const away = Math.min(bone * 1.999, Math.hypot(dx, dy));
  const out = Math.sqrt(Math.max(0, bone * bone - (away / 2) ** 2)) * bend;
  const knee: [number, number] = [x + dx / 2 + (dy / away) * out, y + dy / 2 - (dx / away) * out];
  line(paint, wide * 1.35, [x, y], knee);
  line(paint, wide, knee, [foot.x, foot.y - wide * 0.4]);
  line(paint, wide * 1.05, [foot.x, foot.y - wide * 0.45], [foot.x + wide * 0.55, foot.y - wide * 0.45]);
}

const DRAW: Record<Beast, (paint: Paint, step: number, time: number) => void> = {
  rabbit(paint, step, time) {
    // O pulo: metade do ciclo no ar, esticado; a outra metade recolhido no chão.
    const hop = Math.max(0, Math.sin(step));
    const crouch = Math.max(0, -Math.sin(step));
    paint.translate(0, -hop * 40);
    paint.rotate(Math.cos(step) * -0.16 * (hop > 0 ? 1 : 0));
    curve(paint, 13, [-30, -30, -44 - hop * 22, -14 + hop * 4, -26 - hop * 42, -6 + hop * 10]);
    curve(paint, 10, [24, -34, 32 + hop * 18, -20, 30 + hop * 32, -5 + hop * 2]);
    curve(paint, 9, [16, -34, 20 + hop * 14, -18, 18 + hop * 34, -5 + hop * 5]);
    blob(paint, -20, -38 + crouch * 4, 37 + hop * 6, 31 - hop * 4, -0.12);
    blob(paint, 12, -44 + crouch * 4, 27, 23, -0.3);
    blob(paint, -58, -48 + crouch * 4, 11, 11);
    const nod = crouch * 5;
    blob(paint, 38, -72 + nod, 23, 17, 0.35);
    blob(paint, 55, -65 + nod, 9, 8);
    const ear = -0.28 - hop * 0.55 + Math.sin(time * 5) * 0.05;
    for (const [x, turn, long] of [[29, ear - 0.2, 33], [36, ear + 0.12, 35]]) blob(paint, x + Math.sin(turn) * long, -84 + nod - Math.cos(turn) * long, 8, long, turn);
    eye(paint, 44, -77 + nod, 3.2);
  },
  bird(paint, step) {
    const flap = Math.sin(step);
    paint.translate(0, -flap * 7);
    const wing = (x: number, reach: number) => {
      const tip = { x: x - 26 - Math.abs(flap) * 10, y: -flap * reach - 8 };
      paint.beginPath();
      paint.moveTo(x + 18, -4);
      paint.quadraticCurveTo(x + 24, tip.y * 0.72, tip.x, tip.y);
      // A borda de trás, em penas.
      let [px, py] = [tip.x, tip.y];
      for (let feather = 1; feather <= 4; feather++) {
        const part = feather / 4;
        const [nx, ny] = [tip.x + (x - 30 - tip.x) * part, tip.y + (4 - tip.y) * part];
        paint.quadraticCurveTo((px + nx) / 2 - 15, (py + ny) / 2 + 5 * Math.sign(flap || 1), nx, ny);
        [px, py] = [nx, ny];
      }
      paint.closePath();
      paint.fill();
    };
    wing(12, 74);
    paint.beginPath();
    paint.moveTo(48, -10);
    paint.quadraticCurveTo(26, -27, -8, -17);
    paint.quadraticCurveTo(-46, -8, -92, -16);
    paint.lineTo(-78, -4);
    paint.lineTo(-94, 6);
    paint.quadraticCurveTo(-40, 6, -4, 14);
    paint.quadraticCurveTo(38, 14, 50, -2);
    paint.fill();
    blob(paint, 46, -13, 15, 13);
    paint.beginPath();
    paint.moveTo(58, -19);
    paint.lineTo(82, -10);
    paint.lineTo(57, -6);
    paint.fill();
    wing(0, 96);
    eye(paint, 51, -16, 2.8);
  },
  ox(paint, step, time) {
    const gait = { stride: 17, lift: 11, wide: 11 };
    leg(paint, -56, -62, step + Math.PI, { ...gait, bend: 1 });
    leg(paint, 34, -62, step + 0.4, { ...gait, bend: -1 });
    curve(paint, 5, [-80, -98, -104, -84 + Math.sin(time * 2) * 5, -96 + Math.sin(time * 2) * 9, -46]);
    blob(paint, -96 + Math.sin(time * 2) * 9, -42, 6, 12, 0.2);
    paint.beginPath();
    paint.moveTo(-84, -98);
    paint.quadraticCurveTo(-50, -110, -8, -101);
    // O cupim, de boi zebu.
    paint.quadraticCurveTo(8, -140, 34, -130);
    paint.quadraticCurveTo(46, -122, 62, -112);
    paint.quadraticCurveTo(74, -84, 58, -66);
    // A barbela.
    paint.quadraticCurveTo(54, -38, 40, -44);
    paint.quadraticCurveTo(0, -36, -44, -44);
    paint.quadraticCurveTo(-90, -44, -84, -98);
    paint.fill();
    leg(paint, -66, -62, step, { ...gait, bend: 1 });
    leg(paint, 44, -62, step + Math.PI + 0.4, { ...gait, bend: -1 });
    paint.save();
    paint.translate(60, -106);
    paint.rotate(Math.sin(step * 2) * 0.05 + 0.02);
    // Os chifres: largos na base, em meia-lua, até a ponta fina.
    paint.beginPath();
    paint.moveTo(8, -6);
    paint.bezierCurveTo(-14, -26, -12, -54, 14, -70);
    paint.bezierCurveTo(4, -48, 6, -28, 26, -12);
    paint.closePath();
    paint.moveTo(24, -8);
    paint.bezierCurveTo(44, -16, 56, -36, 46, -62);
    paint.bezierCurveTo(74, -38, 66, -12, 38, 2);
    paint.closePath();
    paint.fill();
    blob(paint, 24, 4, 24, 19, 0.5);
    paint.beginPath();
    paint.moveTo(14, 14);
    paint.quadraticCurveTo(28, 40, 44, 50);
    paint.quadraticCurveTo(62, 60, 72, 46);
    paint.quadraticCurveTo(76, 34, 62, 22);
    paint.quadraticCurveTo(50, 10, 42, -8);
    paint.fill();
    blob(paint, 2, 6, 19, 7, 0.75);
    eye(paint, 35, 7, 3);
    paint.restore();
  },
  dog(paint, step, time) {
    const gait = { stride: 24, lift: 18, wide: 9 };
    const bob = Math.sin(step * 2) * 3;
    paint.translate(0, bob);
    leg(paint, -40, -50, step + Math.PI * 0.9, { ...gait, bend: 1 });
    leg(paint, 26, -50, step + 0.3, { ...gait, bend: -1 });
    curve(paint, 9, [-50, -66, -74, -74, -80 + Math.sin(time * 16) * 5, -100 + Math.cos(time * 16) * 6]);
    paint.beginPath();
    paint.moveTo(-56, -72);
    paint.quadraticCurveTo(-16, -80, 24, -80);
    paint.quadraticCurveTo(50, -78, 44, -52);
    paint.quadraticCurveTo(26, -30, 6, -42);
    paint.quadraticCurveTo(-18, -52, -36, -40);
    paint.quadraticCurveTo(-64, -42, -56, -72);
    paint.fill();
    leg(paint, -46, -52, step, { ...gait, bend: 1 });
    leg(paint, 34, -50, step + Math.PI + 0.3, { ...gait, bend: -1 });
    line(paint, 27, [32, -66], [50, -92]);
    paint.save();
    paint.translate(54, -100);
    paint.rotate(-0.08 + Math.sin(step * 2) * 0.05);
    blob(paint, 2, 0, 21, 18);
    // A boca abre no ritmo da corrida.
    const pant = 0.16 + Math.max(0, Math.sin(time * 9)) * 0.16;
    line(paint, 14, [8, 1], [39, 3]);
    line(paint, 8, [8, 9], [8 + Math.cos(0.12 + pant) * 27, 9 + Math.sin(0.12 + pant) * 27]);
    blob(paint, 45, -2, 5, 5);
    blob(paint, -13, 7 + bob, 9, 21, 0.35);
    eye(paint, 13, -6, 2.8);
    paint.restore();
  },
  giraffe(paint, step, time) {
    const gait = { stride: 24, lift: 15, wide: 9 };
    leg(paint, -38, -112, step + Math.PI, { ...gait, bend: 1 });
    leg(paint, 26, -112, step + 0.5, { ...gait, bend: -1 });
    curve(paint, 4, [-52, -134, -70, -120, -64 + Math.sin(time * 2.4) * 6, -92]);
    blob(paint, -64 + Math.sin(time * 2.4) * 6, -88, 4, 9);
    paint.beginPath();
    paint.moveTo(-56, -134);
    paint.quadraticCurveTo(-20, -156, 26, -166);
    paint.quadraticCurveTo(54, -152, 44, -118);
    paint.quadraticCurveTo(24, -96, -14, -98);
    paint.quadraticCurveTo(-56, -94, -56, -134);
    paint.fill();
    leg(paint, -46, -112, step, { ...gait, bend: 1 });
    leg(paint, 34, -112, step + Math.PI + 0.5, { ...gait, bend: -1 });
    paint.save();
    paint.translate(28, -146);
    paint.rotate(Math.sin(step) * 0.05);
    paint.beginPath();
    paint.moveTo(-16, -14);
    paint.quadraticCurveTo(20, -58, 36, -130);
    paint.lineTo(54, -126);
    paint.quadraticCurveTo(46, -50, 20, 14);
    paint.fill();
    blob(paint, 48, -134, 15, 12, 0.2);
    line(paint, 14, [54, -132], [80, -122]);
    line(paint, 4.5, [42, -142], [38, -160]);
    line(paint, 4.5, [50, -144], [49, -162]);
    blob(paint, 38, -161, 4, 4);
    blob(paint, 49, -163, 4, 4);
    blob(paint, 32, -138, 11, 5, -0.35);
    eye(paint, 54, -137, 2.8);
    // As manchas deixam a luz passar.
    light(paint, () => {
      for (const [x, y, a, b, turn] of [[40, -108, 4, 6, 0.3], [36, -86, 5, 7, 0.2], [28, -64, 6, 8, 0.4], [18, -42, 6, 8, 0.5], [30, -40, 3, 6, 0.3], [6, -20, 7, 8, 0.7]]) blob(paint, x, y, a, b, turn);
    });
    paint.restore();
    light(paint, () => {
      for (const [x, y, a, b, turn] of [[-38, -130, 8, 7, 0.2], [-18, -138, 7, 6, 0.5], [2, -145, 8, 6, -0.2], [-26, -115, 7, 6, 0.4], [-4, -122, 9, 7, 0], [18, -128, 8, 7, 0.4], [28, -145, 7, 6, 0.6], [14, -109, 6, 4, 0], [-42, -112, 4, 6, 0]]) blob(paint, x, y, a, b, turn);
    });
  },
  turtle(paint, step, time) {
    const gait = { stride: 9, lift: 6, wide: 12 };
    leg(paint, -32, -20, step + Math.PI, { ...gait, bend: 0.4 });
    leg(paint, 28, -20, step, { ...gait, bend: -0.4 });
    line(paint, 6, [-52, -20], [-66, -14]);
    const peek = Math.sin(time * 1.3) * 5;
    line(paint, 13, [40, -24], [62 + peek, -40]);
    blob(paint, 70 + peek, -44, 14, 10, 0.1);
    eye(paint, 75 + peek, -47, 2.4);
    paint.beginPath();
    paint.moveTo(-60, -18);
    paint.bezierCurveTo(-52, -84, 44, -84, 54, -18);
    paint.quadraticCurveTo(0, -8, -60, -18);
    paint.fill();
    leg(paint, -40, -20, step, { ...gait, bend: 0.4 });
    leg(paint, 36, -20, step + Math.PI, { ...gait, bend: -0.4 });
    light(paint, () => {
      line(paint, 3, [-51, -30], [-26, -34], [0, -31], [24, -34], [47, -30]);
      line(paint, 3, [-26, -34], [-15, -52], [11, -52], [24, -34]);
      line(paint, 3, [-15, -52], [-20, -62]);
      line(paint, 3, [11, -52], [17, -61]);
      line(paint, 3, [0, -31], [0, -20]);
    });
  },
};

/** Unidades por segundo, e quantos ciclos de passo cabem em cem unidades. */
export const GAIT: Record<Beast, { speed: number; steps: number; tall: number }> = {
  rabbit: { speed: 170, steps: 0.95, tall: 130 },
  bird: { speed: 210, steps: 1.05, tall: 120 },
  ox: { speed: 74, steps: 1.55, tall: 170 },
  dog: { speed: 200, steps: 1.0, tall: 125 },
  giraffe: { speed: 92, steps: 1.0, tall: 310 },
  turtle: { speed: 34, steps: 2.8, tall: 75 },
};

export function drawBeast(paint: Paint, beast: Beast, x: number, y: number, scale: number, face: 1 | -1, step: number, time: number) {
  paint.save();
  paint.fillStyle = paint.strokeStyle = "#000";
  paint.lineCap = paint.lineJoin = "round";
  paint.translate(x, y);
  paint.scale(scale * face, scale);
  DRAW[beast](paint, step, time);
  paint.restore();
}

/** A sombra da mão, com os pontos em pixels. `reach` é até onde o braço desce. */
export function drawHand(paint: Paint, hand: readonly Spot[], palm: number, reach: number) {
  paint.fillStyle = paint.strokeStyle = "#000";
  paint.lineCap = paint.lineJoin = "round";
  const at = (index: number): [number, number] => [hand[index].x, hand[index].y];
  // O braço continua a linha do pulso para fora da luz.
  const [dx, dy] = [hand[0].x - (hand[9].x + hand[13].x) / 2, hand[0].y - (hand[9].y + hand[13].y) / 2];
  const long = Math.max(1e-6, Math.hypot(dx, dy));
  const [ux, uy] = [dx / long, dy / long];
  // Para o lado do polegar, esteja a mão espelhada ou não.
  const side = (hand[1].x - hand[0].x) * -uy + (hand[1].y - hand[0].y) * ux < 0 ? -1 : 1;
  const [nx, ny] = [-uy * side, ux * side];
  const from = (along: number, across: number): [number, number] => [hand[0].x + (ux * along + nx * across) * palm, hand[0].y + (uy * along + ny * across) * palm];
  const wrist = [from(0.12, 0.24), from(0.12, -0.24)];
  paint.beginPath();
  for (const corner of [from(-0.1, 0.22), wrist[0], from(reach / palm, 0.5), from(reach / palm, -0.5), wrist[1], from(-0.1, -0.24)]) paint.lineTo(...corner);
  paint.fill();
  // A palma: o contorno pelas bases dos dedos, com a carne em volta.
  paint.lineWidth = palm * 0.24;
  paint.beginPath();
  for (const corner of [from(0, 0.11), at(1), at(2), at(5), at(9), at(13), at(17), from(0, -0.12)]) paint.lineTo(...corner);
  paint.closePath();
  paint.fill();
  paint.stroke();
  /** Um dedo que afina da base à ponta, sem degrau nas juntas. */
  const finger = (joints: number[], base: number, end: number) => {
    const wide = (joint: number) => (base + ((end - base) * joint) / (joints.length - 1)) * palm;
    joints.forEach((index, joint) => {
      const [x, y] = at(index);
      blob(paint, x, y, wide(joint), wide(joint));
      if (!joint) return;
      const [px, py] = at(joints[joint - 1]);
      const length = Math.max(1e-6, Math.hypot(x - px, y - py));
      const [ox, oy] = [-(y - py) / length, (x - px) / length];
      const [a, b] = [wide(joint - 1), wide(joint)];
      paint.beginPath();
      for (const [cx, cy, half] of [[px, py, a], [x, y, b], [x, y, -b], [px, py, -a]]) paint.lineTo(cx + ox * half, cy + oy * half);
      paint.fill();
    });
  };
  finger([1, 2, 3, 4], 0.15, 0.092);
  finger([5, 6, 7, 8], 0.128, 0.082);
  finger([9, 10, 11, 12], 0.132, 0.084);
  finger([13, 14, 15, 16], 0.124, 0.08);
  finger([17, 18, 19, 20], 0.11, 0.07);
}
