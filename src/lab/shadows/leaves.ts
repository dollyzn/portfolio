import type { Spot } from "./hands";

type Paint = CanvasRenderingContext2D;
const FINGERS = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20], [2, 2, 3, 4]] as const;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const pop = (part: number) => (part <= 0 ? 0 : part >= 1 ? 1 : 1 + 1.7 * (part - 1) ** 3 + 0.7 * (part - 1) ** 2);

const leaf = (paint: Paint, x: number, y: number, size: number, turn: number) => {
  if (size < 0.4) return;
  paint.save();
  paint.translate(x, y);
  paint.rotate(turn);
  paint.beginPath();
  paint.moveTo(0, 0);
  paint.quadraticCurveTo(size * 0.5, -size * 0.62, 0, -size * 1.5);
  paint.quadraticCurveTo(-size * 0.5, -size * 0.62, 0, 0);
  paint.fill();
  paint.restore();
};
/**
 * Uma pose que não é bicho nenhum vira outra coisa: os dedos abertos brotam, folha por folha, e
 * florescem na ponta. Dedo dobrado não brota, então cada mão dá uma planta.
 */
export function drawSprout(paint: Paint, hand: readonly Spot[], palm: number, up: readonly number[], part: number, time: number) {
  FINGERS.forEach((joints, which) => {
    const open = clamp((up[which] - 0.35) * 2.4);
    if (open < 0.1) return;
    const spots = joints.map((joint) => hand[joint]);
    const [from, tip] = [spots[2], spots[3]];
    const way = Math.atan2(tip.x - from.x, from.y - tip.y);
    const sway = Math.sin(time * 1.3 + which * 1.7) * 0.09;
    const late = which * 0.05;
    for (const [at, along, side] of [[0, 0.3, 1], [0, 0.95, -1], [1, 0.75, 1], [2, 0.35, -1]] as const) {
      const [a, b] = [spots[at], spots[at + 1]];
      const size = pop(clamp((part - late - (at + along) * 0.14) * 3.4)) * palm * 0.25 * open;
      const [x, y] = [a.x + (b.x - a.x) * along, a.y + (b.y - a.y) * along];
      const edge = which % 2 ? side : -side;
      leaf(paint, x + Math.cos(way) * edge * palm * 0.06, y + Math.sin(way) * edge * palm * 0.06, size, way + edge * (0.9 + sway));
    }
    const bloom = pop(clamp((part - 0.5 - late) * 3)) * palm * 0.19 * open;
    if (bloom < 0.5) return;
    const [x, y] = [tip.x + Math.sin(way) * palm * 0.14, tip.y - Math.cos(way) * palm * 0.14];
    for (let petal = 0; petal < 5; petal++) {
      const turn = way + sway + (petal * Math.PI * 2) / 5;
      paint.beginPath();
      paint.ellipse(x + Math.sin(turn) * bloom * 0.74, y - Math.cos(turn) * bloom * 0.74, bloom * 0.42, bloom * 0.66, turn, 0, 7);
      paint.fill();
    }
  });
}

type Petal = { x: number; y: number; vx: number; vy: number; turn: number; spin: number; size: number; left: number };
/** As pétalas que sobram quando a mão vai embora. */
export function createPetals() {
  let petals: Petal[] = [];
  return {
    shed(hand: readonly Spot[], palm: number, up: readonly number[]) {
      FINGERS.forEach((joints, which) => {
        if (up[which] < 0.45) return;
        for (let count = 0; count < 5; count++) {
          const spot = hand[joints[1 + (count % 3)]];
          petals.push({ x: spot.x, y: spot.y, vx: (Math.random() - 0.5) * palm * 1.4, vy: -Math.random() * palm * 0.5, turn: Math.random() * 7, spin: (Math.random() - 0.5) * 5, size: palm * (0.07 + Math.random() * 0.06), left: 5 });
        }
      });
      petals = petals.slice(-90);
    },
    draw(paint: Paint, seconds: number, ground: number, palm: number) {
      for (const one of petals) {
        one.left -= seconds;
        if (one.y < ground - 2) {
          one.vy += (palm * 0.62 - one.vy) * seconds * 1.6;
          one.vx += Math.cos(one.left * 2.3 + one.size) * palm * seconds;
          one.x += one.vx * seconds;
          one.y = Math.min(ground - 1, one.y + one.vy * seconds);
          one.turn += one.spin * seconds;
        }
        leaf(paint, one.x, one.y, one.size * Math.min(1, one.left), one.turn);
      }
      petals = petals.filter(({ left }) => left > 0);
    },
  };
}
