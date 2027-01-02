import { FIRM, KEEP, LIDS, placeOf, type Face, type Portrait } from "./points.ts";

/** Quantos pontos do rosto puxam cada ponto da linha. */
const PULLS = 9;
/** Por quantos vizinhos da linha o puxão se espalha. */
const SOFT = 2;
const IRIS = new Set<number>(LIDS.flatMap(({ iris }) => iris));
const FREE = KEEP.map((index, at) => ({ index, at })).filter(({ index }) => !IRIS.has(index));

type Turn = { a: number; b: number; c: number; d: number; x: number; y: number };
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const smooth = (value: number) => clamp(value, 0, 1) ** 2 * (3 - 2 * clamp(value, 0, 1));

/** O giro, o tamanho e a inclinação que levam um rosto ao outro, pelos pontos que a boca não mexe. */
function turnOf(from: Face, to: Face): Turn {
  const places = FIRM.map(placeOf);
  const mean = (face: Face, axis: number) => places.reduce((sum, at) => sum + face[at * 2 + axis], 0) / places.length;
  const [fx, fy, tx, ty] = [mean(from, 0), mean(from, 1), mean(to, 0), mean(to, 1)];
  let [xx, xy, yy, xu, yu, xv, yv] = [0, 0, 0, 0, 0, 0, 0];
  for (const at of places) {
    const [x, y, u, v] = [from[at * 2] - fx, from[at * 2 + 1] - fy, to[at * 2] - tx, to[at * 2 + 1] - ty];
    [xx, xy, yy, xu, yu, xv, yv] = [xx + x * x, xy + x * y, yy + y * y, xu + x * u, yu + y * u, xv + x * v, yv + y * v];
  }
  const det = xx * yy - xy * xy || 1;
  const [a, b] = [(xu * yy - yu * xy) / det, (yu * xx - xu * xy) / det];
  const [c, d] = [(xv * yy - yv * xy) / det, (yv * xx - xv * xy) / det];
  return { a, b, c, d, x: tx - a * fx - b * fy, y: ty - c * fx - d * fy };
}

const spot = (face: Face, index: number) => ({ x: face[placeOf(index) * 2], y: face[placeOf(index) * 2 + 1] });
/** A altura de uma pálpebra em um lugar do olho, de 0, o canto de fora, a 1, o de dentro. */
function lidAt(face: Face, lid: readonly number[], along: number) {
  const place = clamp(along, 0, 1) * (lid.length - 1);
  const low = Math.min(lid.length - 2, Math.floor(place));
  const [a, b] = [spot(face, lid[low]), spot(face, lid[low + 1])];
  return { x: a.x + (b.x - a.x) * (place - low), y: a.y + (b.y - a.y) * (place - low) };
}

/**
 * O retrato vira marionete. Cada ponto da linha é amarrado aos pontos do rosto mais perto
 * dele: a cabeça leva tudo junto, e a boca, os olhos e a testa puxam o que é deles. A linha é
 * sempre a mesma, só muda de lugar, e por isso nunca pisca nem treme.
 */
export function createPuppet({ line, force, face: still }: Portrait) {
  const count = force.length;
  const [left, right, top, chin] = [spot(still, 234), spot(still, 454), spot(still, 10), spot(still, 152)];
  const size = Math.max(Math.hypot(right.x - left.x, right.y - left.y), Math.hypot(top.x - chin.x, top.y - chin.y) * 0.72);
  const pulls = new Uint16Array(count * PULLS);
  const weights = new Float32Array(count * PULLS);
  /** De 0 a 1: o quanto este ponto é do corpo, que fica quando a cabeça vira. */
  const body = new Float32Array(count);
  /** O quanto ele pode vibrar com a voz: muito no cabelo e no ombro, quase nada no rosto. */
  const loose = new Float32Array(count);
  /** Os pontos da pupila: de qual olho, e onde estavam em volta do meio dela. */
  const pupils = new Int8Array(count).fill(-1);
  const eyes = LIDS.map(({ up, low, iris }) => {
    const [center, lid, under] = [spot(still, iris[0]), lidAt(still, up, 0.5), lidAt(still, low, 0.5)];
    return { center, open: Math.hypot(lid.x - under.x, lid.y - under.y), wide: Math.hypot(spot(still, up[0]).x - spot(still, up[4]).x, spot(still, up[0]).y - spot(still, up[4]).y) };
  });
  const eyeTop = (top.y + chin.y) / 2;
  for (let at = 0; at < count; at++) {
    const [x, y] = [line[at * 2], line[at * 2 + 1]];
    const near = FREE.map(({ at: place }) => ({ place, far: Math.hypot(still[place * 2] - x, still[place * 2 + 1] - y) })).sort((a, b) => a.far - b.far).slice(0, PULLS);
    // Longe do rosto só a cabeça leva: o cabelo não sorri.
    const hold = Math.exp(-((near[0].far / (size * 0.14)) ** 2));
    const each = near.map(({ far }) => 1 / (far * far + (size * 0.02) ** 2) ** 1.25);
    const all = each.reduce((sum, one) => sum + one, 0);
    near.forEach(({ place }, pull) => {
      pulls[at * PULLS + pull] = place;
      weights[at * PULLS + pull] = (each[pull] / all) * hold;
    });
    const off = Math.abs(x - (left.x + right.x) / 2) / size;
    body[at] = y > eyeTop ? smooth((y - chin.y) / (size * 0.42) + Math.max(0, off - 0.75) * 0.8) * (1 - hold) : 0;
    loose[at] = 0.12 + 0.88 * (1 - hold);
    eyes.forEach(({ center, open, wide }, eye) => {
      if (open > wide * 0.14 && Math.hypot(x - center.x, y - center.y) < open * 0.5) pupils[at] = eye;
    });
  }

  const own = new Float32Array(count * 2);

  return {
    size,
    count,
    force,
    loose,
    /** Leva a linha para outro rosto. `sway` é o quanto o corpo acompanha, já alisado. */
    pose(face: Face, out: Float32Array) {
      const turn = turnOf(still, face);
      const drop = { x: turn.a * chin.x + turn.b * chin.y + turn.x - chin.x, y: turn.c * chin.x + turn.d * chin.y + turn.y - chin.y };
      // De lado, o alto da cabeça fica para trás do rosto.
      const lean = (shape: Face) => (spot(shape, 4).x - (spot(shape, 234).x + spot(shape, 454).x) / 2) / size;
      const yaw = clamp(lean(face) - lean(still), -0.5, 0.5);
      for (let at = 0; at < count; at++) {
        const [x, y] = [line[at * 2], line[at * 2 + 1]];
        const eye = pupils[at];
        if (eye >= 0) {
          const { up, low, iris } = LIDS[eye];
          const center = spot(face, iris[0]);
          let [px, py] = [center.x + turn.a * (x - eyes[eye].center.x) + turn.b * (y - eyes[eye].center.y), center.y + turn.c * (x - eyes[eye].center.x) + turn.d * (y - eyes[eye].center.y)];
          // A pupila não passa da pálpebra: na piscada, ela some dentro do traço.
          const [out_, into] = [spot(face, up[0]), spot(face, up[4])];
          const along = ((px - out_.x) * (into.x - out_.x) + (py - out_.y) * (into.y - out_.y)) / ((into.x - out_.x) ** 2 + (into.y - out_.y) ** 2 || 1);
          const [lid, under] = [lidAt(face, up, along), lidAt(face, low, along)];
          const open = (lid.x - under.x) ** 2 + (lid.y - under.y) ** 2;
          const high = open > 0.04 ? clamp(((px - under.x) * (lid.x - under.x) + (py - under.y) * (lid.y - under.y)) / open, 0, 1) : 1;
          const inside = { x: under.x + (lid.x - under.x) * high, y: under.y + (lid.y - under.y) * high };
          const reach = Math.sqrt(open) / (eyes[eye].open || 1);
          const keep = clamp(reach * 1.6, 0, 1);
          [px, py] = [inside.x + (px - inside.x) * keep * (high > 0 && high < 1 ? 1 : 0), inside.y];
          [out[at * 2], out[at * 2 + 1]] = [px, py];
          continue;
        }
        let [px, py] = [0, 0];
        for (let pull = at * PULLS; pull < (at + 1) * PULLS; pull++) {
          const weight = weights[pull];
          if (weight < 0.002) continue;
          const from = pulls[pull] * 2;
          px += (face[from] - (turn.a * still[from] + turn.b * still[from + 1] + turn.x)) * weight;
          py += (face[from + 1] - (turn.c * still[from] + turn.d * still[from + 1] + turn.y)) * weight;
        }
        own[at * 2] = px;
        own[at * 2 + 1] = py;
      }
      // Vizinhos na linha andam quase juntos: sem isto, de lado, ela faria degraus.
      for (let at = 0; at < count; at++) {
        if (pupils[at] >= 0) continue;
        const [x, y] = [line[at * 2], line[at * 2 + 1]];
        let [px, py, all] = [turn.a * x + turn.b * y + turn.x, turn.c * x + turn.d * y + turn.y, 0];
        let [dx, dy] = [0, 0];
        for (let near = Math.max(0, at - SOFT); near <= Math.min(count - 1, at + SOFT); near++) {
          if (pupils[near] >= 0) continue;
          const part = SOFT + 1 - Math.abs(near - at);
          [dx, dy, all] = [dx + own[near * 2] * part, dy + own[near * 2 + 1] * part, all + part];
        }
        [px, py] = [px + dx / all, py + dy / all];
        if (y < eyeTop && loose[at] > 0.3) px -= yaw * size * 0.34 * loose[at] * smooth((eyeTop - y) / size);
        const part = body[at];
        out[at * 2] = px + (x + drop.x * 0.42 - px) * part;
        out[at * 2 + 1] = py + (y + drop.y * 0.3 - py) * part;
      }
      return out;
    },
  };
}
export type Puppet = ReturnType<typeof createPuppet>;
