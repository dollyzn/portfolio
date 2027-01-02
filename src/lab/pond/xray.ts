import { DIM, GOLD, type Pen } from "../xray";

type Spot = { x: number; y: number };
export type Chart = { /** Os peixes que esta tela conduz: onde estão, para onde olham e aonde vão. */ fish: readonly (Spot & { angle: number; speed: number; goal: Spot })[]; /** As janelas que mostram o lago, medidas daqui. */ panes: readonly { x: number; y: number; width: number; height: number }[] };
export type Road = { /** Por onde os recados vão. */ label: string; path: "direct" | "relay" | null; server: string; here: string; there: string };

/** A intenção de cada peixe: o rumo, o destino e a curva até ele. Com outro aparelho, o caminho dos recados. */
export function drawChart({ c, width, line, dot, ring, tag, age }: Pen, { fish, panes }: Chart, road: Road | null) {
  for (const { x, y, width: wide, height: tall } of panes) {
    c.save();
    c.setLineDash([2, 7]);
    line([{ x, y }, { x: x + wide, y }, { x: x + wide, y: y + tall }, { x, y: y + tall }, { x, y }], DIM, 1.5);
    c.restore();
  }
  for (const { x, y, angle, speed, goal } of fish) {
    const far = Math.hypot(goal.x - x, goal.y - y);
    c.save();
    c.globalAlpha *= 0.6;
    c.setLineDash([4, 7]);
    c.lineDashOffset = -age * 22;
    c.strokeStyle = c.shadowColor = DIM.replace("0.34", "0.8");
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(x, y);
    // Um peixe não vira no lugar: a curva sai pelo rumo em que ele já está.
    c.quadraticCurveTo(x + Math.cos(angle) * far * 0.45, y + Math.sin(angle) * far * 0.45, goal.x, goal.y);
    c.stroke();
    c.restore();
    ring(goal.x, goal.y, 4, 1, DIM, 1.2);
    const nose = 16 + speed * 0.22;
    line([{ x, y }, { x: x + Math.cos(angle) * nose, y: y + Math.sin(angle) * nose }], GOLD, 2);
    dot(x, y, 3.5, GOLD);
  }
  if (!road) return;
  const [left, right, y] = [Math.max(70, width * 0.2), width - Math.max(70, width * 0.2), 118];
  const high = road.path === "relay" ? 34 : 0;
  const middle = (left + right) / 2;
  const way = [{ x: left, y }, ...(high ? [{ x: middle, y: y - high }] : []), { x: right, y }];
  c.save();
  if (!road.path) c.setLineDash([3, 9]);
  line(way, road.path ? GOLD : DIM, 2);
  c.restore();
  if (road.path)
    for (let at = 0; at < 4; at++) {
      const part = (age * 0.45 + at / 4) % 1;
      for (const along of [part, 1 - part]) dot(left + (right - left) * along, y - (high ? high * (1 - Math.abs(along - 0.5) * 2) : 0), 2.6);
    }
  for (const [x, name] of [[left, road.here], [right, road.there]] as const) {
    dot(x, y, 6, GOLD);
    tag(name, x, y + 22, undefined, "center");
  }
  if (high) tag(road.server, middle, y - high - 18, undefined, "center");
  tag(road.label, middle, y + 22, GOLD, "center");
}
