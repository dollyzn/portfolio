import * as T from "three";
import { THICK, type Clay } from "./clay";
import { NONE, RIM, tile, type Point, type Shard } from "./fracture";

/** A parede curva pede ladrilhos pequenos: 64 em volta bastam para a luz correr lisa. */
const AROUND = 64;
const UP = 34;

/** Um caco de verdade: esmalte por fora, outro por dentro e o barro na quebra. */
export function shardMesh(clay: Clay, shard: Shard, whole = false) {
  const [spots, faces, maps]: [number[], number[], number[]] = [[], [], []];
  const sets: number[][] = [[], [], []];
  const put = (point: Point, deep: number, lean?: { x: number; y: number; z: number }) => {
    const [spot, normal] = [clay.at(point, deep), lean ?? clay.normal(point)];
    const side = lean || !deep ? 1 : -1;
    spots.push(spot.x, spot.y, spot.z);
    faces.push(normal.x * side, normal.y * side, normal.z * side);
    maps.push(point[0] / clay.around, point[1] / clay.tall);
    return spots.length / 3 - 1;
  };
  for (const part of tile(shard, [clay.around / AROUND, clay.tall / UP]))
    for (const deep of [0, 1]) {
      const at = part.map((point) => put(point, deep));
      // O leque só vale para pedaço convexo; os outros passam pelo triangulador.
      const fans = part.length < 5 ? Array.from({ length: part.length - 2 }, (_, n) => [0, n + 1, n + 2]) : T.ShapeUtils.triangulateShape(part.map(([x, y]) => new T.Vector2(x, y)), []);
      for (const [a, b, c] of fans) sets[deep].push(...(deep ? [at[a], at[c], at[b]] : [at[a], at[b], at[c]]));
    }
  shard.line.forEach((from, at) => {
    if (shard.sides[at] === NONE) return;
    const to = shard.line[(at + 1) % shard.line.length];
    const [a, b, c] = [clay.at(from), clay.at(to), clay.at(from, 1)].map(({ x, y, z }) => new T.Vector3(x, y, z));
    const lean = b.sub(a).cross(c.sub(a)).normalize().negate();
    const [one, two, three, four] = [put(from, 0, lean), put(to, 0, lean), put(from, 1, lean), put(to, 1, lean)];
    sets[shard.sides[at] === RIM ? 0 : 2].push(one, three, two, two, three, four);
  });
  if (whole) {
    // O fundo: por dentro, o esmalte; por baixo, o barro com o anel do pé.
    for (const [y, up, set, size] of [[THICK * 1.7, 1, 1, clay.ring * 1.08], [0.05, -1, 2, clay.ring - 0.02]] as const) {
      const middle = spots.length / 3;
      spots.push(0, y, 0);
      faces.push(0, up, 0);
      maps.push(0.5, 0.05);
      for (let turn = 0; turn <= 40; turn++) {
        const angle = (turn / 40) * Math.PI * 2;
        spots.push(Math.sin(angle) * size, y, Math.cos(angle) * size);
        faces.push(0, up, 0);
        maps.push(0.5, 0.05);
        if (turn) sets[set].push(middle, middle + (up > 0 ? turn : turn + 1), middle + (up > 0 ? turn + 1 : turn));
      }
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(spots, 3));
  shape.setAttribute("normal", new T.Float32BufferAttribute(faces, 3));
  shape.setAttribute("uv", new T.Float32BufferAttribute(maps, 2));
  shape.setIndex(sets.flat());
  let from = 0;
  sets.forEach((set, at) => {
    shape.addGroup(from, set.length, at);
    from += set.length;
  });
  return shape;
}

/** Um fio sobre uma linha da parede, um pouco mais alto que ela. Cresce do começo ao fim pelo `drawRange`. */
export function thread(clay: Clay, line: readonly Point[], wide: number, { deep = 0, rise = 0.42, closed = false } = {}) {
  const ARC = 5;
  const [spots, faces, index]: [number[], number[], number[]] = [[], [], []];
  const points = [...line];
  if (closed) points.push(line[0]);
  else {
    // As pontas passam um pouco do fim: onde três emendas se encontram, não sobra fresta.
    const past = (a: Point, b: Point): Point => {
      const size = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      return [a[0] + ((a[0] - b[0]) / size) * wide * 0.5, a[1] + ((a[1] - b[1]) / size) * wide * 0.5];
    };
    points[0] = past(line[0], line[1]);
    points[points.length - 1] = past(line[line.length - 1], line[line.length - 2]);
  }
  const way = new T.Vector3();
  const [out, side, lean] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const spot = (point: Point) => {
    const { x, y, z } = clay.at(point, deep);
    return new T.Vector3(x, y, z);
  };
  const places = points.map(spot);
  points.forEach((point, at) => {
    const normal = clay.normal(point);
    out.set(normal.x, normal.y, normal.z).multiplyScalar(deep ? -1 : 1);
    way.subVectors(places[Math.min(places.length - 1, at + 1)], places[Math.max(0, at - 1)]).normalize();
    side.crossVectors(out, way).normalize();
    // O ouro é posto à mão: o fio engrossa e afina.
    const half = (wide / 2) * (1 + 0.28 * Math.sin(at * 0.83 + line[0][0] * 9) + 0.16 * Math.sin(at * 2.3));
    for (let step = 0; step < ARC; step++) {
      const angle = (step / (ARC - 1)) * Math.PI;
      lean.copy(side).multiplyScalar(-Math.cos(angle)).addScaledVector(out, Math.sin(angle));
      const from = places[at];
      const high = Math.sin(angle) * half * rise * 2 + 0.002;
      spots.push(from.x - side.x * Math.cos(angle) * half + out.x * high, from.y - side.y * Math.cos(angle) * half + out.y * high, from.z - side.z * Math.cos(angle) * half + out.z * high);
      faces.push(lean.x, lean.y, lean.z);
    }
    if (!at) return;
    for (let step = 0; step < ARC - 1; step++) {
      const [a, b] = [(at - 1) * ARC + step, at * ARC + step];
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  });
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(spots, 3));
  shape.setAttribute("normal", new T.Float32BufferAttribute(faces, 3));
  shape.setIndex(index);
  return Object.assign(shape, { whole: index.length, /** Quantos índices cada passo da linha gasta. */ each: (ARC - 1) * 6 });
}
