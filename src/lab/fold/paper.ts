export type Spot = { x: number; y: number };
/** Um pedaço liso de papel entre vincos. `at` é onde ele está agora; `on`, onde ele fica na folha aberta. Os dois têm os mesmos cantos, na mesma ordem. */
export type Layer = { at: Spot[]; on: Spot[]; /** O lado estampado está para cima. */ print: boolean };
/** De baixo para cima. */
export type Paper = Layer[];
export type Fold = { from: Spot; to: Spot } | "turn";

/** O que é menor que isto não existe: nem aresta, nem sobra de camada. */
const TINY = 1e-6;
const SLIVER = 1e-4;

/** A folha nova, em pé sobre um canto, com o lado liso para cima. */
export const sheet = (): Paper => {
  const corners = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
  return [{ at: corners, on: corners, print: false }];
};

type Line = { x: number; y: number; far: number };
/** Quanto um ponto passou do vinco. Positivo é o lado que se mexe. */
const past = (line: Line, { x, y }: Spot) => line.x * x + line.y * y - line.far;
export const flipOver = (line: Line, spot: Spot): Spot => {
  const far = 2 * past(line, spot);
  return { x: spot.x - line.x * far, y: spot.y - line.y * far };
};
/** O vinco que leva um ponto até outro: a linha no meio dos dois. */
export function creaseOf(from: Spot, to: Spot): Line | null {
  const long = Math.hypot(from.x - to.x, from.y - to.y);
  if (long < 0.01) return null;
  const line = { x: (from.x - to.x) / long, y: (from.y - to.y) / long };
  return { ...line, far: (line.x * (from.x + to.x) + line.y * (from.y + to.y)) / 2 };
}

const areaOf = (spots: readonly Spot[]) => Math.abs(spots.reduce((sum, { x, y }, at) => sum + x * spots[(at + 1) % spots.length].y - y * spots[(at + 1) % spots.length].x, 0)) / 2;

/** Corta uma camada pelo vinco. Os cantos na folha aberta são cortados na mesma proporção. */
function split({ at, on, print }: Layer, line: Line) {
  const sides: { stay: Layer; go: Layer } = { stay: { at: [], on: [], print }, go: { at: [], on: [], print } };
  at.forEach((spot, index) => {
    const next = (index + 1) % at.length;
    const [here, there] = [past(line, spot), past(line, at[next])];
    const put = (side: Layer, now: Spot, flat: Spot) => {
      side.at.push(now);
      side.on.push(flat);
    };
    if (here <= TINY) put(sides.stay, spot, on[index]);
    if (here >= -TINY) put(sides.go, spot, on[index]);
    if ((here > TINY && there < -TINY) || (here < -TINY && there > TINY)) {
      const part = here / (here - there);
      const mix = (a: Spot, b: Spot) => ({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part });
      for (const side of [sides.stay, sides.go]) put(side, mix(spot, at[next]), mix(on[index], on[next]));
    }
  });
  const real = (layer: Layer) => (layer.at.length > 2 && areaOf(layer.at) > SLIVER ? layer : null);
  return { stay: real(sides.stay), go: real(sides.go) };
}

/** Dentro, ou a menos de `slack` da beirada. Toda camada é convexa. */
export function covers(spots: readonly Spot[], { x, y }: Spot, slack = 0.002) {
  let turn = 0;
  for (let at = 0; at < spots.length; at++) {
    const [a, b] = [spots[at], spots[(at + 1) % spots.length]];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    if (long < TINY) continue;
    const side = ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) / long;
    if (Math.abs(side) <= slack) continue;
    if (turn && Math.sign(side) !== turn) return false;
    turn = Math.sign(side);
  }
  // Na linha de uma aresta, mas longe dela.
  const box = [Math.min(...spots.map((spot) => spot.x)), Math.max(...spots.map((spot) => spot.x)), Math.min(...spots.map((spot) => spot.y)), Math.max(...spots.map((spot) => spot.y))];
  return x > box[0] - slack && x < box[1] + slack && y > box[2] - slack && y < box[3] + slack;
}

/** O pedaço em comum de duas camadas. */
function overlap(a: readonly Spot[], b: readonly Spot[]) {
  const middle = { x: b.reduce((sum, { x }) => sum + x, 0) / b.length, y: b.reduce((sum, { y }) => sum + y, 0) / b.length };
  let left = [...a];
  for (let at = 0; at < b.length && left.length > 2; at++) {
    const [from, to] = [b[at], b[(at + 1) % b.length]];
    const inside = Math.sign((to.x - from.x) * (middle.y - from.y) - (to.y - from.y) * (middle.x - from.x));
    const side = ({ x, y }: Spot) => inside * ((to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x));
    left = left.flatMap((spot, index) => {
      const next = left[(index + 1) % left.length];
      const [here, there] = [side(spot), side(next)];
      const cut = here * there < 0 ? [{ x: spot.x + ((next.x - spot.x) * here) / (here - there), y: spot.y + ((next.y - spot.y) * here) / (here - there) }] : [];
      return here >= 0 ? [spot, ...cut] : cut;
    });
  }
  return left.length > 2 ? left : [];
}

/** O vinco ou a borda que duas camadas dividem, visto onde está agora. */
function hinge(a: Layer, b: Layer): [Spot, Spot] | null {
  for (let at = 0; at < a.on.length; at++) {
    const [p, q] = [a.on[at], a.on[(at + 1) % a.on.length]];
    const long = Math.hypot(q.x - p.x, q.y - p.y);
    if (long < SLIVER) continue;
    const way = { x: (q.x - p.x) / long, y: (q.y - p.y) / long };
    const along = ({ x, y }: Spot) => (x - p.x) * way.x + (y - p.y) * way.y;
    const off = ({ x, y }: Spot) => Math.abs((x - p.x) * way.y - (y - p.y) * way.x);
    for (let other = 0; other < b.on.length; other++) {
      const [r, s] = [b.on[other], b.on[(other + 1) % b.on.length]];
      if (off(r) > SLIVER || off(s) > SLIVER) continue;
      const [from, to] = [Math.max(0, Math.min(along(r), along(s))), Math.min(long, Math.max(along(r), along(s)))];
      if (to - from < SLIVER) continue;
      const [u, v] = [a.at[at], a.at[(at + 1) % a.at.length]];
      const mix = (part: number) => ({ x: u.x + (v.x - u.x) * part, y: u.y + (v.y - u.y) * part });
      return [mix(from / long), mix(to / long)];
    }
  }
  return null;
}

/** A camada de cima embaixo do dedo. */
export const topAt = (paper: Paper, spot: Spot, slack?: number) => paper.findLastIndex(({ at }) => covers(at, spot, slack));

/**
 * Dobra para cima o que está embaixo do dedo. Vai junto só o que não tem como ficar:
 * o que está preso do lado que se mexe, e o que está em cima dele. Nada rasga e nada
 * atravessa outra camada.
 */
export function fold(paper: Paper, from: Spot, to: Spot): { paper: Paper; /** Quantas camadas do topo são as que se mexeram. */ moved: number } | null {
  const line = creaseOf(from, to);
  const first = topAt(paper, from, 0.01);
  if (!line || first < 0) return null;
  const going = new Set([first]);
  const over = (layer: Layer) => split(layer, line).go;
  for (const queue = [first]; queue.length; ) {
    const which = queue.pop()!;
    const mine = over(paper[which]);
    if (!mine) continue;
    paper.forEach((other, index) => {
      if (going.has(index)) return;
      const joint = hinge(paper[which], other);
      const tied = joint && joint.some((spot) => past(line, spot) > 0.002);
      const above = index > which && over(other);
      if (!tied && !(above && areaOf(overlap(mine.at, above.at)) > 0.001)) return;
      going.add(index);
      queue.push(index);
    });
  }
  const stay: Paper = [];
  const lifted: Paper = [];
  paper.forEach((layer, index) => {
    if (!going.has(index)) return stay.push(layer);
    const cut = split(layer, line);
    if (cut.stay) stay.push(cut.stay);
    if (cut.go) lifted.push({ at: cut.go.at.map((spot) => flipOver(line, spot)), on: cut.go.on, print: !cut.go.print });
  });
  return lifted.length ? { paper: [...stay, ...lifted.reverse()], moved: lifted.length } : null;
}

/** Vira tudo de costas. */
export const turn = (paper: Paper): Paper => paper.map(({ at, on, print }) => ({ at: at.map(({ x, y }) => ({ x: -x, y })), on, print: !print })).reverse();

export const apply = (paper: Paper, step: Fold): Paper => (step === "turn" ? turn(paper) : (fold(paper, step.from, step.to)?.paper ?? paper));

/** Os cantos por onde dá para pegar, sem repetir. */
export function cornersOf(paper: Paper): Spot[] {
  const out: Spot[] = [];
  for (const { at } of paper) for (const spot of at) if (!out.some(({ x, y }) => Math.hypot(x - spot.x, y - spot.y) < 0.02)) out.push(spot);
  return out;
}

export function boundsOf(paper: Paper) {
  const spots = paper.flatMap(({ at }) => at);
  const [xs, ys] = [spots.map(({ x }) => x), spots.map(({ y }) => y)];
  const [left, right, top, low] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { x: (left + right) / 2, y: (top + low) / 2, width: right - left, height: low - top };
}

/**
 * Para onde o papel quer ir: outro canto, o meio de uma borda, ou um vinco que passa
 * por um canto e cai no eixo da figura. Mão nenhuma acerta o canto no olho.
 */
export function snap(paper: Paper, from: Spot, to: Spot, near: number): { to: Spot; caught: boolean } {
  const corners = cornersOf(paper);
  const middle = boundsOf(paper);
  const targets: Spot[] = [...corners, { x: middle.x, y: middle.y }];
  for (const { at } of paper) at.forEach((spot, index) => targets.push({ x: (spot.x + at[(index + 1) % at.length].x) / 2, y: (spot.y + at[(index + 1) % at.length].y) / 2 }));
  for (const pivot of corners) {
    const far = Math.hypot(pivot.x - from.x, pivot.y - from.y);
    if (far < 0.05) continue;
    // O vinco passa pelo canto quando os dois pontos estão à mesma distância dele.
    for (const other of [...corners, middle]) {
      const long = Math.hypot(other.x - pivot.x, other.y - pivot.y);
      if (long > 0.05) targets.push({ x: pivot.x + ((other.x - pivot.x) / long) * far, y: pivot.y + ((other.y - pivot.y) / long) * far });
    }
  }
  let [best, least] = [to, near];
  for (const spot of targets) {
    const gap = Math.hypot(spot.x - to.x, spot.y - to.y);
    if (gap < least && Math.hypot(spot.x - from.x, spot.y - from.y) > 0.05) [best, least] = [spot, gap];
  }
  if (best !== to) return { to: best, caught: true };
  for (const pivot of corners) {
    const far = Math.hypot(pivot.x - from.x, pivot.y - from.y);
    const long = Math.hypot(pivot.x - to.x, pivot.y - to.y);
    if (far < 0.05 || long < 0.05 || Math.abs(far - long) > near * 0.6) continue;
    return { to: { x: pivot.x + ((to.x - pivot.x) / long) * far, y: pivot.y + ((to.y - pivot.y) / long) * far }, caught: true };
  }
  return { to, caught: false };
}
