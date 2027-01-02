import { BONE, DIM, GOLD, type Pen } from "../xray";
import { KEEP, LIDS, placeOf } from "./points";

type Spots = readonly { x: number; y: number }[];
const RING = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10];
const MOUTH = [61, 40, 37, 0, 267, 270, 291, 321, 405, 17, 181, 91, 61];

/** Os pontos que viajam, em cima do desenho que eles mexem. */
export function plateOf(pen: Pen, mine: Spots, theirs: Spots, say: { points: string; images: string; pace: string }) {
  const lines = (spots: Spots, colour: string) => {
    const go = (list: readonly number[]) => pen.line(list.map((index) => spots[placeOf(index)]), colour, 1);
    go(RING);
    go(MOUTH);
    for (const { up, low } of LIDS) [up, low].forEach(go);
  };
  lines(theirs, DIM);
  lines(mine, BONE);
  const shown = Math.min(KEEP.length, Math.floor(pen.age * 140));
  for (const spots of [mine, theirs]) spots.slice(0, shown).forEach(({ x, y }) => pen.dot(x, y, 1.8, spots === mine ? BONE : DIM));
  for (const { iris } of LIDS) for (const spots of [mine, theirs]) pen.ring(spots[placeOf(iris[0])].x, spots[placeOf(iris[0])].y, 6, 1, GOLD);
  const top = mine[placeOf(10)];
  const low = mine[placeOf(152)];
  const side = Math.max(mine[placeOf(454)].x, mine[placeOf(234)].x) + 14;
  pen.tag(say.points, side, top.y + 8);
  pen.tag(say.pace, side, top.y + 34);
  pen.tag(say.images, side, Math.min(pen.foot - 16, Math.max(top.y + 60, low.y - 20)), GOLD);
}
