import { drawBeast, ROOTS, spotOn, type Act } from "./beasts";
import type { Beast, Spot } from "./hands";
import { createMorph, soften, trace, type Morph } from "./outline";
import { drawHand, type Girth } from "./silhouette";

/** O lado maior da grade em que os contornos são lidos. */
const GRID = 300;
/** As pontas que viram alguma coisa em cada pose, pelo número do ponto da mão. */
const TIPS: Record<Beast, readonly number[]> = { rabbit: [8, 12], bird: [8, 12, 16, 20], ox: [8, 20], dog: [12], giraffe: [8], turtle: [], owl: [8, 16], crab: [8], snail: [8, 12], whale: [12] };

export type WallHand = { /** Os pontos em pixels da parede. */ spots: readonly Spot[]; palm: number; girth: Girth; arm: number };
export type Stand = { beast: Beast; x: number; y: number; scale: number; face: 1 | -1; lean: number; act: Partial<Act> };

let sheet: { canvas: HTMLCanvasElement; paint: CanvasRenderingContext2D } | null = null;
const reading = () => {
  if (!sheet) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = GRID;
    sheet = { canvas, paint: canvas.getContext("2d", { willReadFrequently: true })! };
  }
  return sheet.paint;
};
/** Desenha em uma grade pequena e devolve a linha de volta em pixels da parede. */
function lineOf(box: { x: number; y: number; size: number }, draw: (paint: CanvasRenderingContext2D) => void): Spot[] {
  const paint = reading();
  paint.setTransform(1, 0, 0, 1, 0, 0);
  paint.clearRect(0, 0, GRID, GRID);
  paint.save();
  const zoom = GRID / box.size;
  paint.setTransform(zoom, 0, 0, zoom, -box.x * zoom, -box.y * zoom);
  paint.fillStyle = paint.strokeStyle = "#000";
  draw(paint);
  paint.restore();
  const { data } = paint.getImageData(0, 0, GRID, GRID);
  const loop = trace((x, y) => data[(y * GRID + x) * 4 + 3], GRID, GRID);
  return soften(loop, 2).map(({ x, y }) => ({ x: box.x + x / zoom, y: box.y + y / zoom }));
}

/** Prepara a passagem: o contorno das mãos como estão agora, e o do bicho no lugar em que ele vai nascer. */
export function createBirth(hands: readonly WallHand[], stand: Stand, floor: number): { draw(paint: CanvasRenderingContext2D, part: number, dx?: number, dy?: number): void } {
  const { beast, x, y, scale, face, lean, act } = stand;
  const order = [...hands].sort((a, b) => a.spots[9].x - b.spots[9].x);
  const spots = order.flatMap((hand) => hand.spots);
  const reach = 330 * scale;
  const edges = { left: Math.min(x - reach * 0.75, ...spots.map((spot) => spot.x)) - 40, right: Math.max(x + reach * 0.75, ...spots.map((spot) => spot.x)) + 40, top: Math.min(y - reach, ...spots.map((spot) => spot.y)) - 40 };
  const box = { x: edges.left, y: edges.top, size: Math.max(edges.right - edges.left, floor - edges.top) };
  const cos = Math.cos(lean * face);
  const sin = Math.sin(lean * face);
  const placed = (point: readonly [number, number]) => {
    const spot = spotOn(point, 0, 0, scale, face);
    return { x: x + spot.x * cos - spot.y * sin, y: y + spot.x * sin + spot.y * cos };
  };
  const tips = ROOTS[beast].tips.map(placed).sort((a, b) => a.x - b.x);
  const morphs: Morph[] = order.map((hand, which) => {
    const from = lineOf(box, (paint) => drawHand(paint, hand.spots, hand.palm, hand.girth, hand.arm));
    // De duas mãos, cada uma vira a sua metade, e as metades se sobrepõem no meio.
    const to = lineOf(box, (paint) => {
      if (order.length > 1) {
        const cut = box.size;
        paint.beginPath();
        paint.rect(which ? x - scale * 22 : x - cut, y - cut, cut + scale * 22 * (which ? 0 : 1), cut * 2);
        paint.clip();
      }
      drawBeast(paint, beast, x, y, scale, face, act, lean, true);
    });
    if (from.length < 8 || to.length < 8) return { at: () => [] };
    const elbow = hand.spots[0];
    const back = { x: (hand.spots[9].x + hand.spots[13].x) / 2, y: (hand.spots[9].y + hand.spots[13].y) / 2 };
    const arm = { x: elbow.x + (elbow.x - back.x) * 12, y: Math.max(elbow.y + (elbow.y - back.y) * 12, floor) };
    const ends = TIPS[beast].map((tip) => hand.spots[tip]).sort((a, b) => a.x - b.x);
    const mine = order.length > 1 ? tips.slice(which ? Math.ceil(tips.length / 2) : 0, which ? undefined : Math.ceil(tips.length / 2)) : tips;
    const count = Math.min(ends.length, mine.length);
    return createMorph(from, to, [{ from: arm, to: placed(ROOTS[beast].root) }, ...Array.from({ length: count }, (_, at) => ({ from: ends[ends.length === count ? at : Math.round((at * (ends.length - 1)) / Math.max(1, count - 1))], to: mine[at] }))]);
  });
  return {
    draw(paint, part, dx = 0, dy = 0) {
      for (const morph of morphs) {
        const line = morph.at(part);
        if (!line.length) continue;
        paint.beginPath();
        // Curvas pelos meios: o contorno sai liso em qualquer tamanho.
        line.forEach((spot, at) => {
          const next = line[(at + 1) % line.length];
          const [mx, my] = [(spot.x + next.x) / 2 + dx, (spot.y + next.y) / 2 + dy];
          if (!at) paint.moveTo(mx, my);
          else paint.quadraticCurveTo(spot.x + dx, spot.y + dy, mx, my);
        });
        paint.closePath();
        paint.fill();
      }
    },
  };
}
