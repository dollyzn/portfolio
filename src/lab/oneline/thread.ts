import type { Stroke } from "./strokes.ts";

/** De um traço para outro, pelo lugar em que eles chegam mais perto. */
type Link = { from: number; at: number; to: number; into: number; gap: number };

/** As pontes mais curtas que ligam todos os traços sem fechar nenhuma volta. */
function bridge(strokes: readonly Stroke[], width: number, height: number) {
  const parent = strokes.map((_, at) => at);
  const root = (at: number): number => {
    while (parent[at] !== at) at = parent[at] = parent[parent[at]];
    return at;
  };
  const tip = (which: number, at: number) => at < 6 || at > strokes[which].length - 8;
  const links: Link[] = [];
  let left = strokes.length - 1;
  // Cada volta olha mais longe. Quase tudo se liga na primeira.
  for (let far = 7; left > 0; far *= 2.2) {
    const cell = far;
    const across = Math.ceil(width / cell) + 1;
    const cells = new Map<number, number[]>();
    const spots: number[] = [];
    strokes.forEach((stroke, which) => {
      for (let at = 0; at < stroke.length; at += far > 20 ? 6 : 2) {
        const key = Math.floor(stroke[at + 1] / cell) * across + Math.floor(stroke[at] / cell);
        const list = cells.get(key);
        if (list) list.push(which, at);
        else cells.set(key, [which, at]);
        spots.push(which, at);
      }
    });
    const best = new Map<number, Link>();
    for (let spot = 0; spot < spots.length; spot += 2) {
      const [from, at] = [spots[spot], spots[spot + 1]];
      const [x, y, home] = [strokes[from][at], strokes[from][at + 1], root(from)];
      const [column, row] = [Math.floor(x / cell), Math.floor(y / cell)];
      for (let up = -1; up <= 1; up++)
        for (let side = -1; side <= 1; side++) {
          const list = cells.get((row + up) * across + column + side);
          if (!list) continue;
          for (let one = 0; one < list.length; one += 2) {
            const [to, into] = [list[one], list[one + 1]];
            if (to <= from || root(to) === home) continue;
            const real = Math.hypot(strokes[to][into] - x, strokes[to][into + 1] - y);
            if (real > far) continue;
            // De ponta para ponta parece um traço que continua; do meio para o meio, um degrau de escada.
            const gap = real + (tip(from, at) ? 0 : 1.6) + (tip(to, into) ? 0 : 1.6);
            const key = from * strokes.length + to;
            const old = best.get(key);
            if (!old || gap < old.gap) best.set(key, { from, at, to, into, gap });
          }
        }
    }
    for (const link of [...best.values()].sort((a, b) => a.gap - b.gap)) {
      const [a, b] = [root(link.from), root(link.to)];
      if (a === b) continue;
      parent[a] = b;
      links.push(link);
      left--;
    }
    if (far > Math.max(width, height) * 3) break;
  }
  return links;
}

/**
 * Passa por todos os traços sem levantar a caneta. As ligações formam uma árvore, e
 * a linha dá a volta nela: vai por um lado, volta pelo outro, um fio ao lado do
 * primeiro. É assim que se rabisca, e é por isso que nenhum salto aparece.
 */
export function threadOf(strokes: readonly Stroke[], width: number, height: number, wobble = 0.55): Float32Array {
  if (!strokes.length) return new Float32Array(0);
  const doors: { at: number; to: number; into: number }[][] = strokes.map(() => []);
  for (const { from, at, to, into } of bridge(strokes, width, height)) {
    doors[from].push({ at, to, into });
    doors[to].push({ at: into, to: from, into: at });
  }
  // Começa pelo traço mais baixo à esquerda: a caneta entra pelo pé da folha.
  let [start, enter, best] = [0, 0, -Infinity];
  strokes.forEach((stroke, which) => {
    for (const at of [0, stroke.length - 2]) if (stroke[at + 1] - stroke[at] * 0.5 > best) [start, enter, best] = [which, at, stroke[at + 1] - stroke[at] * 0.5];
  });
  const out: number[] = [];
  const put = (stroke: Stroke, at: number) => {
    const [x, y] = [stroke[at], stroke[at + 1]];
    // O tremor da mão muda devagar com o caminho: a volta nunca cai em cima da ida.
    const long = out.length * 0.045;
    out.push(x + wobble * Math.sin(long + Math.sin(long * 0.37) * 2), y + wobble * Math.cos(long * 0.83 + 1.7));
  };
  // Pilha no lugar de recursão: um retrato tem milhares de traços em fila.
  type Turn = { which: number; path: number[]; next: number; done: Set<number> };
  const enterAt = (which: number, at: number, came: number): Turn => {
    const long = strokes[which].length;
    const path: number[] = [];
    // Até a ponta mais perto, de volta por tudo até a outra, e de volta para a porta.
    const [close, other] = at < long / 2 ? [0, long - 2] : [long - 2, 0];
    const run = (from: number, to: number) => {
      for (let spot = from; spot !== to; spot += Math.sign(to - from) * 2) path.push(spot);
    };
    run(at, close);
    run(close, other);
    run(other, at);
    path.push(at);
    return { which, path, next: 0, done: new Set([came]) };
  };
  const stack = [enterAt(start, enter, -1)];
  while (stack.length) {
    const turn = stack[stack.length - 1];
    if (turn.next >= turn.path.length) {
      stack.pop();
      continue;
    }
    const at = turn.path[turn.next];
    put(strokes[turn.which], at);
    const door = doors[turn.which].find((one) => one.at === at && !turn.done.has(one.to));
    if (door) {
      turn.done.add(door.to);
      stack.push(enterAt(door.to, door.into, turn.which));
      // Na volta, este mesmo ponto entra outra vez: a ponte tem ida e volta.
      continue;
    }
    turn.next++;
  }
  return round(even(out, 1.1), 2);
}

export const lengthOf = (line: Float32Array) => {
  let sum = 0;
  for (let at = 2; at < line.length; at += 2) sum += Math.hypot(line[at] - line[at - 2], line[at + 1] - line[at - 1]);
  return sum;
};

/** O mesmo caminho com os pontos a passos iguais. */
export function even(line: ArrayLike<number>, step: number) {
  const out: number[] = [line[0], line[1]];
  let rest = step;
  for (let at = 2; at < line.length; at += 2) {
    let [x, y] = [line[at - 2], line[at - 1]];
    let far = Math.hypot(line[at] - x, line[at + 1] - y);
    while (far >= rest) {
      const part = rest / far;
      [x, y] = [x + (line[at] - x) * part, y + (line[at + 1] - y) * part];
      out.push(x, y);
      far -= rest;
      rest = step;
    }
    rest -= far;
  }
  return Float32Array.from(out);
}

/** A mão não faz quina: cada ponto vira a média dos vizinhos no caminho. As duas pontas ficam onde estão. */
export function round(line: Float32Array, reach: number, laps = 3) {
  let read = line;
  const count = line.length / 2;
  for (let lap = 0; lap < laps; lap++) {
    const write = new Float32Array(read.length);
    for (let axis = 0; axis < 2; axis++) {
      let sum = 0;
      const take = (at: number) => read[Math.min(count - 1, Math.max(0, at)) * 2 + axis];
      for (let at = -reach; at <= reach; at++) sum += take(at);
      for (let at = 0; at < count; at++) {
        write[at * 2 + axis] = sum / (reach * 2 + 1);
        sum += take(at + reach + 1) - take(at - reach);
      }
    }
    read = write;
  }
  return read;
}
