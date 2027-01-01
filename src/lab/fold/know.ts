import { BEASTS, madeOf, RECIPES, type BeastId } from "./beasts.ts";
import { boundsOf, topAt, type Paper, type Spot } from "./paper.ts";

/** A figura vira um quadriculado: fora, liso ou estampado. */
const CELLS = 72;
const GRID = 34;
/** Metade do quadriculado de comparação, em raízes da área: cabe a figura mais comprida. */
const HALF = 1.75;
type Shape = { cells: Uint8Array; left: number; top: number; size: number; middle: Spot; /** A raiz da área: a medida da figura. */ unit: number };

function shapeOf(paper: Paper): Shape {
  const box = boundsOf(paper);
  const size = Math.max(box.width, box.height) * 1.04;
  const [left, top] = [box.x - size / 2, box.y - size / 2];
  const cells = new Uint8Array(CELLS * CELLS);
  let [count, x, y] = [0, 0, 0];
  for (let row = 0; row < CELLS; row++)
    for (let column = 0; column < CELLS; column++) {
      const spot = { x: left + ((column + 0.5) / CELLS) * size, y: top + ((row + 0.5) / CELLS) * size };
      const which = topAt(paper, spot);
      if (which < 0) continue;
      cells[row * CELLS + column] = paper[which].print ? 2 : 1;
      count++;
      x += spot.x;
      y += spot.y;
    }
  return { cells, left, top, size, middle: { x: x / count, y: y / count }, unit: (Math.sqrt(count) / CELLS) * size };
}
/** O quadriculado de comparação, no centro da figura, girado e talvez espelhado. */
function view(shape: Shape, angle: number, mirror: boolean) {
  const out = new Uint8Array(GRID * GRID);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  for (let row = 0; row < GRID; row++)
    for (let column = 0; column < GRID; column++) {
      const [u, v] = [(((column + 0.5) / GRID) * 2 - 1) * HALF * shape.unit * (mirror ? -1 : 1), (((row + 0.5) / GRID) * 2 - 1) * HALF * shape.unit];
      const [x, y] = [shape.middle.x + u * cos - v * sin, shape.middle.y + u * sin + v * cos];
      const [across, down] = [Math.floor(((x - shape.left) / shape.size) * CELLS), Math.floor(((y - shape.top) / shape.size) * CELLS)];
      if (across >= 0 && down >= 0 && across < CELLS && down < CELLS) out[row * GRID + column] = shape.cells[down * CELLS + across];
    }
  return out;
}
/** De 0 a 1. A forma manda; a cor trocada tira só uma parte. */
function likeness(a: Uint8Array, b: Uint8Array) {
  let [same, all] = [0, 0];
  for (let at = 0; at < a.length; at++) {
    if (!a[at] && !b[at]) continue;
    all++;
    if (a[at] && b[at]) same += a[at] === b[at] ? 1 : 0.7;
  }
  return all ? same / all : 0;
}

export type Known = { id: BeastId; score: number; /** Da figura de quem dobrou para a figura do bicho. */ angle: number; mirror: boolean; from: Spot; to: Spot; size: number };
let models: Map<BeastId, { shape: Shape; seen: Uint8Array }> | null = null;
const modelsOf = () => (models ??= new Map(BEASTS.map((id) => {
  const shape = shapeOf(madeOf(id));
  return [id, { shape, seen: view(shape, 0, false) }];
})));

/** Quão parecido tem que ser. Duas dobras à mão nunca saem iguais. */
export const ENOUGH = 0.828;

/** Que bicho é este, seja qual for a ordem das dobras. */
export function know(paper: Paper): Known | null {
  if (paper.length < 4) return null;
  const mine = shapeOf(paper);
  let best: Known | null = null;
  for (const mirror of [false, true])
    for (let turn = 0; turn < 36; turn++) {
      const angle = (turn / 36) * Math.PI * 2;
      const seen = view(mine, angle, mirror);
      for (const [id, model] of modelsOf()) {
        // Cachorro de cabeça para baixo é gato: estes só valem quase em pé.
        if (RECIPES[id].upright && Math.cos(angle) < 0.85) continue;
        const score = likeness(seen, model.seen);
        if (score > (best?.score ?? 0)) best = { id, score, angle, mirror, from: mine.middle, to: model.shape.middle, size: model.shape.unit / mine.unit };
      }
    }
  return best;
}
