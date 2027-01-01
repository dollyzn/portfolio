import { DIM, GOLD, type Pen } from "../xray";
import { bendAt, type Bend } from "./warp";

type Spot = { x: number; y: number };
export type Mark = { /** O rosto na tela: centro, tamanho e giro. */ x: number; y: number; s: number; a: number; /** Os pontos firmes que o rastreio segue. Vazio na mesa de exemplo, que não se mexe. */ points: readonly Spot[]; here: boolean; bend: Bend | null; eyes: readonly Spot[] };
const CELLS = 12;

/** A imagem vista como malha: onde o objeto se dobra, as linhas se dobram junto. E os pontos que seguram o rosto nele. */
export function drawMesh({ c, line, dot, ring, tag }: Pen, marks: readonly Mark[], words: { points: string; lost: string }) {
  for (const { x, y, s, a, points, here, bend, eyes } of marks) {
    if (!here) {
      tag(words.lost, x, y, GOLD, "center");
      continue;
    }
    const reach = s * 2.1;
    const bends = bend ? [bend] : [];
    const across = (row: number, upright: boolean) =>
      Array.from({ length: CELLS * 2 + 1 }, (_, at) => {
        const [u, v] = [(at / CELLS - 1) * reach, (row / (CELLS / 2) - 1) * reach];
        return bendAt(upright ? x + v : x + u, upright ? y + u : y + v, bends);
      });
    c.save();
    c.globalAlpha *= 0.75;
    for (let row = 0; row <= CELLS; row++) for (const upright of [false, true]) line(across(row, upright), DIM, 1);
    c.restore();
    for (const point of points) dot(point.x, point.y, 2.6, GOLD);
    // Três medidas bastam para prender um rosto: onde, de que tamanho e de que lado.
    ring(x, y, s, 1, undefined, 1.5);
    line([{ x, y }, { x: x + Math.sin(a) * s, y: y - Math.cos(a) * s }], GOLD, 2);
    dot(x, y, 4, GOLD);
    for (const eye of eyes) ring(eye.x, eye.y, s * 0.2, 1, undefined, 1.2);
    if (points.length) tag(`${points.length} ${words.points}`, x, y + s + 20, GOLD, "center");
  }
}
