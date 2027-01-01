import type { Spot } from "./face.ts";
import { calm, frameOfHead, type Crown, type Head, type Lock, type Scene, type Traits } from "./traits.ts";
import { even, round } from "./thread.ts";

export const STYLES = ["least", "loose", "rich"] as const;
export type Style = (typeof STYLES)[number];
/** A linha e a força da mão em cada ponto dela. */
export type Drawn = { line: Float32Array; force: Float32Array };

/** Um gesto: poucos pontos por onde a curva passa, e a força. */
type Gesture = { spots: Spot[]; force: number };

/** Quanto a linha passa da folha, dos dois lados. */
export const REACH = 70;
const SOFT = 0.72;
const PLAIN = 1;
const FIRM = 1.42;

const between = (a: Spot, b: Spot, part: number): Spot => ({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part });
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** Uma curva que passa por todos os pontos sem exagerar entre eles. */
function bend(spots: readonly Spot[]): number[] {
  const clean = spots.filter((spot, at) => !at || far(spot, spots[at - 1]) > 0.3);
  if (clean.length < 2) return clean.flatMap(({ x, y }) => [x, y]);
  const out: number[] = [];
  for (let at = 0; at < clean.length - 1; at++) {
    const [b, c] = [clean[at], clean[at + 1]];
    const a = clean[at - 1] ?? { x: b.x * 2 - c.x, y: b.y * 2 - c.y };
    const d = clean[at + 2] ?? { x: c.x * 2 - b.x, y: c.y * 2 - b.y };
    const [ab, bc, cd] = [far(a, b), far(b, c), far(c, d)].map((long) => Math.sqrt(Math.max(long, 0.01)));
    const pull = (axis: "x" | "y") => {
      const first = ((b[axis] - a[axis]) / ab - (c[axis] - a[axis]) / (ab + bc) + (c[axis] - b[axis]) / bc) * bc;
      const last = ((c[axis] - b[axis]) / bc - (d[axis] - b[axis]) / (bc + cd) + (d[axis] - c[axis]) / cd) * bc;
      return [b[axis], first, last, c[axis]];
    };
    const [x, y] = [pull("x"), pull("y")];
    const steps = Math.max(2, Math.ceil(far(b, c) / 1.2));
    for (let step = at ? 1 : 0; step <= steps; step++) {
      const t = step / steps;
      const mix = ([from, start, end, to]: number[]) => from * (2 * t ** 3 - 3 * t * t + 1) + start * (t ** 3 - 2 * t * t + t) + to * (-2 * t ** 3 + 3 * t * t) + end * (t ** 3 - t * t);
      out.push(mix(x), mix(y));
    }
  }
  return out;
}

/** Costura os gestos: de um para o outro, a mão segue o embalo em que vinha. */
function sew(gestures: readonly Gesture[]): Drawn {
  const [path, force]: [number[], number[]] = [[], []];
  const push = (spots: readonly number[], how: number) => {
    for (let at = 0; at < spots.length; at += 2) {
      path.push(spots[at], spots[at + 1]);
      force.push(how);
    }
  };
  for (const { spots, force: how } of gestures) {
    const curve = bend(spots);
    if (curve.length < 4) continue;
    if (path.length > 3) {
      const [x, y] = path.slice(-2);
      const gap = Math.hypot(curve[0] - x, curve[1] - y);
      if (gap > 1.5) {
        const back = Math.min(path.length - 2, 8);
        const lead = (dx: number, dy: number) => {
          const long = Math.hypot(dx, dy) || 1;
          return [(dx / long) * gap * 0.42, (dy / long) * gap * 0.42];
        };
        const [outX, outY] = lead(x - path[path.length - 2 - back], y - path[path.length - 1 - back]);
        const ahead = Math.min(curve.length - 2, 8);
        const [inX, inY] = lead(curve[ahead] - curve[0], curve[ahead + 1] - curve[1]);
        const link: number[] = [];
        const steps = Math.ceil(gap / 1.2);
        for (let step = 1; step < steps; step++) {
          const [t, s] = [step / steps, 1 - step / steps];
          link.push(s ** 3 * x + 3 * s * s * t * (x + outX) + 3 * s * t * t * (curve[0] - inX) + t ** 3 * curve[0], s ** 3 * y + 3 * s * s * t * (y + outY) + 3 * s * t * t * (curve[1] - inY) + t ** 3 * curve[1]);
        }
        push(link, Math.min(SOFT, how));
      }
    }
    push(curve, how);
  }
  // Os passos ficam iguais, e a força acompanha.
  const line = round(even(path, 0.9), 1, 2);
  const pressed = new Float32Array(line.length / 2);
  let [from, run] = [0, 0];
  for (let at = 0; at < pressed.length; at++) {
    while (from < force.length - 2 && run + Math.hypot(path[from * 2 + 2] - path[from * 2], path[from * 2 + 3] - path[from * 2 + 1]) < at * 0.9) {
      run += Math.hypot(path[from * 2 + 2] - path[from * 2], path[from * 2 + 3] - path[from * 2 + 1]);
      from++;
    }
    pressed[at] = force[from];
  }
  return { line, force: Float32Array.from(calm([...pressed], 7)) };
}

const spiral = (center: Spot, size: number, turns: number, from: number, way: 1 | -1): Spot[] => {
  const count = Math.round(turns * 8);
  return Array.from({ length: count + 1 }, (_, at) => {
    const [angle, reach] = [from + way * (at / 8) * Math.PI * 2, size * (1 - (at / count) * 0.72)];
    return { x: center.x + Math.cos(angle) * reach, y: center.y + Math.sin(angle) * reach };
  });
};

const UPPER = [[33, 161, 159, 157, 133], [263, 388, 386, 384, 362]] as const;
const LOWER = [[33, 163, 145, 154, 133], [263, 390, 374, 381, 362]] as const;
const IRIS = [[468, 469, 471], [473, 474, 476]] as const;
const BROW = { top: [[70, 63, 105, 66, 107], [300, 293, 334, 296, 336]], low: [[46, 53, 52, 65, 55], [276, 283, 282, 295, 285]] } as const;

/** Uma curva de uma volta da cabeça, entre duas direções. `part` vai de dentro (0) para fora (1). */
function ridge(head: Head, crown: Crown, from: number, to: number, part: number | ((along: number) => number), spacing = 0.26): Spot[] {
  const { angles, inner, outer } = crown;
  const at = (angle: number, high: number) => {
    const place = Math.min(angles.length - 1, Math.max(0, ((angle - angles[0]) / (angles.at(-1)! - angles[0])) * (angles.length - 1)));
    const [low, rest] = [Math.floor(place), place % 1];
    const read = (list: number[]) => list[low] + ((list[low + 1] ?? list[low]) - list[low]) * rest;
    return head.at(angle, read(inner) + (read(outer) - read(inner)) * high);
  };
  const count = Math.max(2, Math.round(Math.abs(to - from) / spacing));
  return Array.from({ length: count + 1 }, (_, step) => at(from + ((to - from) * step) / count, typeof part === "number" ? part : part(step / count)));
}

/** Cachos ou ondas ao longo de um caminho. Com `open` perto de 1 a volta se fecha em laço; perto de 0, é só uma onda. */
function curls(path: readonly Spot[], size: number, lift: 1 | -1, open = 1, seed = 0): Spot[] {
  const line = even(path.flatMap(({ x, y }) => [x, y]), 1);
  const count = line.length / 2;
  const many = Math.max(3, Math.round(count / (size * (0.64 + (1 - open) * 0.7))));
  const out: Spot[] = [];
  const steps = many * 8;
  for (let step = 0; step <= steps; step++) {
    // Nenhuma mão repete o mesmo cacho: cada um tem um tamanho e um passo.
    const which = Math.floor(step / 8) + seed;
    const own = size * (0.56 + 0.16 * Math.sin(which * 2.4) + 0.1 * Math.sin(which * 5.1));
    const along = (step / steps + (0.3 / many) * Math.sin(which * 3.3) * Math.sin(((step % 8) / 8) * Math.PI)) * (count - 1);
    const at = Math.min(count - 2, Math.max(0, Math.floor(along)));
    const [back, ahead] = [Math.max(0, at - 4), Math.min(count - 1, at + 4)];
    const [dx, dy] = [line[ahead * 2] - line[back * 2], line[ahead * 2 + 1] - line[back * 2 + 1]];
    const long = Math.hypot(dx, dy) || 1;
    const turn = (step / 8) * Math.PI * 2;
    // De vez em quando o cacho não fecha.
    const loop = open * (which % 3 === 1 ? 0.45 : 1.1);
    const ends = Math.min(1, step / 5, (steps - step) / 5);
    const [forth, high] = [Math.sin(turn) * own * loop * ends, (1 - Math.cos(turn)) * own * 0.62 * lift * ends];
    out.push({ x: line[at * 2] + (dx / long) * forth + (dy / long) * high, y: line[at * 2 + 1] + (dy / long) * forth - (dx / long) * high });
  }
  return out;
}

/** Borda de plumas: gomos redondos, cada um de um tamanho, com a ponta virada para dentro. */
function tufts(path: readonly Spot[], size: number): Spot[] {
  const line = even(path.flatMap(({ x, y }) => [x, y]), 1);
  const count = line.length / 2;
  const many = Math.max(5, Math.round(count / (size * 0.27)));
  const out: Spot[] = [];
  for (let step = 0; step <= many * 7; step++) {
    const [which, part] = [Math.floor(step / 7), (step % 7) / 7];
    const own = size * (0.1 + 0.05 * Math.sin(which * 2.3 + 1));
    // O gomo avança, passa do fim e volta: é a pluma que se dobra sobre a vizinha.
    const along = Math.min(count - 2, Math.max(0, ((which + part + 0.34 * Math.sin(part * Math.PI)) / many) * (count - 1)));
    const at = Math.floor(along);
    const [back, ahead] = [Math.max(0, at - 6), Math.min(count - 1, at + 6)];
    const [dx, dy] = [line[ahead * 2] - line[back * 2], line[ahead * 2 + 1] - line[back * 2 + 1]];
    const long = Math.hypot(dx, dy) || 1;
    const high = Math.sin(Math.min(1, part * 1.15) * Math.PI) ** 0.7 * own - own * 0.3;
    out.push({ x: line[at * 2] - (dy / long) * high, y: line[at * 2 + 1] + (dx / long) * high });
  }
  return out;
}

/** Uma trança: a mão desce cruzando de um lado para o outro e volta pelo caminho contrário, e os nós aparecem nos cruzamentos. */
function plait({ path, wide }: Lock, size: number): Spot[] {
  const line = even(path.flatMap(({ x, y }) => [x, y]), 1);
  const count = line.length / 2;
  const reach = Math.min(size * 0.05, Math.max(size * 0.034, (wide * size) / 2));
  const knots = Math.max(4, Math.round(count / (reach * 2.9)));
  const side = (way: 1 | -1) =>
    Array.from({ length: knots * 6 + 1 }, (_, step) => {
      const part = step / (knots * 6);
      const at = Math.min(count - 1, Math.round(part * (count - 1)));
      const [back, ahead] = [Math.max(0, at - 5), Math.min(count - 1, at + 5)];
      const [dx, dy] = [line[ahead * 2] - line[back * 2], line[ahead * 2 + 1] - line[back * 2 + 1]];
      const long = Math.hypot(dx, dy) || 1;
      // Afina até a ponta, onde um nó a prende.
      const off = Math.sin(part * knots * Math.PI) * reach * (1 - part * 0.35) * way;
      return { x: line[at * 2] - (dy / long) * off, y: line[at * 2 + 1] + (dx / long) * off };
    });
  const end = { x: line[count * 2 - 2], y: line[count * 2 - 1] };
  return [...side(1), { x: end.x - reach * 0.7, y: end.y + reach * 1.6 }, { x: end.x + reach * 0.7, y: end.y + reach * 1.5 }, ...side(-1).toReversed()];
}

/** O retrato inteiro em uma linha só, na ordem em que uma mão o faria. Entra pelo ombro e termina na boca. */
export function sketchOf({ face, width }: Pick<Scene, "face" | "width">, traits: Traits, style: Style): Drawn {
  const head = frameOfHead(face);
  const { size, from, up } = head;
  const { glasses, beard, ears, neck, shoulders, locks } = traits;
  // A trança tem o próprio traço: o contorno do cabelo para na altura da orelha.
  const upTo = (one: Crown): Crown => {
    const keep = one.angles.map((angle) => !(angle < -1.7 && locks[0]?.plait) && !(angle > 1.7 && locks[1]?.plait));
    return { ...one, angles: one.angles.filter((_, at) => keep[at]), inner: one.inner.filter((_, at) => keep[at]), outer: one.outer.filter((_, at) => keep[at]) };
  };
  const crown = traits.crown.kind === "hair" ? upTo(traits.crown) : traits.crown;
  const go = (...ids: readonly number[]) => ids.map((at) => face[at]);
  const rich = style === "rich";
  const route: Gesture[] = [];
  const add = (spots: readonly Spot[], force = PLAIN) => void route.push({ spots: [...spots], force });
  /** O mesmo caminho de volta, um pouco ao lado: a mão reforça o traço. */
  const again = (spots: readonly Spot[], across: number, above = 0) => spots.toReversed().map((spot) => from(spot, across, above));

  const [first, last] = [crown.angles[0], crown.angles.at(-1)!];
  // Sombra embaixo do nariz engana o tom; a textura confirma que é pelo.
  const bearded = beard.rough > 2.3 && Math.max(beard.lip, beard.chin) > 0.35;
  const moustache = beard.lip > (bearded ? 0.3 : 0.65);
  const bare = crown.kind === "bare";
  const curly = crown.kind === "hair" && crown.curl > 0.57;

  // 1. Entra pela folha, faz o ombro, o pescoço e o queixo, e deixa o outro ombro pronto.
  const edge = (spots: readonly Spot[], base: Spot, x: number) => ({ x, y: (spots.at(-1)?.y ?? base.y + size * 0.3) + 6 });
  add([edge(shoulders.left, neck.left, -REACH), ...shoulders.left.toReversed(), from(neck.left, -0.05, -0.06), neck.left, between(neck.left, face[172], 0.6)]);
  if (bearded) {
    const grow = Math.min(0.5, Math.max(0.05, beard.long));
    const drop = (spot: Spot, part: number) => from(spot, 0, -grow * part);
    const shape = [face[172], drop(face[136], 0.45), drop(face[149], 0.85), drop(face[152], 1), drop(face[378], 0.85), drop(face[365], 0.45), face[397]];
    // Cada fio desce do rosto até a borda e volta pelo vizinho, todos puxando para o meio.
    const roots = [face[58], between(face[214], face[212], 0.5), face[18], between(face[434], face[432], 0.5), face[288]];
    const read = (curve: readonly Spot[], part: number) => curve[Math.round(Math.min(1, Math.max(0, part)) * (curve.length - 1))];
    const [tips, heads] = [bend2(shape), bend2(roots)];
    const many = style === "least" ? 0 : style === "loose" ? 9 : 15;
    if (many && grow < 0.1) {
      // Barba rente: o queixo e uma passada leve por dentro.
      add(shape, PLAIN + 0.1);
      const close = (deep: number) => bend2(shape.slice(1, -1).map((spot, at) => between(spot, roots[Math.min(4, at)], deep)));
      add(curls(close(0.14).toReversed(), size * 0.075, -1, 0.2, 3), SOFT);
      if (rich) add(curls(close(0.3), size * 0.07, 1, 0.2, 5), SOFT);
      else add(bend2(shape).filter((_, at) => at % 12 === 0).map((spot) => from(spot, 0, 0.008)), SOFT);
    } else if (many) {
      const comb: Spot[] = [face[172]];
      for (let lock = 0; lock < many; lock++) {
        const part = (lock + 0.5) / many;
        const lean = (part - 0.5) * 0.16;
        const deep = 0.34 + 0.42 * Math.abs(Math.sin(lock * 2.3 + 0.7)) * Math.sin(part * Math.PI);
        const [tip, heart] = [from(read(tips, part), -lean * 0.3, 0.014 * Math.sin(lock * 1.7)), (lock + 1) / many];
        comb.push(tip);
        if (lock === many - 1) break;
        // Sobe em arco, vira lá em cima e desce pelo outro lado do fio.
        const top = between(read(tips, heart), read(heads, heart), deep);
        comb.push(from(between(tip, top, 0.55), 0.02 + lean * 0.3, 0), top, from(between(top, read(tips, (lock + 1.5) / many), 0.45), 0.022 + lean * 0.3, 0));
      }
      add([...comb, face[397]], PLAIN);
    } else add(shape, PLAIN + 0.1);
  } else add(go(172, 136, 149, 148, 152, 377, 378, 365, 397), PLAIN + 0.1);
  const arm = [between(neck.right, face[397], 0.6), neck.right, from(neck.right, 0.05, -0.06), ...shoulders.right];
  add([...arm, edge(shoulders.right, neck.right, width + REACH)]);
  // Volta um pouco abaixo, como a gola da roupa, e sobe de novo pelo pescoço.
  const back = again(arm, -0.012, -0.03).map((spot, at, all) => from(spot, 0, -0.05 * (1 - at / all.length)));
  if (rich) {
    // A gola: a mão passa por baixo do pescoço e volta.
    const [l, r, low] = [from(neck.left, 0.02, -0.1), from(neck.right, -0.02, -0.1), from(between(neck.left, neck.right, 0.5), 0, -0.3)];
    add(back.slice(0, -2), SOFT);
    add([r, from(between(r, low, 0.55), 0.02, -0.05), low, from(between(l, low, 0.55), -0.02, -0.05), l, from(between(l, low, 0.5), 0, 0.01), from(low, 0, 0.075), from(between(r, low, 0.5), 0, 0.01), from(r, 0, 0.02)], SOFT + 0.14);
    add(back.slice(-2), SOFT);
  } else add(back, SOFT);
  const earAt = (which: 0 | 1) => {
    const sign = which ? 1 : -1;
    const [rim, lobe] = which ? [face[454], face[361]] : [face[234], face[132]];
    return [from(lobe, sign * 0.005, 0.02), from(lobe, sign * 0.055, 0.05), from(rim, sign * 0.095, 0.05), from(rim, sign * 0.075, 0.13), from(rim, sign * 0.012, 0.1)];
  };
  // Cabelo comprido faz ele mesmo a beirada do rosto.
  const fall = [first < -1.95, last > 1.95];
  if (!fall[1]) {
    add(go(397, 288, 361), PLAIN);
    add(ears[1] ? earAt(1) : go(323, 454));
  }

  /** O que desce solto de um lado, em uma ida e uma volta. Se o contorno do cabelo já vai até lá, não se repete. */
  const loose = (which: 0 | 1) => {
    const lock = locks[which];
    if (!lock) return;
    if (lock.plait) return add(plait(lock, size), PLAIN);
    if (crown.kind === "veil" || fall[which]) return;
    const sign = which ? 1 : -1;
    const half = Math.min(0.2, lock.wide / 2);
    const every = lock.path.filter((_, at) => at % 5 === 0 || at === lock.path.length - 1);
    const strand = (across: number) => every.map((spot, at) => from(spot, sign * (across + 0.018 * Math.sin(at * 1.9)) * (1 - 0.35 * (at / every.length)), 0));
    add(strand(half));
    add([...strand(-half).toReversed()]);
    if (style !== "least") add([...strand(half * 0.3), ...strand(rich ? -half * 0.3 : half * 0.3).toReversed()], SOFT);
  };
  loose(1);

  // 2. Por fora do cabelo, do chapéu, do véu ou da cabeça, até o outro lado.
  const outline = ridge(head, crown, last, first, 1, curly ? 0.16 : 0.3);
  const volume = (crown.outer[crown.outer.length >> 1] - crown.inner[crown.inner.length >> 1]) / size;
  if (crown.weave === "plumes") add(tufts(outline, size), PLAIN);
  else if (curly) add(curls(outline, size * Math.min(0.24, 0.1 + volume * 0.22), -1, 0.95), PLAIN);
  else add(outline, PLAIN + 0.1);
  loose(0);
  // A outra orelha e o lado do rosto, ida e volta.
  const cheek = go(234, 93, 132, 58, 172);
  if (!fall[0]) {
    add(ears[0] ? [...earAt(0).toReversed(), ...cheek.slice(2)] : cheek);
    add(again(cheek, 0.006), SOFT);
  }

  let home: 0 | 1 = bare ? 0 : 1;

  // 3. Por dentro: a raiz do cabelo, a aba ou a dobra, com mechas no caminho.
  const inner = (part: number | ((along: number) => number) = 0, a = first, b = last) => ridge(head, crown, a, b, part, 0.24);
  /** De um lugar do chapéu a outro, por cima do tecido. */
  const sweep = (a: number, low: number, b: number, high: number, sag = 0) => ridge(head, crown, a, b, (along) => low + (high - low) * along + sag * Math.sin(along * Math.PI), 0.24);
  // Uma faixa de altura igual em volta da cabeça, seja o chapéu alto ou rente.
  const fold = Math.min(0.42, (crown.weave === "ribs" ? 0.24 : 0.17) / Math.max(0.12, volume));
  if (crown.weave === "ribs") {
    add(inner());
    // A dobra, e os canelados que se juntam no alto.
    add(inner(fold, last * 0.97, first * 0.97), PLAIN);
    const many = style === "least" ? 0 : style === "loose" ? 7 : 11;
    const at = (part: number) => first * 0.92 + (last - first) * 0.94 * part;
    for (let rib = 0; rib < many; rib++) {
      const [here, next] = [at(rib / many), at((rib + 0.5) / many)];
      add([...sweep(here, fold + 0.03, here * 0.62, 0.9), ...sweep(next * 0.62, 0.86, next, fold + 0.03)], SOFT);
    }
    if (rich) {
      const short = Array.from({ length: 30 }, (_, step) => ridge(head, crown, last * 0.93 + ((first - last) * 0.93 * step) / 29, last, step % 2 ? 0.05 : fold * 0.85)[0]);
      add(short, SOFT - 0.1);
    }
    // Os olhos começam do lado em que a mão parou, para a linha não cruzar o rosto.
    home = style === "loose" ? 1 : 0;
  } else if (crown.weave === "folds") {
    add(inner());
    // Voltas de pano que se cruzam na frente, cada uma por cima da outra.
    const many = style === "least" ? 1 : style === "loose" ? 4 : 6;
    for (let turn = 0; turn < many; turn++) {
      const [low, high] = [fold * 0.6 + (turn / many) * 0.5, fold * 0.9 + 0.34 + (turn / many) * 0.34];
      const right = turn % 2 === 0;
      add(right ? sweep(last * 0.94, low, first * 0.94, high, 0.05) : sweep(first * 0.94, low, last * 0.94, high, 0.05), turn ? SOFT : PLAIN);
    }
    home = many % 2 ? 0 : 1;
  } else if (crown.weave === "plumes") {
    // A aba em duas linhas, e cada pluma com a haste e a barba de um lado.
    add(inner());
    add(inner(Math.min(0.2, fold * 0.7), last * 0.97, first * 0.97), PLAIN);
    const many = style === "least" ? 0 : style === "loose" ? 4 : 7;
    for (let plume = 0; plume < many; plume++) {
      // A mão sobe por um lado da pluma, dobra na ponta, desce pelo outro e deixa a haste no meio.
      const root = first * 0.72 + ((last - first) * 0.72 * (plume + 0.5)) / many;
      const lean = (root > 0 ? 1 : -1) * (0.1 + 0.08 * (plume % 2));
      const tall = 0.74 + 0.16 * Math.sin(plume * 2.1 + 1);
      const at = (part: number, across: number) => from(ridge(head, crown, root + lean * part * part, last, 0.2 + (tall - 0.2) * part)[0], across, 0);
      const wide = Math.min(0.085, 0.42 / many);
      const edge = (way: 1 | -1) => [0, 0.25, 0.5, 0.75, 0.94].map((part) => at(part, way * wide * Math.sin(Math.PI * part ** 0.85)));
      add([...edge(-1), at(1, 0), ...edge(1).toReversed()], SOFT + 0.1);
      if (rich) add([at(0.08, 0), at(0.45, 0), at(0.8, 0), at(0.45, 0.012), at(0.04, 0.008)], SOFT - 0.1);
    }
    home = many ? 1 : 0;
  } else if (crown.kind === "hat" || crown.kind === "veil") {
    add(inner());
    if (style !== "least") {
      const [a, b] = [Math.max(first, -1.3), Math.min(last, 1.3)];
      if (crown.kind === "hat") add([...inner(0.26, b, a), ...inner(0.06, a, b)], SOFT);
      else add([...inner(0.5, last * 0.92, -0.2), ...inner(0.66, 0, last * 0.97)], SOFT);
    }
  } else if (curly) {
    if (rich && volume > 0.2) {
      add(curls(inner(0.5, first * 0.9, last * 0.9), size * 0.2, 1, 0.9, 5), SOFT);
      add(ridge(head, crown, last * 0.9, first * 0.9, 0.2, 0.5), SOFT - 0.1);
    }
    add(curls(inner(0.03), size * 0.085, 1, 0.35, 2), PLAIN - 0.1);
  } else if (!bare) {
    // O penteado nasce na risca e cai para os lados: a linha sobe por uma mecha e desce pela vizinha.
    const part = sweepOf(crown) * -0.42;
    const [a, b] = [Math.max(first, -1.9), Math.min(last, 1.9)];
    const many = style === "least" ? 0 : style === "loose" ? 2 : 4;
    add(inner(0.02), PLAIN);
    const side = (start: number, end: number, out: boolean) => {
      // `out` vai da ponta do lado até a risca; sem ele, da risca para o lado.
      const tips = Array.from({ length: many + 1 }, (_, at) => start + ((end - start) * at) / many);
      for (let at = 0; at < many; at++) {
        const [here, next] = [tips[at], tips[at + 1]];
        const place = (at + 1) / (many + 1);
        const root = part + Math.sign(out ? start - part : end - part) * 0.07 * (out ? many - at : at + 1);
        const tall = 0.9 - 0.5 * (out ? place : 1 - place) * 0.5;
        const reach = (angle: number, high: number) => ridge(head, crown, angle, angle, high)[0];
        const way = (tip: number, more: number) => [reach(tip, 0.03), reach(tip + (root - tip) * 0.22, 0.34 * tall + more), reach(tip + (root - tip) * 0.58, 0.72 * tall + more)];
        add([...way(here, 0.05), reach(root, tall), ...way(next, -0.06).toReversed()], SOFT + 0.12);
      }
    };
    if (many) {
      if (last > b) add([...inner((along) => 0.1 + 0.6 * Math.sqrt(1 - along), last * 0.98, b)], SOFT);
      side(b, part, true);
      side(part, a, false);
      if (first < a) add([...inner((along) => 0.05 + 0.65 * Math.sqrt(along), a, first * 0.97), ...inner((along) => 0.05 + 0.4 * Math.sqrt(1 - along), first * 0.95, a)], SOFT);
      home = 0;
    }
  }
  if (traits.under && style !== "least") add(ridge(head, traits.under, traits.under.angles.at(-1)! * 0.8, traits.under.angles.at(-1)! * 0.98, 0.5), SOFT);

  // 4. Sobrancelha e olho de um lado, a raiz do nariz, e o outro lado.
  const brow = (which: 0 | 1, _: "in", home: boolean) => {
    const [top, low] = [go(...BROW.top[which]), go(...BROW.low[which])];
    const thin = top.map((spot, at) => between(spot, low[at], 0.28));
    const fat = top.map((spot, at) => between(spot, low[at], at === 0 ? 0.4 : 0.74));
    // Uma ida e uma volta: a sobrancelha tem corpo. Na segunda, a mão termina perto do nariz.
    add(thin, FIRM);
    add(fat.toReversed().slice(0, home ? 5 : 3), FIRM);
    if (!home) add(fat.slice(3), FIRM);
  };
  const eye = (which: 0 | 1, way: "in" | "out") => {
    const [lid, under] = [go(...UPPER[which]), go(...LOWER[which])];
    const [middle, ...rim] = IRIS[which].map((at) => face[at] ?? between(face[UPPER[which][2]], face[LOWER[which][2]], 0.5));
    const wide = far(lid[0], lid[4]);
    const open = far(lid[2], under[2]);
    const shut = open < wide * 0.13;
    const sign = which ? 1 : -1;
    const wing = from(lid[0], sign * 0.022, -0.004);
    const pupil = Math.max(wide * 0.12, Math.min(open * 0.62, far(middle, rim[0]) * 0.95));
    const center = { x: middle.x - up.x * open * 0.02, y: middle.y - up.y * open * 0.02 };
    // A pálpebra é o traço mais forte do olho; a íris pende dela.
    const hang = between(lid[2], center, 0.06);
    const start = Math.atan2(hang.y - center.y, hang.x - center.x);
    const arc = way === "in" ? [wing, ...lid] : [...lid.toReversed(), wing];
    if (shut) return add(arc, FIRM + 0.1);
    // A de baixo só é sugerida, do lado de fora.
    const hint = style === "least" ? [] : [0.3, 0.7].map((part) => from(between(under[0], under[1], part), 0, -0.008)).concat(from(between(under[1], under[2], 0.35), 0, -0.01));
    if (hint.length && way === "in") add([wing, ...hint, ...hint.slice(0, -1).toReversed()], SOFT - 0.1);
    const split = 1;
    add([...arc.slice(0, split + 2), hang], FIRM + 0.1);
    add(spiral(center, pupil, style === "least" ? 1.6 : 2.3, start, way === "in" ? 1 : -1), FIRM);
    add([hang, ...arc.slice(split + 2)], FIRM + 0.1);
    if (hint.length && way === "out") add([...hint, ...hint.slice(0, -1).toReversed()], SOFT - 0.1);
  };
  const ring = (which: 0 | 1, start: number, way: 1 | -1, long: number) => Array.from({ length: long }, (_, at) => glasses![which][(((start + way * at * 2) % 24) + 24) % 24]);
  let side: 0 | 1 = home;
  if (glasses) {
    // A haste, a lente, a ponte, a outra lente e a outra haste: uma mão faz os óculos de uma vez.
    const arm = (which: 0 | 1) => from(face[which ? 454 : 234], which ? 0.01 : -0.01, 0.1);
    const other = side ? 0 : 1;
    add([arm(side), ...ring(side, side ? 0 : 12, side ? 1 : -1, 19)], PLAIN + 0.12);
    add([...ring(other, side ? 0 : 12, side ? -1 : 1, 19), arm(other)], PLAIN + 0.12);
    side = other;
  }
  const pair = side ? 0 : 1;
  brow(side, "in", true);
  eye(side, "in");
  add([from(face[168], 0, -0.01)], SOFT - 0.12);
  eye(pair, "out");
  brow(pair, "in", false);

  // 5. O nariz é um gesto: a mão desce da sobrancelha e vira embaixo da ponta.
  const turned = (far(face[4], face[454]) - far(face[4], face[234])) / size;
  const near = turned > 0 ? 1 : 0;
  const wing = near ? [face[278], face[294]] : [face[48], face[64]];
  const other = near ? [face[64], face[98]] : [face[294], face[327]];
  const base = face[2];
  // A ponte sai da última sobrancelha.
  const [root, slope, tip] = side ? [face[193], face[196], face[3]] : [face[417], face[419], face[248]];
  add([between(face[side ? 107 : 336], root, 0.62), between(root, face[168], 0.15)], SOFT);
  if (rich || Math.abs(turned) > 0.12) add([between(slope, face[197], 0.3), between(tip, face[5], 0.4)], SOFT - 0.08);
  if (near) add([from(wing[0], 0, 0.02), between(wing[0], wing[1], 0.7), between(face[327], base, 0.5), from(base, 0, -0.004), between(face[98], base, 0.35)]);
  else add([from(other[0], -0.004, 0.01), between(face[327], base, 0.4), from(base, 0, -0.004), between(face[98], base, 0.45), between(wing[0], wing[1], 0.7), from(wing[0], 0, 0.02)].slice(0, 5));

  // 6. A boca: o arco de cima, a linha do meio, que é a que sorri, e a sombra do lábio de baixo.
  const gape = far(face[13], face[14]) / size;
  if (moustache) {
    const [l, r, c] = [between(face[61], face[64], 0.18), between(face[291], face[294], 0.18), between(face[2], face[0], 0.5)];
    const wave = (a: Spot, b: Spot, lift: number) => [a, from(between(a, b, 0.35), 0, lift), from(between(a, b, 0.7), 0, lift * 0.4), b];
    add([...wave(c, l, 0.035), ...wave(l, between(face[0], c, 0.25), 0.012), ...wave(between(face[0], c, 0.4), r, 0.03), ...wave(r, c, 0.006)], PLAIN + 0.1);
    if (style !== "least") add([from(c, -0.05, -0.01), between(l, face[39], 0.5), from(c, 0.02, -0.02), between(r, face[269], 0.5), face[0]], SOFT + 0.1);
  } else add([between(base, face[0], 0.5)], SOFT - 0.1);
  const bow = { left: go(0, 37, 40, 61), right: go(0, 267, 270, 291) };
  const line = gape > 0.035 ? null : [face[61], between(face[81], face[178], 0.5), between(face[13], face[14], 0.5), between(face[311], face[402], 0.5), face[291]];
  add(bow.left, style === "least" ? SOFT : PLAIN);
  if (line) add([from(face[61], -0.008, 0.004), ...line.slice(1, -1), from(face[291], 0.008, 0.004)], FIRM);
  // Boca aberta: as duas bordas, e o branco entre elas.
  else add([face[61], ...go(81, 13, 311), face[291], ...go(402, 14, 178), face[61], ...go(181, 17, 405), face[291]], PLAIN + 0.1);
  if (style !== "least" || gape > 0.035) add([...bow.right.toReversed(), ...bow.left.slice(1, 2)], PLAIN);
  const low = gape > 0.035 ? null : [between(face[405], face[321], 0.3), from(face[17], 0, -0.004), between(face[181], face[91], 0.2)];
  if (low) add(low, PLAIN);

  return sew(route);
}

const bend2 = (spots: readonly Spot[]): Spot[] => {
  const line = bend(spots);
  return Array.from({ length: line.length / 2 }, (_, at) => ({ x: line[at * 2], y: line[at * 2 + 1] }));
};

/** Para que lado o penteado cai: o cabelo é mais alto do lado de onde ele sai. */
function sweepOf({ angles, inner, outer }: Crown) {
  let [left, right] = [0, 0];
  angles.forEach((angle, at) => {
    if (Math.abs(angle) > 1) return;
    if (angle < 0) left += outer[at] - inner[at];
    else right += outer[at] - inner[at];
  });
  return left > right ? 1 : -1;
}
