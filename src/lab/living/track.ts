/**
 * Segue um pedaço da imagem da câmera, sem modelo nenhum: pontos firmes do objeto andam de um
 * quadro para o outro, a maioria deles diz como ele se moveu, e um retrato do começo corrige o
 * erro que se acumula. Perdido, procura o retrato na imagem inteira.
 */
export type Plane = { data: Float32Array; w: number; h: number };
/** O mesmo quadro em três tamanhos, do maior para o menor. */
export type Frame = readonly Plane[];
/** Onde o objeto está: centro, tamanho e giro, em pontos do quadro. `r` é o raio do que se olha. */
export type Pose = { x: number; y: number; r: number; a: number };
type Point = [x: number, y: number];
type Shift = { x: number; y: number; k: number; a: number };

const LEVELS = 3;
/** Meia janela que se compara em volta de cada ponto. */
const HALF = 3;
const WINDOW = (HALF * 2 + 1) ** 2;
/** Reaproveitado a cada ponto: são centenas por quadro, e criar listas novas engasgaria o celular. */
const patch = new Float32Array(WINDOW * 3);
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** Cinza de 0 a 1 a partir dos pontos coloridos. */
export function frameOf(rgba: ArrayLike<number>, w: number, h: number): Frame {
  const data = new Float32Array(w * h);
  for (let at = 0, from = 0; at < data.length; at++, from += 4) data[at] = (rgba[from] * 0.3 + rgba[from + 1] * 0.59 + rgba[from + 2] * 0.11) / 255;
  return pyramidOf({ data, w, h });
}

export function pyramidOf(base: Plane): Frame {
  const all = [base];
  while (all.length < LEVELS) {
    const { data, w, h } = all.at(-1)!;
    const [wide, high] = [w >> 1, h >> 1];
    const half = new Float32Array(wide * high);
    for (let y = 0; y < high; y++)
      for (let x = 0; x < wide; x++) {
        const at = y * 2 * w + x * 2;
        half[y * wide + x] = (data[at] + data[at + 1] + data[at + w] + data[at + w + 1]) / 4;
      }
    all.push({ data: half, w: wide, h: high });
  }
  return all;
}

function look({ data, w, h }: Plane, x: number, y: number) {
  const cx = x < 0 ? 0 : x > w - 1.001 ? w - 1.001 : x;
  const cy = y < 0 ? 0 : y > h - 1.001 ? h - 1.001 : y;
  const left = cx | 0;
  const top = cy | 0;
  const fx = cx - left;
  const fy = cy - top;
  const at = top * w + left;
  return (data[at] * (1 - fx) + data[at + 1] * fx) * (1 - fy) + (data[at + w] * (1 - fx) + data[at + w + 1] * fx) * fy;
}

/** Os cantos mais firmes dentro de um círculo: onde a imagem muda nas duas direções. */
export function corners({ data, w, h }: Plane, { x: cx, y: cy, r }: Pick<Pose, "x" | "y" | "r">, most: number, apart = 5): Point[] {
  const found: [score: number, x: number, y: number][] = [];
  const edge = HALF + 2;
  for (let y = Math.max(edge, Math.ceil(cy - r)); y <= Math.min(h - edge - 1, cy + r); y += 2)
    for (let x = Math.max(edge, Math.ceil(cx - r)); x <= Math.min(w - edge - 1, cx + r); x += 2) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      let [xx, yy, xy] = [0, 0, 0];
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const at = (y + dy) * w + x + dx;
          const [gx, gy] = [data[at + 1] - data[at - 1], data[at + w] - data[at - w]];
          xx += gx * gx;
          yy += gy * gy;
          xy += gx * gy;
        }
      const score = (xx + yy - Math.sqrt((xx - yy) ** 2 + 4 * xy * xy)) / 2;
      if (score > 0.004) found.push([score, x, y]);
    }
  found.sort((one, two) => two[0] - one[0]);
  const kept: Point[] = [];
  for (const [, x, y] of found) {
    if (kept.length >= most) break;
    if (kept.every(([kx, ky]) => (kx - x) ** 2 + (ky - y) ** 2 >= apart * apart)) kept.push([x, y]);
  }
  return kept;
}

/** Para onde um ponto foi, do tamanho menor para o maior (Lucas e Kanade). Vazio, ele se perdeu. */
function chase(from: Frame, to: Frame, [px, py]: Point): Point | null {
  let [dx, dy] = [0, 0];
  for (let level = from.length - 1; level >= 0; level--) {
    const [was, now, size] = [from[level], to[level], 2 ** level];
    const [x, y] = [(px + 0.5) / size - 0.5, (py + 0.5) / size - 0.5];
    if (level < from.length - 1) [dx, dy] = [dx * 2, dy * 2];
    let [xx, yy, xy] = [0, 0, 0];
    let at = 0;
    for (let v = -HALF; v <= HALF; v++)
      for (let u = -HALF; u <= HALF; u++) {
        const gx = (look(was, x + u + 1, y + v) - look(was, x + u - 1, y + v)) / 2;
        const gy = (look(was, x + u, y + v + 1) - look(was, x + u, y + v - 1)) / 2;
        patch[at++] = look(was, x + u, y + v);
        patch[at++] = gx;
        patch[at++] = gy;
        xx += gx * gx;
        yy += gy * gy;
        xy += gx * gy;
      }
    const det = xx * yy - xy * xy;
    if (det < 1e-7) {
      if (!level) return null;
      continue;
    }
    for (let round = 0; round < 8; round++) {
      let [bx, by] = [0, 0];
      at = 0;
      for (let v = -HALF; v <= HALF; v++)
        for (let u = -HALF; u <= HALF; u++) {
          const gap = patch[at] - look(now, x + u + dx, y + v + dy);
          bx += gap * patch[at + 1];
          by += gap * patch[at + 2];
          at += 3;
        }
      const [mx, my] = [(yy * bx - xy * by) / det, (xx * by - xy * bx) / det];
      dx += mx;
      dy += my;
      if (mx * mx + my * my < 4e-4) break;
    }
  }
  const [x, y] = [px + dx, py + dy];
  const { w, h } = to[0];
  return Number.isFinite(x + y) && x > 1 && y > 1 && x < w - 2 && y < h - 2 ? [x, y] : null;
}

/** Vai e volta: quem não volta para o mesmo lugar não serve. */
export function flow(from: Frame, to: Frame, points: readonly Point[]) {
  const pairs: [Point, Point][] = [];
  for (const point of points) {
    const there = chase(from, to, point);
    const back = there && chase(to, from, there);
    if (back && (back[0] - point[0]) ** 2 + (back[1] - point[1]) ** 2 < 0.8) pairs.push([point, there]);
  }
  return pairs;
}

const carry = ([x, y]: Point, { x: tx, y: ty, k, a }: Shift): Point => [k * (Math.cos(a) * x - Math.sin(a) * y) + tx, k * (Math.sin(a) * x + Math.cos(a) * y) + ty];

/** O andar, o giro e o tamanho que melhor levam um lado dos pares ao outro. */
function fit(pairs: readonly [Point, Point][]): Shift | null {
  const size = pairs.length;
  let [ax, ay, bx, by] = [0, 0, 0, 0];
  for (const [[x, y], [u, v]] of pairs) [ax, ay, bx, by] = [ax + x / size, ay + y / size, bx + u / size, by + v / size];
  let [dot, cross, spread] = [0, 0, 0];
  for (const [[x, y], [u, v]] of pairs) {
    const [px, py, qx, qy] = [x - ax, y - ay, u - bx, v - by];
    dot += px * qx + py * qy;
    cross += px * qy - py * qx;
    spread += px * px + py * py;
  }
  if (spread < 1e-6) return null;
  const [k, a] = [Math.hypot(dot, cross) / spread, Math.atan2(cross, dot)];
  const [x, y] = carry([ax, ay], { x: 0, y: 0, k, a });
  return { x: bx - x, y: by - y, k, a };
}

/** A maioria decide: uma mão que passa na frente não leva o objeto junto. */
export function agree(pairs: readonly [Point, Point][], near = 1.4) {
  let best: [Point, Point][] = [];
  const inside = (shift: Shift) =>
    pairs.filter(([from, to]) => {
      const [x, y] = carry(from, shift);
      return (x - to[0]) ** 2 + (y - to[1]) ** 2 < near * near;
    });
  const size = pairs.length;
  for (let round = 0; round < 40 && size >= 3; round++) {
    const one = (round * 7) % size;
    const two = (one + 1 + ((round * 5 + Math.floor(round / 3)) % (size - 1))) % size;
    const shift = fit([pairs[one], pairs[two]]);
    if (!shift || shift.k < 0.7 || shift.k > 1.4) continue;
    const kept = inside(shift);
    if (kept.length > best.length) best = kept;
    if (best.length > size * 0.9) break;
  }
  const shift = best.length >= 3 ? fit(best) : null;
  return shift && { shift, kept: best, share: best.length / size };
}

/** O lado do retrato, em pontos. */
const SIDE = 16;
/** Tira o retrato do que está em uma pose, sem contar com a claridade do dia. */
function snap(frame: Frame, { x, y, r, a }: Pose) {
  const level = clamp(Math.round(Math.log2((r * 2) / SIDE)), 0, frame.length - 1);
  const [plane, size] = [frame[level], 2 ** level];
  const [cos, sin] = [Math.cos(a) * r, Math.sin(a) * r];
  const face = new Float32Array(SIDE * SIDE);
  let mean = 0;
  for (let v = 0, at = 0; v < SIDE; v++)
    for (let u = 0; u < SIDE; u++, at++) {
      const gx = (u + 0.5) / (SIDE / 2) - 1;
      const gy = (v + 0.5) / (SIDE / 2) - 1;
      face[at] = look(plane, (x + gx * cos - gy * sin + 0.5) / size - 0.5, (y + gx * sin + gy * cos + 0.5) / size - 0.5);
      mean += face[at] / face.length;
    }
  let power = 0;
  for (let at = 0; at < face.length; at++) {
    face[at] -= mean;
    power += face[at] ** 2;
  }
  const scale = 1 / Math.max(0.12, Math.sqrt(power));
  for (let at = 0; at < face.length; at++) face[at] *= scale;
  return face;
}
/** O quanto dois retratos se parecem: 1 é igual. */
function alike(one: Float32Array, two: Float32Array) {
  let sum = 0;
  for (let at = 0; at < one.length; at++) sum += one[at] * two[at];
  return sum;
}

/** Ajusta a pose até o que está nela ficar mais parecido com o retrato. */
function settle(frame: Frame, face: Float32Array, pose: Pose, rounds = 5) {
  let best = pose;
  let score = alike(face, snap(frame, pose));
  let [far, turn] = [Math.max(0.8, pose.r * 0.05), 0.05];
  for (let round = 0; round < rounds; round++) {
    const here = snap(frame, best);
    const moves: ((by: number) => Partial<Pose>)[] = [(by) => ({ x: best.x + by * far }), (by) => ({ y: best.y + by * far }), (by) => ({ r: best.r * (1 + by * turn) }), (by) => ({ a: best.a + by * turn })];
    // Quatro direções de uma vez, por mínimos quadrados.
    const slopes = moves.map((move) => {
      const [more, less] = [snap(frame, { ...best, ...move(1) }), snap(frame, { ...best, ...move(-1) })];
      return more.map((value, at) => (value - less[at]) / 2);
    });
    const gap = face.map((value, at) => value - here[at]);
    const grid = slopes.map((row, at) => [...slopes.map((other) => alike(row, other)), alike(row, gap)].map((value, to) => (to === at ? value * 1.02 + 1e-6 : value)));
    const by = solve(grid)?.map((value) => clamp(value, -2.5, 2.5));
    if (!by) break;
    const next: Pose = { x: best.x + by[0] * far, y: best.y + by[1] * far, r: best.r * (1 + by[2] * turn), a: best.a + by[3] * turn };
    const reached = alike(face, snap(frame, next));
    if (reached <= score + 1e-4) {
      [far, turn] = [far / 2, turn / 2];
      if (far < 0.15) break;
      continue;
    }
    [best, score] = [next, reached];
  }
  return { pose: best, score };
}

function solve(grid: number[][]) {
  const size = grid.length;
  for (let at = 0; at < size; at++) {
    const top = grid.slice(at).reduce((most, row, by) => (Math.abs(row[at]) > Math.abs(grid[most][at]) ? at + by : most), at);
    [grid[at], grid[top]] = [grid[top], grid[at]];
    if (Math.abs(grid[at][at]) < 1e-12) return null;
    for (let row = 0; row < size; row++) {
      if (row === at) continue;
      const by = grid[row][at] / grid[at][at];
      for (let to = at; to <= size; to++) grid[row][to] -= by * grid[at][to];
    }
  }
  return grid.map((row, at) => row[size] / row[at]);
}

const MOST = 20;
/** Abaixo disto, o que está ali já não parece o objeto. */
const KNOWN = 0.62;
/** Para dizer que o achou de novo, precisa ser mais parecido do que isso. */
const SURE = 0.78;
/** Quadros sem reconhecer até assumir que se perdeu. */
const PATIENCE = 5;
const SIZES = [1, 0.8, 1.25, 0.65, 1.5];

export type Track = ReturnType<typeof createTrack>;
/** Segue um objeto a partir de onde a pessoa tocou. `same` confere a cor: em coisa lisa, o desenho sozinho engana. */
export function createTrack(frame: Frame, start: Pose, same: (pose: Pose) => boolean = () => true) {
  let pose = { ...start };
  const first = snap(frame, start);
  const face = first.slice();
  /** Sem desenho nenhum, como uma parede: o retrato não ajuda, e ele anda com a cena. */
  const plain = alike(first, first) < 0.9;
  const gather = (now: Frame) => {
    const own = corners(now[0], pose, MOST);
    // Objeto liso: vale o que estiver em volta dele, que anda junto.
    return own.length < 8 ? corners(now[0], { ...pose, r: pose.r * 2.2 }, MOST) : own;
  };
  let points = gather(frame);
  let doubt = 0;
  let round = 0;
  /** Saiu da vista: vai junto com a cena, de olhos fechados, até voltar. */
  let away = false;
  /** Há quantos quadros a cena não diz para onde andou: aí ele pode estar em qualquer lugar. */
  let adrift = 0;
  /** O quanto dele cabe no quadro: 0 é na borda. */
  const room = () => Math.min(pose.x, pose.y, frame[0].w - pose.x, frame[0].h - pose.y) / pose.r;
  /** Procura em um tamanho por quadro, para nenhum quadro ficar caro. */
  const seek = (now: Frame) => {
    const { w, h } = now[0];
    const r = start.r * SIZES[round++ % SIZES.length];
    const gap = Math.max(5, r * 0.3);
    const far = adrift ? Infinity : w * 0.3;
    let best: { at: Pose; score: number } | null = null;
    for (let y = r * 0.5; y < h - r * 0.5; y += gap)
      for (let x = r * 0.5; x < w - r * 0.5; x += gap) {
        if (Math.hypot(x - pose.x, y - pose.y) > far) continue;
        const at = { x, y, r, a: 0 };
        const score = alike(first, snap(now, at));
        if (score > (best?.score ?? 0.35) && same(at)) best = { at, score };
      }
    return best && settle(now, first, best.at, 8);
  };
  const found = (now: Frame, at: Pose) => {
    pose = at;
    [doubt, adrift, away] = [0, 0, false];
    points = gather(now);
  };
  return {
    get pose(): Pose {
      return pose;
    },
    /** Os pontos firmes de agora, para o raio X. */
    get points(): readonly Point[] {
      return points;
    },
    /** Falso quando o objeto sumiu da vista e está sendo procurado. */
    get seen() {
      return doubt < PATIENCE && (!away || room() > 0);
    },
    /** `world` é como a cena inteira andou: quem está fora da vista anda com ela. */
    step(was: Frame, now: Frame, world: Shift | null) {
      const lost = doubt >= PATIENCE;
      const told = lost || away ? null : agree(flow(was, now, points));
      // Poucos pontos erram o tamanho. A cena inteira tem mais deles, e quase sempre é a câmera que anda.
      const firm = told && told.share > 0.4 && (told.kept.length >= 7 || !world) && !(plain && world);
      const shift = firm ? told.shift : world;
      if (shift) {
        const [x, y] = carry([pose.x, pose.y], shift);
        pose = { x, y, r: clamp(pose.r * shift.k, start.r * 0.3, start.r * 3.5), a: pose.a + shift.a };
      } else if (lost || away) adrift++;
      if (lost) {
        const seen = seek(now);
        if (seen && seen.score > SURE && same(seen.pose)) {
          face.set(first);
          found(now, seen.pose);
        }
        return;
      }
      if (room() < 0.95) {
        // Cortado pela borda, o retrato mente: melhor confiar na cena.
        [away, points] = [true, []];
        return;
      }
      if (plain) {
        if (away || points.length < 8) found(now, pose);
        else points = told?.kept.map(([, to]) => to) ?? [];
        return;
      }
      if (away) {
        const near = settle(now, face, pose, 8);
        if (near.score > KNOWN + 0.08 && Math.hypot(near.pose.x - pose.x, near.pose.y - pose.y) < pose.r && Math.abs(near.pose.r / pose.r - 1) < 0.25) found(now, near.pose);
        else if (++doubt >= PATIENCE) away = false;
        return;
      }
      points = told?.kept.map(([, to]) => to) ?? [];
      const held = settle(now, face, pose, 3);
      // O retrato só corrige de perto: longe, é engano.
      if (held.score > KNOWN && Math.hypot(held.pose.x - pose.x, held.pose.y - pose.y) < pose.r * 0.4) {
        const pull = 0.5;
        pose = { x: pose.x + (held.pose.x - pose.x) * pull, y: pose.y + (held.pose.y - pose.y) * pull, r: pose.r + (held.pose.r - pose.r) * pull, a: pose.a + (held.pose.a - pose.a) * pull };
        doubt = 0;
        // Quem anda em volta do objeto muda o que se vê dele: o retrato acompanha, sem pressa.
        if (held.score > 0.8) {
          const fresh = snap(now, pose);
          for (let at = 0; at < face.length; at++) face[at] += (fresh[at] - face[at]) * 0.03;
        }
        if (points.length < MOST * 0.6) {
          const more = gather(now).filter(([x, y]) => points.every(([px, py]) => (px - x) ** 2 + (py - y) ** 2 > 20));
          points = [...points, ...more].slice(0, MOST);
        }
      } else doubt++;
    },
  };
}

/** Como a cena inteira andou de um quadro para o outro. */
export function createWorld() {
  let points: Point[] = [];
  return (was: Frame, now: Frame): Shift | null => {
    const { w, h } = was[0];
    if (points.length < 12) points = corners(was[0], { x: w / 2, y: h / 2, r: Math.hypot(w, h) / 2 }, 20, 18);
    const told = agree(flow(was, now, points), 2);
    points = told?.kept.map(([, to]) => to) ?? [];
    return told && told.share > 0.35 ? told.shift : null;
  };
}

/** Onde termina o objeto tocado: a mancha de cor parecida em volta do dedo. Vazio quando ela se espalha pelo fundo. */
export function extentOf(rgba: ArrayLike<number>, w: number, h: number, x: number, y: number) {
  const [sx, sy] = [clamp(Math.round(x), 1, w - 2), clamp(Math.round(y), 1, h - 2)];
  const tint = [0, 0, 0];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (let part = 0; part < 3; part++) tint[part] += rgba[((sy + dy) * w + sx + dx) * 4 + part] / 9;
  const seen = new Uint8Array(w * h);
  const queue = [sy * w + sx];
  seen[queue[0]] = 1;
  let [left, right, top, low, size] = [sx, sx, sy, sy, 0];
  while (queue.length) {
    const at = queue.pop()!;
    const [px, py] = [at % w, Math.floor(at / w)];
    size++;
    [left, right, top, low] = [Math.min(left, px), Math.max(right, px), Math.min(top, py), Math.max(low, py)];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [nx, ny] = [px + dx, py + dy];
      const to = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[to]) continue;
      // A cor pode clarear e escurecer aos poucos, como em uma caneca redonda, mas não pular.
      let [whole, step] = [0, 0];
      for (let part = 0; part < 3; part++) {
        whole += (rgba[to * 4 + part] - tint[part]) ** 2;
        step += (rgba[to * 4 + part] - rgba[at * 4 + part]) ** 2;
      }
      if (whole > 62 ** 2 || step > 22 ** 2) continue;
      seen[to] = 1;
      queue.push(to);
    }
  }
  const [wide, high] = [right - left + 1, low - top + 1];
  if (size > w * h * 0.4 || wide > w * 0.85 || size < 40 || size < wide * high * 0.3) return null;
  return { x: (left + right) / 2, y: (top + low) / 2, w: wide, h: high };
}
