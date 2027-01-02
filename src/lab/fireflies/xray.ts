import { DIM, GOLD, type Pen } from "../xray";
import { glowOf, orderOf, PERIOD } from "./swarm";

/** Um vaga-lume visto pelo relógio: o quanto está fora do tempo, em radianos, e o que ele toca. */
export type Hand = { drift: number; mine: boolean; label: string; lost?: boolean };
type Look = { now: number; hands: readonly Hand[]; words: { order: string } };

/**
 * O círculo da sincronia: cada brilho é uma volta. Quem está no tempo passa pelo alto junto com
 * os outros, e a seta do meio cresce conforme o grupo se acerta.
 */
export function drawCircle({ c, width, foot, line, dot, ring, tag }: Pen, { now, hands, words }: Look) {
  const size = Math.min(width * 0.34, (foot - 90) * 0.36, 210);
  const [x, y] = [width / 2, 74 + (foot - 90) / 2];
  const beat = ((now % PERIOD) / PERIOD) * Math.PI * 2;
  const spot = (drift: number, far: number) => ({ x: x + Math.sin(beat - drift) * far, y: y - Math.cos(beat - drift) * far });
  ring(x, y, size, 1, DIM, 1.5);
  for (let at = 0; at < 8; at++) {
    const turn = (at / 8) * Math.PI * 2;
    line([{ x: x + Math.sin(turn) * (size - 7), y: y - Math.cos(turn) * (size - 7) }, { x: x + Math.sin(turn) * (size + 7), y: y - Math.cos(turn) * (size + 7) }], at ? DIM : GOLD, at ? 1 : 2);
  }
  const order = orderOf(hands.map(({ drift }) => drift));
  // A média de todos: o ponto para onde cada um é puxado.
  const sum = hands.reduce((all, { drift }) => ({ x: all.x + Math.cos(drift), y: all.y + Math.sin(drift) }), { x: 0, y: 0 });
  const middle = spot(Math.atan2(sum.y, sum.x), size * order);
  for (const { drift, lost } of hands) {
    const from = spot(drift, size);
    // O elástico entre cada um e o grupo: some quando não há mais o que acertar.
    c.save();
    c.globalAlpha *= lost ? 0.1 : 0.55;
    c.setLineDash([3, 6]);
    line([from, middle], GOLD, 1);
    c.restore();
  }
  line([{ x, y }, middle], GOLD, 3);
  dot(middle.x, middle.y, 5, GOLD);
  const seen: { x: number; y: number }[] = [];
  for (const { drift, mine, label } of [...hands].sort((one) => (one.mine ? 1 : -1))) {
    const at = spot(drift, size);
    dot(at.x, at.y, 5 + glowOf(now, drift) * 9, mine ? GOLD : undefined);
    if (order > 0.97) continue;
    const name = spot(drift, size + 30);
    if (seen.some((one) => Math.abs(one.x - name.x) < 70 && Math.abs(one.y - name.y) < 22)) continue;
    seen.push(name);
    tag(label, name.x, name.y, mine ? GOLD : undefined, name.x < x - 12 ? "right" : name.x > x + 12 ? "left" : "center");
  }
  tag(`${words.order} ${Math.round(order * 100)}%`, x, y + size + 34, GOLD, "center");
}
