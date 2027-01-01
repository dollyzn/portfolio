/**
 * Como um vaso se parte. A parede dele é aberta em uma folha: `x` dá a volta e `y` sobe
 * do pé à boca. Os cacos nascem do ponto da batida: miúdos perto dela, grandes do outro
 * lado. Só contas, sem desenho, para servir também aos testes.
 */
export type Point = readonly [x: number, y: number];
/** Com quem uma beirada faz fronteira: o número de um caco, a boca, o pé, ou ninguém. */
export const RIM = -1;
export const FOOT = -2;
export const NONE = -3;
export type Shard = {
  /** O contorno, com um vizinho por trecho: `sides[n]` é o lado que vai de `line[n]` ao seguinte. */
  line: Point[];
  sides: number[];
  middle: Point;
};
/** A emenda entre dois cacos, ou entre um caco e o pé. */
export type Seam = { a: number; b: number; line: Point[] };
export type Fracture = { shards: Shard[]; /** O pé, que fica inteiro e de pé. */ foot: Shard; seams: Seam[] };
export type Sheet = { around: number; tall: number; /** Onde o pé acaba. */ foot: number };

export const dice = (seed: number) => {
  let state = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
};
export const areaOf = (line: readonly Point[]) => Math.abs(line.reduce((sum, [x, y], at) => sum + x * line[(at + 1) % line.length][1] - line[(at + 1) % line.length][0] * y, 0)) / 2;
/** A distância na folha, contando que ela se fecha em volta. */
export const apart = ([x, y]: Point, [u, v]: Point, around: number) => {
  const side = Math.abs(x - u) % around;
  return Math.hypot(Math.min(side, around - side), y - v);
};

const STEP = 0.045;
/** O tremido da quebra. É um campo só, igual para os dois lados de cada emenda: por isso os cacos sempre se encaixam. */
function createShake(around: number, tall: number, random: () => number) {
  const waves = [[2, 1.3, 0.05], [3, 2.1, 0.045], [5, 3.7, 0.03], [9, 6.1, 0.016], [15, 11, 0.009], [24, 17, 0.005]].map(([turns, up, size]) => ({ turns, up, size, a: random() * 7, b: random() * 7 }));
  return ([x, y]: Point): Point => {
    let [dx, dy] = [0, 0];
    for (const { turns, up, size, a, b } of waves) {
      const angle = (x / around) * Math.PI * 2 * turns;
      dx += Math.sin(angle + y * up + a) * size;
      dy += Math.cos(angle - y * up * 1.2 + b) * size;
    }
    // A boca do vaso continua lisa.
    const calm = Math.min(1, Math.max(0, (tall - y) / 0.25));
    return [x + dx, y + dy * calm];
  };
}

/** Corta um contorno por uma reta: fica o lado de `inside` positivo, e o corte ganha o nome do vizinho. */
function cut(line: Point[], sides: number[], inside: (point: Point) => number, neighbour: number) {
  const [next, names]: [Point[], number[]] = [[], []];
  line.forEach((from, at) => {
    const to = line[(at + 1) % line.length];
    const [here, there] = [inside(from), inside(to)];
    const cross = (): Point => [from[0] + ((to[0] - from[0]) * here) / (here - there), from[1] + ((to[1] - from[1]) * here) / (here - there)];
    if (here >= 0) {
      next.push(from);
      names.push(sides[at]);
      if (there < 0) {
        next.push(cross());
        names.push(neighbour);
      }
    } else if (there >= 0) {
      next.push(cross());
      names.push(sides[at]);
    }
  });
  return { line: next, sides: names };
}

/** Os pontos de onde os cacos crescem. Perto da batida eles se apertam. */
function sow({ around, tall, foot }: Sheet, hit: Point, count: number, random: () => number) {
  const room = Math.sqrt((around * (tall - foot)) / count);
  const seeds: Point[] = [];
  for (let tries = 0, ease = 1; seeds.length < count && tries < 3000; tries++) {
    const one: Point = [random() * around, foot + 0.12 + random() * (tall - foot - 0.2)];
    const far = apart(one, hit, around) / (around / 2);
    const need = room * (0.56 + 0.5 * Math.min(1, far)) * ease;
    if (seeds.every((other) => apart(one, other, around) > need)) seeds.push(one);
    else ease *= 0.9994;
  }
  return seeds;
}

export function breakUp(sheet: Sheet, hit: Point, count: number, seed: number): Fracture {
  const { around, tall, foot } = sheet;
  const random = dice(seed);
  const least = ((around * (tall - foot)) / count) * 0.36;
  let cells: { line: Point[]; sides: number[]; seed: Point }[] = [];
  // Um caco pequeno demais some debaixo do dedo: nesse caso a batida é sorteada de novo.
  for (let tries = 0; tries < 24; tries++) {
    const seeds = sow(sheet, hit, count, random);
    cells = seeds.map((own, at) => {
      let cell: { line: Point[]; sides: number[] } = {
        line: [[own[0] - around / 2, foot], [own[0] + around / 2, foot], [own[0] + around / 2, tall], [own[0] - around / 2, tall]],
        sides: [FOOT, NONE, RIM, NONE],
      };
      seeds.forEach((other, index) => {
        for (const turn of [-around, 0, around]) {
          if (index === at && !turn) continue;
          const [x, y] = [other[0] + turn, other[1]];
          const [mx, my, nx, ny] = [(own[0] + x) / 2, (own[1] + y) / 2, own[0] - x, own[1] - y];
          cell = cut(cell.line, cell.sides, ([px, py]) => (px - mx) * nx + (py - my) * ny, index);
        }
      });
      return { ...cell, seed: own };
    });
    if (cells.every(({ line, sides }, at) => areaOf(line) > least && !sides.includes(at))) break;
  }

  const shake = createShake(around, tall, random);
  const split = (from: Point, to: Point) => {
    const steps = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / STEP));
    return Array.from({ length: steps }, (_, at): Point => shake([from[0] + ((to[0] - from[0]) * at) / steps, from[1] + ((to[1] - from[1]) * at) / steps]));
  };
  const seams: Seam[] = [];
  const shards = cells.map(({ line, sides }, at): Shard => {
    const shard: Shard = { line: [], sides: [], middle: [0, 0] };
    line.forEach((from, index) => {
      const to = line[(index + 1) % line.length];
      const points = split(from, to);
      shard.line.push(...points);
      shard.sides.push(...points.map(() => sides[index]));
      if (sides[index] === FOOT || sides[index] > at) seams.push({ a: at, b: sides[index], line: [...points, shake(to)] });
    });
    const size = shard.line.length;
    shard.middle = [shard.line.reduce((sum, [x]) => sum + x, 0) / size, shard.line.reduce((sum, [, y]) => sum + y, 0) / size];
    return shard;
  });
  const top = [...split([around, foot], [0, foot]), shake([0, foot])];
  const base: Shard = { line: [[0, 0], [around, 0], ...top], sides: [NONE, NONE, ...top.slice(1).map(() => 0), NONE], middle: [around / 2, foot / 2] };
  return { shards, foot: base, seams };
}

/** O contorno guardado por quadradinho: o que fica inteiro dentro não precisa de corte. */
export function tile({ line }: Shard, step: Point): Point[][] {
  const [sx, sy] = step;
  const edges = new Set<string>();
  line.forEach(([x, y], at) => {
    const [u, v] = line[(at + 1) % line.length];
    for (let i = Math.floor(Math.min(x, u) / sx); i <= Math.floor(Math.max(x, u) / sx); i++) for (let j = Math.floor(Math.min(y, v) / sy); j <= Math.floor(Math.max(y, v) / sy); j++) edges.add(`${i},${j}`);
  });
  const [xs, ys] = [line.map(([x]) => x), line.map(([, y]) => y)];
  const tiles: Point[][] = [];
  for (let i = Math.floor(Math.min(...xs) / sx); i <= Math.floor(Math.max(...xs) / sx); i++)
    for (let j = Math.floor(Math.min(...ys) / sy); j <= Math.floor(Math.max(...ys) / sy); j++) {
      const [left, low, right, high] = [i * sx, j * sy, (i + 1) * sx, (j + 1) * sy];
      if (!edges.has(`${i},${j}`)) {
        if (holds(line, [left + sx / 2, low + sy / 2])) tiles.push([[left, low], [right, low], [right, high], [left, high]]);
        continue;
      }
      let part = { line, sides: line.map(() => 0) };
      for (const inside of [([x]: Point) => x - left, ([x]: Point) => right - x, ([, y]: Point) => y - low, ([, y]: Point) => high - y]) part = cut(part.line, part.sides, inside, 0);
      if (part.line.length > 2 && areaOf(part.line) > 1e-7) tiles.push(part.line);
    }
  return tiles;
}
export function holds(line: readonly Point[], [x, y]: Point) {
  let inside = false;
  for (let at = 0, last = line.length - 1; at < line.length; last = at++) {
    const [[ax, ay], [bx, by]] = [line[at], line[last]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
