import type { Spot } from "./hands.ts";

/** A grossura de cada dedo e do punho, em relação à mão comum: polegar, indicador, médio, anelar, mínimo e punho. */
export type Girth = readonly [number, number, number, number, number, number];
export const PLAIN: Girth = [1, 1, 1, 1, 1, 1];

/** Meia largura em palmos, da base à ponta. */
export const WIDTHS = {
  thumb: { joints: [1, 2, 3, 4], wide: [0.2, 0.152, 0.126, 0.1] },
  index: { joints: [5, 6, 7, 8], wide: [0.138, 0.117, 0.104, 0.086] },
  middle: { joints: [9, 10, 11, 12], wide: [0.14, 0.12, 0.106, 0.088] },
  ring: { joints: [13, 14, 15, 16], wide: [0.132, 0.112, 0.099, 0.082] },
  little: { joints: [17, 18, 19, 20], wide: [0.118, 0.098, 0.087, 0.073] },
} as const;
const FINGERS = Object.values(WIDTHS);
/** O ponto da câmera fica na polpa do dedo: a unha vai um pouco além. */
const TIP = 0.05;

type Paint = Pick<CanvasRenderingContext2D, "beginPath" | "moveTo" | "lineTo" | "quadraticCurveTo" | "closePath" | "fill" | "arc" | "ellipse">;

/** Um dedo que afina da base à ponta, com as juntas um nada mais largas que o osso. */
function finger(paint: Paint, spots: readonly Spot[], wide: readonly number[]) {
  spots.forEach((spot, at) => {
    paint.beginPath();
    paint.arc(spot.x, spot.y, wide[at], 0, 7);
    paint.fill();
    if (!at) return;
    const last = spots[at - 1];
    const long = Math.max(1e-6, Math.hypot(spot.x - last.x, spot.y - last.y));
    const [nx, ny] = [-(spot.y - last.y) / long, (spot.x - last.x) / long];
    const [a, b] = [wide[at - 1], wide[at]];
    // O osso é mais fino que a junta: a borda entra um pouco no meio.
    const waist = ((a + b) / 2) * 0.93;
    const [mx, my] = [(last.x + spot.x) / 2, (last.y + spot.y) / 2];
    paint.beginPath();
    paint.moveTo(last.x + nx * a, last.y + ny * a);
    paint.quadraticCurveTo(mx + nx * (waist * 2 - (a + b) / 2), my + ny * (waist * 2 - (a + b) / 2), spot.x + nx * b, spot.y + ny * b);
    paint.lineTo(spot.x - nx * b, spot.y - ny * b);
    paint.quadraticCurveTo(mx - nx * (waist * 2 - (a + b) / 2), my - ny * (waist * 2 - (a + b) / 2), last.x - nx * a, last.y - ny * a);
    paint.fill();
  });
}

/**
 * A silhueta da mão: os ossos vêm da câmera, e a carne, da largura medida na imagem. Sempre opaca:
 * a transparência é da luz. `arm` é até onde o braço desce, em palmos.
 */
export function drawHand(paint: Paint, hand: readonly Spot[], palm: number, girth: Girth = PLAIN, arm = 7) {
  const middle = { x: (hand[9].x + hand[13].x) / 2, y: (hand[9].y + hand[13].y) / 2 };
  const long = Math.max(1e-6, Math.hypot(hand[0].x - middle.x, hand[0].y - middle.y));
  const [ux, uy] = [(hand[0].x - middle.x) / long, (hand[0].y - middle.y) / long];
  // Para o lado do polegar, esteja a mão espelhada ou não.
  const side = (hand[5].x - hand[17].x) * -uy + (hand[5].y - hand[17].y) * ux < 0 ? -1 : 1;
  const [nx, ny] = [-uy * side, ux * side];
  const from = (along: number, across: number): [number, number] => [hand[0].x + (ux * along + nx * across) * palm, hand[0].y + (uy * along + ny * across) * palm];
  const wrist = 0.255 * girth[5];
  if (arm > 0) {
    // O antebraço engrossa até o meio e depois cai para baixo, como quem está com o cotovelo na mesa.
    const drop = Math.max(0, 1 - Math.max(0, uy)) * 0.55;
    const rail = Array.from({ length: 9 }, (_, step) => {
      const part = step / 8;
      const [x, y] = from(part * arm, 0);
      const fall = part * part * arm * palm * drop;
      const bulge = wrist + Math.sin(Math.min(1, part * arm * 0.36) * Math.PI * 0.5) * 0.17;
      return { x: x - ux * fall * 0.35, y: y + fall, wide: bulge * palm };
    });
    const edge = (sign: number) =>
      rail.map((spot, at) => {
        const [a, b] = [rail[Math.max(0, at - 1)], rail[Math.min(8, at + 1)]];
        const far = Math.max(1e-6, Math.hypot(b.x - a.x, b.y - a.y));
        return { x: spot.x + ((-(b.y - a.y) / far) * spot.wide + 0) * sign, y: spot.y + ((b.x - a.x) / far) * spot.wide * sign };
      });
    paint.beginPath();
    for (const { x, y } of [...edge(1), ...edge(-1).reverse()]) paint.lineTo(x, y);
    paint.fill();
  }
  // A palma: do punho às bases dos dedos, com a carne do polegar de um lado e a da mão do outro.
  const around: [number, number][] = [from(0.06, -wrist), from(-0.3, -0.4), [hand[17].x - nx * 0.11 * palm, hand[17].y - ny * 0.11 * palm]];
  for (const base of [17, 13, 9, 5]) around.push([hand[base].x - ux * 0.07 * palm, hand[base].y - uy * 0.07 * palm]);
  around.push([hand[5].x + nx * 0.12 * palm, hand[5].y + ny * 0.12 * palm], [(hand[5].x + hand[2].x) / 2, (hand[5].y + hand[2].y) / 2], [hand[2].x, hand[2].y], from(-0.12, 0.3), from(0.06, wrist));
  paint.beginPath();
  around.forEach(([x, y], at) => {
    const [fx, fy] = around[(at + 1) % around.length];
    if (!at) paint.moveTo((x + fx) / 2, (y + fy) / 2);
    else paint.quadraticCurveTo(x, y, (x + fx) / 2, (y + fy) / 2);
  });
  paint.quadraticCurveTo(...around[0], (around[0][0] + around[1][0]) / 2, (around[0][1] + around[1][1]) / 2);
  paint.fill();
  FINGERS.forEach(({ joints, wide }, which) => {
    const spots = joints.map((index) => ({ x: hand[index].x, y: hand[index].y }));
    const [last, end] = spots.slice(-2);
    const reach = Math.max(1e-6, Math.hypot(end.x - last.x, end.y - last.y));
    spots[3] = { x: end.x + ((end.x - last.x) / reach) * TIP * palm * 0.5, y: end.y + ((end.y - last.y) / reach) * TIP * palm * 0.5 };
    finger(paint, spots, wide.map((half) => half * palm * girth[which]));
    // A pele entre um dedo e outro.
    if (which < 1 || which > 3) return;
    const next = FINGERS[which + 1];
    const web = (joint: number, far: number) => ({ x: hand[joint].x + (hand[joint + 1].x - hand[joint].x) * far, y: hand[joint].y + (hand[joint + 1].y - hand[joint].y) * far });
    const [a, b] = [web(joints[0], 0.34), web(next.joints[0], 0.34)];
    const open = Math.hypot(hand[joints[1]].x - hand[next.joints[1]].x, hand[joints[1]].y - hand[next.joints[1]].y);
    if (open > palm * 0.62) return;
    paint.beginPath();
    paint.moveTo(a.x, a.y);
    paint.quadraticCurveTo((hand[joints[0]].x + hand[next.joints[0]].x) / 2 - ux * 0.07 * palm, (hand[joints[0]].y + hand[next.joints[0]].y) / 2 - uy * 0.07 * palm, b.x, b.y);
    paint.lineTo(hand[next.joints[0]].x, hand[next.joints[0]].y);
    paint.lineTo(hand[joints[0]].x, hand[joints[0]].y);
    paint.fill();
  });
}

type Picture = { data: Uint8ClampedArray; width: number; height: number };
/**
 * Mede na imagem a largura de verdade de cada dedo: anda do osso para os lados até a cor mudar. Onde a
 * mão se confunde com o fundo, ou um dedo encosta no outro, a resposta é vazia e vale a mão comum.
 * Os pontos vêm em pixels.
 */
export function girthIn({ data, width, height }: Picture, hand: readonly Spot[], palm: number): (number | null)[] {
  const colour = (x: number, y: number) => {
    const [cx, cy] = [Math.round(x), Math.round(y)];
    if (cx < 1 || cy < 1 || cx >= width - 1 || cy >= height - 1) return null;
    const at = (cy * width + cx) * 4;
    const [r, g, b] = [data[at], data[at + 1], data[at + 2]];
    // Brilho pesa menos do que a cor: a sombra de um dedo no outro não é borda.
    return [(r + g + b) * 0.2, (r - g) * 0.9, (b - g) * 0.9];
  };
  const apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const edge = (x: number, y: number, nx: number, ny: number, expected: number, skin: number[]) => {
    const beyond = colour(x + nx * expected * 1.75, y + ny * expected * 1.75);
    if (!beyond) return null;
    const far = apart(skin, beyond);
    if (far < 15) return null;
    let before = 0;
    for (let out = expected * 0.35; out <= expected * 1.75; out += 0.5) {
      const here = colour(x + nx * out, y + ny * out);
      if (!here) return null;
      const now = apart(skin, here) / far;
      if (now > 0.5) return out - 0.5 * ((now - 0.5) / Math.max(1e-6, now - before));
      before = now;
    }
    return null;
  };
  const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];
  const across = (a: Spot, b: Spot, halves: readonly [number, number], parts: readonly number[]) => {
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    if (long < palm * 0.12) return [];
    const [nx, ny] = [-(b.y - a.y) / long, (b.x - a.x) / long];
    return parts.flatMap((part) => {
      const [x, y] = [a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part];
      const expected = (halves[0] + (halves[1] - halves[0]) * part) * palm;
      const skin = colour(x, y);
      if (!skin || expected < 2) return [];
      const [one, other] = [edge(x, y, nx, ny, expected, skin), edge(x, y, -nx, -ny, expected, skin)];
      // Os dois lados precisam concordar, ou o osso não está no meio do dedo.
      if (!one || !other || Math.max(one, other) > Math.min(one, other) * 2.4) return [];
      // Muito mais fino que um dedo é dobra da pele ou sombra, e não a borda.
      const ratio = (one + other) / 2 / expected;
      return ratio > 0.78 && ratio < 1.5 ? [ratio] : [];
    });
  };
  const fingers = FINGERS.map(({ joints, wide }) => {
    const found = [1, 2].flatMap((bone) => across(hand[joints[bone]], hand[joints[bone + 1]], [wide[bone], wide[bone + 1]], [0.25, 0.5, 0.75]));
    return found.length >= 3 ? Math.min(1.28, Math.max(0.86, middle(found))) : null;
  });
  const back = { x: (hand[9].x + hand[13].x) / 2, y: (hand[9].y + hand[13].y) / 2 };
  const out = { x: hand[0].x + (hand[0].x - back.x) * 0.3, y: hand[0].y + (hand[0].y - back.y) * 0.3 };
  const wrist = across(hand[0], out, [0.255, 0.265], [0.3, 0.6, 0.9]);
  return [...fingers, wrist.length ? Math.min(1.22, Math.max(0.86, middle(wrist))) : null];
}
