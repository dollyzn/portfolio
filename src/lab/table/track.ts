import { cutOut, tonesOf, type Picture, type Shape, type Tones } from "./cutout.ts";

/**
 * Cada objeto apresentado vira umas duzentas amostras de cor, na posição em que estavam. Achar o objeto
 * de novo é encaixar essas amostras na imagem: funciona com a mão tapando um pedaço, com ele girado e
 * com a luz mudando, e dá para dizer com sinceridade quando ele não está mais ali.
 */
export type State = /** Na mesa, à vista. */ "here" | /** A mão está na frente. Continua valendo. */ "covered" | /** Saiu da mesa. */ "gone";
export type Thing = {
  id: number;
  state: State;
  /** Em pontos da imagem lida. O ângulo, em radianos, a partir de como ele foi apresentado. */
  x: number;
  y: number;
  angle: number;
  scale: number;
  /** O raio de um disco com a mesma área. */
  radius: number;
  /** Os contornos, em volta do centro, para a tela desenhar. */
  outline: [x: number, y: number][];
  /** Redondo de todo lado: girar não muda nada que se veja. */
  round: boolean;
  /** De 0 a 1: o quanto ele se destaca da mesa. */
  clear: number;
  /** A cor dele, para a luz na tela. */
  color: [number, number, number];
  sure: number;
};
type Kept = Thing & { inner: Float32Array; rim: Float32Array; rimBase: number; self: number; need: number; since: number; speed: [number, number]; seen: number; /** Quantas buscas na mesa inteira ainda faltam, mesmo onde nada mudou. */ wait: number; /** Há quanto tempo encaixa mal, em segundos. */ doubt: number };
export type Sight = { things: Thing[]; /** Coisas paradas na mesa que ninguém apresentou. */ strangers: { x: number; y: number; radius: number }[]; arm: boolean; bumped: boolean; /** A mesa em quadradinhos: 1 mudou, 2 é braço. Para o raio X. */ cells: { wide: number; tall: number; seen: Uint8Array } };

const CELL = 6;
const INSIDE = 240;
const RIM = 80;
const WIDE = 5;
const TAU = Math.PI * 2;

function soften(from: Float32Array, w: number, h: number) {
  const to = new Float32Array(from.length);
  for (let y = 0; y < h; y++) {
    const [up, down] = [y ? -w : 0, y < h - 1 ? w : 0];
    for (let x = 0, at = y * w; x < w; x++, at++) {
      const [l, r] = [x ? -1 : 0, x < w - 1 ? 1 : 0];
      to[at] = from[at] * 0.36 + (from[at + up] + from[at + down] + from[at + l] + from[at + r]) * 0.16;
    }
  }
  return to;
}

export function createTable() {
  const things: Kept[] = [];
  let now: Tones | null = null;
  let picture: Picture | null = null;
  let base: Tones | null = null;
  let grid = { w: 0, h: 0 };
  let busy = new Uint8Array(0);
  let arm = new Uint8Array(0);
  let quiet = new Float32Array(0);
  let last = 0;
  let clock = 0;
  let ids = 0;
  let turn = 0;
  let upset = 0;
  let rest = 0;

  const bins = new Uint16Array(24);
  /** De 0 a 1: o quanto as amostras dele encaixam aqui. Conta só a melhor parte delas: o resto pode estar debaixo da mão. */
  function fit(thing: Kept, x: number, y: number, angle: number, scale: number, step = 1, keep = 0.72) {
    const { light, warm, green, width, height } = now!;
    const [c, s] = [Math.cos(angle) * scale, Math.sin(angle) * scale];
    const { inner, rim } = thing;
    let [shift, met, count] = [0, 0, 0];
    for (let at = 0; at < inner.length; at += WIDE * step) {
      const [px, py] = [(x + inner[at] * c - inner[at + 1] * s + 0.5) | 0, (y + inner[at] * s + inner[at + 1] * c + 0.5) | 0];
      count++;
      if (px < 0 || py < 0 || px >= width || py >= height) continue;
      const from = py * width + px;
      if (Math.abs(warm[from] - inner[at + 3]) + Math.abs(green[from] - inner[at + 4]) > 24) continue;
      const gap = light[from] - inner[at + 2];
      if (gap > 46 || gap < -46) continue;
      shift += gap;
      met++;
    }
    if (met < count * 0.3) return 0;
    // A luz da sala muda: o objeto inteiro pode ficar um pouco mais claro ou mais escuro.
    shift = Math.max(-26, Math.min(26, (shift / met) * 0.9));
    bins.fill(0);
    for (let at = 0; at < inner.length; at += WIDE * step) {
      const [px, py] = [(x + inner[at] * c - inner[at + 1] * s + 0.5) | 0, (y + inner[at] * s + inner[at + 1] * c + 0.5) | 0];
      if (px < 0 || py < 0 || px >= width || py >= height) {
        bins[23]++;
        continue;
      }
      const from = py * width + px;
      const off = Math.abs(light[from] - inner[at + 2] - shift) * 0.55 + Math.abs(warm[from] - inner[at + 3]) + Math.abs(green[from] - inner[at + 4]) * 1.3;
      bins[Math.min(23, off / 2.2) | 0]++;
    }
    let left = count * keep;
    let sum = 0;
    for (let at = 0; at < 24 && left > 0; at++) {
      const took = Math.min(left, bins[at]);
      sum += took * Math.max(0, 1 - at / 20);
      left -= took;
    }
    const inside = sum / (count * keep);
    // Do lado de fora da borda tem de haver outra coisa: sem isto, um objeto liso caberia em qualquer lugar dele mesmo.
    let out = 0;
    let tried = 0;
    for (let at = 0; at < rim.length; at += WIDE * step) {
      const [px, py] = [(x + rim[at] * c - rim[at + 1] * s + 0.5) | 0, (y + rim[at] * s + rim[at + 1] * c + 0.5) | 0];
      tried++;
      if (px < 0 || py < 0 || px >= width || py >= height) continue;
      const from = py * width + px;
      out += Math.min(44, Math.abs(light[from] - rim[at + 2] - shift) * 0.55 + Math.abs(warm[from] - rim[at + 3]) + Math.abs(green[from] - rim[at + 4]) * 1.3);
    }
    return inside * 0.76 + Math.min(1, out / tried / thing.rimBase) * 0.24;
  }

  type Pose = { x: number; y: number; angle: number; scale: number; score: number };
  const at = (thing: Kept, pose: Omit<Pose, "score">, step = 1): Pose => ({ ...pose, score: fit(thing, pose.x, pose.y, pose.angle, pose.scale, step) });
  /** Desce até o encaixe exato, com passos cada vez menores. */
  function refine(thing: Kept, from: Pose, reach = 2, rounds = 4) {
    let best = at(thing, from);
    const spin = Math.min(0.2, 3 / thing.radius);
    for (let round = 0; round < rounds; round++) {
      const k = 1 / 2 ** round;
      for (let again = 0; again < 3; again++) {
        const start = best;
        for (const [dx, dy, da, ds] of [[1, 0, 0, 0], [-1, 0, 0, 0], [0, 1, 0, 0], [0, -1, 0, 0], [0, 0, 1, 0], [0, 0, -1, 0], [0, 0, 0, 1], [0, 0, 0, -1]]) {
          if (thing.round && da) continue;
          const scale = Math.max(0.62, Math.min(1.6, best.scale * (1 + ds * 0.05 * k)));
          const next = at(thing, { x: best.x + dx * reach * k, y: best.y + dy * reach * k, angle: best.angle + da * spin * k * 2, scale });
          if (next.score > best.score + 0.0008) best = next;
        }
        if (best === start) break;
      }
    }
    return best;
  }
  /** Perto de onde estava: a mão arrasta depressa, mas não teleporta. */
  function near(thing: Kept, seconds: number) {
    const [gx, gy] = [thing.x + thing.speed[0] * seconds, thing.y + thing.speed[1] * seconds];
    let best: Pose = at(thing, { x: thing.x, y: thing.y, angle: thing.angle, scale: thing.scale });
    const reach = Math.min(54, 14 + Math.hypot(...thing.speed) * seconds * 1.5 + seconds * 120);
    const hop = Math.max(2, Math.min(6, thing.radius * 0.28));
    const turns = thing.round ? [0] : [0, -0.22, 0.22, -0.5, 0.5];
    const found: Pose[] = [best];
    for (let dy = -reach; dy <= reach; dy += hop)
      for (let dx = -reach; dx <= reach; dx += hop) {
        if (dx * dx + dy * dy > reach * reach) continue;
        for (const da of turns) {
          const pose = at(thing, { x: gx + dx, y: gy + dy, angle: thing.angle + da, scale: thing.scale }, 4);
          if (pose.score > 0.45) found.push(pose);
        }
      }
    for (const pose of found.sort((a, b) => b.score - a.score).slice(0, 4)) {
      const fine = refine(thing, pose, hop * 0.6);
      if (fine.score > best.score) best = fine;
    }
    return best;
  }
  /** Na mesa inteira, em qualquer ângulo: só onde algo mudou e não há braço. */
  function everywhere(thing: Kept, open: (cell: number) => boolean) {
    const { width, height } = now!;
    const hop = Math.max(3, Math.min(8, thing.radius * 0.32));
    const turns = thing.round ? 1 : 18;
    const found: Pose[] = [];
    for (let y = hop; y < height; y += hop)
      for (let x = hop; x < width; x += hop) {
        if (!open(((y / CELL) | 0) * grid.w + ((x / CELL) | 0))) continue;
        for (let turn = 0; turn < turns; turn++) {
          const pose = at(thing, { x, y, angle: thing.angle + (turn / turns) * TAU, scale: 1 }, 6);
          if (pose.score > 0.4) found.push(pose);
        }
      }
    let best: Pose | null = null;
    const tried: Pose[] = [];
    for (const pose of found.sort((a, b) => b.score - a.score)) {
      if (tried.length >= 9) break;
      if (tried.some((one) => Math.hypot(one.x - pose.x, one.y - pose.y) < hop * 1.5 && Math.abs(Math.sin((one.angle - pose.angle) / 2)) < 0.25)) continue;
      tried.push(pose);
      const fine = refine(thing, pose, hop * 0.6, 4);
      if (!best || fine.score > best.score) best = fine;
    }
    return best;
  }

  function copyBase(cell: number, k: number) {
    const { light, warm, green, width, height } = now!;
    const [cx, cy] = [(cell % grid.w) * CELL, ((cell / grid.w) | 0) * CELL];
    for (let y = cy; y < Math.min(height, cy + CELL); y++)
      for (let x = cx; x < Math.min(width, cx + CELL); x++) {
        const at = y * width + x;
        base!.light[at] += (light[at] - base!.light[at]) * k;
        base!.warm[at] += (warm[at] - base!.warm[at]) * k;
        base!.green[at] += (green[at] - base!.green[at]) * k;
      }
  }
  /** O que não é mais a mesa vazia. Um pedaço grande que entra pela borda é um braço. */
  function changes(seconds: number) {
    const { light, warm, green, width } = now!;
    const count = grid.w * grid.h;
    const [dl, off] = [new Float32Array(count), new Float32Array(count)];
    for (let cell = 0; cell < count; cell++) {
      const [cx, cy] = [(cell % grid.w) * CELL, ((cell / grid.w) | 0) * CELL];
      let [l, c] = [0, 0];
      for (const [x, y] of [[1, 1], [4, 1], [1, 4], [4, 4], [2, 3]]) {
        const at = (cy + y) * width + cx + x;
        l += light[at] - base!.light[at];
        c += Math.abs(warm[at] - base!.warm[at]) + Math.abs(green[at] - base!.green[at]) * 1.3;
      }
      [dl[cell], off[cell]] = [l / 5, c / 5];
    }
    const shift = [...dl].sort((a, b) => a - b)[count >> 1];
    let many = 0;
    for (let cell = 0; cell < count; cell++) {
      const gap = dl[cell] - shift;
      // A sombra escurece sem mudar a cor: precisa de muito mais para contar.
      const moved = off[cell] * 1.1 + (gap > 0 ? gap * 0.8 : Math.max(0, -gap - 12) * 0.7);
      busy[cell] = moved > (busy[cell] ? 10 : 14) ? 1 : 0;
      many += busy[cell];
      quiet[cell] = busy[cell] ? quiet[cell] + seconds : 0;
    }
    const mine = new Uint8Array(count);
    for (const thing of things) {
      if (thing.state === "gone") continue;
      const reach = thing.radius * thing.scale * 1.5 + CELL;
      for (let y = -reach; y <= reach; y += CELL) for (let x = -reach; x <= reach; x += CELL) {
        const cell = cellAt(thing.x + x, thing.y + y);
        if (cell >= 0 && x * x + y * y < reach * reach) mine[cell] = 1;
      }
    }
    arm.fill(0);
    const seen = new Uint8Array(count);
    const strangers: Sight["strangers"] = [];
    for (let start = 0; start < count; start++) {
      if (!busy[start] || seen[start]) continue;
      const line = [start];
      seen[start] = 1;
      let [edge, mx, my, still, own] = [0, 0, 0, 1e9, 0];
      for (let i = 0; i < line.length; i++) {
        const cell = line[i];
        const [x, y] = [cell % grid.w, (cell / grid.w) | 0];
        if (!x || !y || x === grid.w - 1 || y === grid.h - 1) edge++;
        mx += x;
        my += y;
        own += mine[cell];
        still = Math.min(still, quiet[cell]);
        for (const to of [x ? cell - 1 : -1, x < grid.w - 1 ? cell + 1 : -1, cell - grid.w, cell + grid.w])
          if (to >= 0 && to < count && busy[to] && !seen[to]) {
            seen[to] = 1;
            line.push(to);
          }
      }
      if (edge >= 2 && line.length > count * 0.012) for (const cell of line) arm[cell] = 1;
      else if (line.length >= 2 && own < line.length * 0.5 && still > 0.7) strangers.push({ x: (mx / line.length + 0.5) * CELL, y: (my / line.length + 0.5) * CELL, radius: Math.sqrt(line.length / Math.PI) * CELL });
    }
    for (let cell = 0; cell < count; cell++) if (!busy[cell] && !mine[cell]) copyBase(cell, Math.min(1, seconds * 0.6));
    return { strangers, full: many / count };
  }
  const cellAt = (x: number, y: number) => (x < 0 || y < 0 || x >= now!.width || y >= now!.height ? -1 : Math.min(grid.h - 1, (y / CELL) | 0) * grid.w + Math.min(grid.w - 1, (x / CELL) | 0));
  const covered = (thing: Kept) => {
    let [hits, all] = [0, 0];
    const reach = thing.radius * thing.scale * 1.15 + CELL;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
      const cell = cellAt(thing.x + (x / 2) * reach, thing.y + (y / 2) * reach);
      if (cell < 0) continue;
      all++;
      hits += arm[cell];
    }
    return hits / Math.max(1, all);
  };

  function look(next: Picture, at_: number): Sight {
    const seconds = last ? Math.min(0.5, (at_ - last) / 1000) : 0;
    last = at_;
    clock += seconds;
    const raw = tonesOf(next);
    picture = next;
    now = { ...raw, light: soften(raw.light, raw.width, raw.height), warm: soften(raw.warm, raw.width, raw.height), green: soften(raw.green, raw.width, raw.height) };
    if (!base || base.width !== now.width || base.height !== now.height) {
      grid = { w: (now.width / CELL) | 0, h: (now.height / CELL) | 0 };
      [busy, arm, quiet] = [new Uint8Array(grid.w * grid.h), new Uint8Array(grid.w * grid.h), new Float32Array(grid.w * grid.h)];
      rebase();
    }
    const { strangers, full } = changes(seconds);
    let lost = 0;
    for (const thing of things) {
      if (thing.state === "gone") continue;
      const same = at(thing, thing);
      let best = same;
      if (same.score < thing.seen - 0.025 || Math.hypot(...thing.speed) > 6) best = near(thing, seconds);
      // Parado, e de repente longe com um braço por cima: é a cor da pele enganando, a não ser que encaixe muito bem.
      const fooled = Math.hypot(best.x - thing.x, best.y - thing.y) > 3 && Math.hypot(...thing.speed) < 12 && arm[cellAt(best.x, best.y)] && covered(thing) > 0.1 && best.score < thing.self * 0.86;
      if (best.score >= thing.need && !fooled) {
        const k = Math.min(1, seconds * 14);
        if (seconds) thing.speed = [thing.speed[0] * (1 - k) + ((best.x - thing.x) / seconds) * k, thing.speed[1] * (1 - k) + ((best.y - thing.y) / seconds) * k];
        Object.assign(thing, { x: best.x, y: best.y, angle: best.angle, scale: best.scale, sure: best.score, state: "here", since: clock });
        thing.seen = Math.max(best.score, thing.seen - seconds * 0.05);
        thing.doubt = best.score < thing.self * 0.88 && !arm.includes(1) ? thing.doubt + seconds : 0;
        continue;
      }
      thing.speed = [0, 0];
      thing.sure = best.score;
      if (covered(thing) > 0.06) {
        thing.state = "covered";
        thing.since = clock;
      } else {
        lost++;
        if (clock - thing.since > 0.45) leave(thing);
      }
    }
    // Dois não cabem no mesmo lugar: fica quem encaixa melhor.
    for (const one of things)
      for (const two of things)
        if (one !== two && one.state === "here" && two.state === "here" && Math.hypot(one.x - two.x, one.y - two.y) < Math.min(one.radius, two.radius) * 0.7) leave(one.sure / one.self < two.sure / two.self ? one : two);
    // Esbarraram no celular: tudo saiu do lugar junto. Aprende a mesa de novo e procura todos nela inteira.
    upset = full > 0.45 || (lost > 1 && lost > things.length * 0.6 && full > 0.25) ? upset + seconds : 0;
    const bumped = upset > 0.5;
    if (bumped) {
      rebase();
      for (const thing of things) if (thing.state !== "here") Object.assign(thing, { state: "gone", wait: 6 });
      upset = 0;
    }
    // Encaixa mal há um tempo, sem mão nenhuma na frente: talvez nem seja ele. Procura de novo, e só muda por coisa melhor.
    for (const thing of things) {
      if (thing.state !== "here" || thing.doubt < 1) continue;
      thing.doubt = -2;
      const better = everywhere(thing, (cell) => !things.some((other) => other !== thing && other.state === "here" && Math.hypot(((cell % grid.w) + 0.5) * CELL - other.x, (((cell / grid.w) | 0) + 0.5) * CELL - other.y) < (other.radius + thing.radius) * 0.6));
      if (better && better.score > thing.sure + 0.05) Object.assign(thing, better, { sure: better.score, seen: better.score, speed: [0, 0] });
      break;
    }
    // De tempos em tempos, quem sumiu é procurado na mesa inteira, não só onde algo mudou.
    rest += seconds;
    if (rest > 2.5) {
      rest = 0;
      for (const thing of things) if (thing.state === "gone") thing.wait = Math.max(1, thing.wait);
    }
    const missing = things.filter(({ state }) => state === "gone" || state === "covered");
    if (missing.length) {
      const taken = (cell: number) => {
        const [x, y] = [((cell % grid.w) + 0.5) * CELL, (((cell / grid.w) | 0) + 0.5) * CELL];
        return things.some((thing) => thing.state === "here" && Math.hypot(thing.x - x, thing.y - y) < thing.radius * 0.6 + room);
      };
      const thing = missing[turn++ % missing.length];
      const room = thing.radius * 0.6;
      const all = thing.wait > 0 && !arm.includes(1);
      const found = everywhere(thing, (cell) => (all || (busy[cell] === 1 && quiet[cell] > 0.12)) && !arm[cell] && !taken(cell));
      if (!arm.includes(1)) thing.wait = Math.max(0, thing.wait - 1);
      if (found && found.score >= Math.max(thing.need + 0.03, thing.self * 0.8)) {
        // Alguém que também sumiu encaixa melhor ali? Então não é este.
        const rival = missing.find((other) => {
          if (other === thing) return false;
          const theirs = everywhere(other, (cell) => Math.hypot(((cell % grid.w) + 0.5) * CELL - found.x, (((cell / grid.w) | 0) + 0.5) * CELL - found.y) < thing.radius * 0.8 + CELL);
          if (!theirs) return false;
          const gap = theirs.score / other.self - found.score / thing.self;
          return gap > 0.02 || (gap > -0.02 && Math.hypot(other.x - found.x, other.y - found.y) < Math.hypot(thing.x - found.x, thing.y - found.y));
        });
        if (!rival) Object.assign(thing, found, { sure: found.score, seen: found.score, state: "here", since: clock, speed: [0, 0], wait: 0 });
      }
    }
    return { things: things.map(tell), strangers: strangers.filter(({ x, y }) => !things.some((thing) => thing.state === "here" && Math.hypot(thing.x - x, thing.y - y) < thing.radius * 1.6)), arm: arm.includes(1), bumped, cells: { wide: grid.w, tall: grid.h, seen: busy.map((one, cell) => one + arm[cell]) } };
  }
  /** Foi embora: o lugar dele já é mesa, do jeito que estiver. */
  function leave(thing: Kept) {
    thing.state = "gone";
    thing.speed = [0, 0];
    thing.wait = 4;
    const reach = thing.radius * thing.scale * 1.9 + CELL;
    for (let y = -reach; y <= reach; y += CELL) for (let x = -reach; x <= reach; x += CELL) {
      const cell = cellAt(thing.x + x, thing.y + y);
      if (cell < 0 || arm[cell] || x * x + y * y > reach * reach) continue;
      if (things.some((other) => other !== thing && other.state !== "gone" && Math.hypot(other.x - thing.x - x, other.y - thing.y - y) < other.radius * 1.3)) continue;
      copyBase(cell, 1);
      busy[cell] = 0;
      quiet[cell] = 0;
    }
  }
  function rebase() {
    base = { width: now!.width, height: now!.height, light: now!.light.slice(), warm: now!.warm.slice(), green: now!.green.slice() };
    busy.fill(0);
    quiet.fill(0);
    for (const thing of things) if (thing.state === "here") erase(thing);
  }
  /** A mesa debaixo dele é um palpite: a cor da volta. */
  function erase(thing: Kept) {
    const { width, height } = now!;
    const reach = Math.ceil(thing.radius * thing.scale * 1.7 + 3);
    const around = [0, 1, 2, 3, 4, 5, 6, 7].map((turn) => {
      const [x, y] = [Math.max(0, Math.min(width - 1, Math.round(thing.x + Math.cos((turn / 8) * TAU) * reach))), Math.max(0, Math.min(height - 1, Math.round(thing.y + Math.sin((turn / 8) * TAU) * reach)))];
      return y * width + x;
    });
    for (const band of ["light", "warm", "green"] as const) {
      const mid = around.map((at) => base![band][at]).sort((a, b) => a - b)[4];
      for (let y = -reach; y < reach; y++) for (let x = -reach; x < reach; x++) {
        const [px, py] = [Math.round(thing.x + x), Math.round(thing.y + y)];
        if (px >= 0 && py >= 0 && px < width && py < height && x * x + y * y < (reach - 2) ** 2) base![band][py * width + px] = mid;
      }
    }
  }

  function keep(shape: Shape): Kept | null {
    const tones = now!;
    const { width: w, height: h, mask, left, top } = shape;
    const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
    const radius = Math.sqrt(shape.area / Math.PI);
    const points: [number, number][] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x, y) && inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1)) points.push([x, y]);
    if (points.length < 10) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x, y)) points.push([x, y]);
    // Espalhadas, e em ordem embaralhada: usar uma em cada seis ainda cobre o objeto inteiro.
    const order = points.map((point, at) => ({ point, key: ((at * 0.618034) % 1) })).sort((a, b) => a.key - b.key).slice(0, INSIDE);
    const inner = new Float32Array(order.length * WIDE);
    const sample = (to: Float32Array, at: number, x: number, y: number, fx: number, fy: number) => {
      const from = Math.max(0, Math.min(tones.height - 1, fy + top)) * tones.width + Math.max(0, Math.min(tones.width - 1, fx + left));
      to.set([x + left - shape.x, y + top - shape.y, tones.light[from], tones.warm[from], tones.green[from]], at * WIDE);
    };
    order.forEach(({ point: [x, y] }, at) => sample(inner, at, x, y, x, y));
    const edge: [number, number, number, number][] = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!inside(x, y)) continue;
        const [nx, ny] = [+!inside(x + 1, y) - +!inside(x - 1, y), +!inside(x, y + 1) - +!inside(x, y - 1)];
        if (!nx && !ny) continue;
        const long = Math.hypot(nx, ny);
        edge.push([x, y, nx / long, ny / long]);
      }
    const picked = edge.map((one, at) => ({ one, key: (at * 0.618034) % 1 })).sort((a, b) => a.key - b.key).slice(0, RIM);
    const rim = new Float32Array(picked.length * WIDE);
    picked.forEach(({ one: [x, y, nx, ny] }, at) => {
      const [ix, iy] = [Math.round(x - nx * 1.6), Math.round(y - ny * 1.6)];
      sample(rim, at, x + nx * 3, y + ny * 3, inside(ix, iy) ? ix : x, inside(ix, iy) ? iy : y);
    });
    // O contorno, para a tela: a borda mais distante em cada direção.
    const outline = Array.from({ length: 40 }, (_, turn): [number, number] => {
      const [c, s] = [Math.cos((turn / 40) * TAU), Math.sin((turn / 40) * TAU)];
      let far = 1;
      for (let r = 1; r < Math.hypot(w, h); r++) if (inside(Math.round(shape.x - left + c * r), Math.round(shape.y - top + s * r))) far = r;
      return [c * (far + 1), s * (far + 1)];
    });
    const color: [number, number, number] = [0, 0, 0];
    let heavy = 0;
    for (const [x, y] of points) {
      const from = ((y + top) * tones.width + x + left) * 4;
      const rgb = [picture!.data[from], picture!.data[from + 1], picture!.data[from + 2]];
      const weight = 0.15 + (Math.max(...rgb) - Math.min(...rgb)) / 255;
      rgb.forEach((value, band) => (color[band] += value * weight));
      heavy += weight;
    }
    const thing: Kept = { id: 0, state: "here", x: shape.x, y: shape.y, angle: 0, scale: 1, radius, outline, round: false, clear: 0, color: color.map((value) => Math.round(value / heavy)) as [number, number, number], sure: 1, inner, rim, rimBase: 1, self: 1, need: 0.6, since: clock, speed: [0, 0], seen: 1, wait: 0, doubt: 0 };
    let out = 0;
    for (let at = 0; at < rim.length; at += WIDE) {
      const [px, py] = [Math.round(shape.x + rim[at]), Math.round(shape.y + rim[at + 1])];
      if (px < 0 || py < 0 || px >= tones.width || py >= tones.height) continue;
      const from = py * tones.width + px;
      out += Math.min(44, Math.abs(tones.light[from] - rim[at + 2]) * 0.55 + Math.abs(tones.warm[from] - rim[at + 3]) + Math.abs(tones.green[from] - rim[at + 4]) * 1.3);
    }
    thing.rimBase = Math.max(5, (out / picked.length) * 0.8);
    thing.self = fit(thing, shape.x, shape.y, 0, 1);
    // Girado no próprio lugar e continua encaixando: é redondo.
    const turned = [0.5, 1.2, 2, 2.9, 3.9, 4.8, 5.6].map((angle) => fit(thing, shape.x, shape.y, angle, 1, 1, 0.9));
    thing.round = Math.min(...turned) > fit(thing, shape.x, shape.y, 0, 1, 1, 0.9) - 0.13;
    // O pior engano possível: o lugar da mesa, longe dele, onde ele mais parece estar.
    let fake = 0;
    const hop = Math.max(6, radius * 0.6);
    for (let y = hop; y < tones.height - hop; y += hop)
      for (let x = hop; x < tones.width - hop; x += hop) {
        if (Math.hypot(x - shape.x, y - shape.y) < radius * 2.4) continue;
        if (things.some((other) => other.state !== "gone" && Math.hypot(other.x - x, other.y - y) < other.radius + radius)) continue;
        for (const angle of thing.round ? [0] : [0, 0.8, 1.57, 2.4]) fake = Math.max(fake, fit(thing, x, y, angle, 1, 3));
      }
    thing.need = Math.max(0.52, fake + (thing.self - fake) * 0.35);
    thing.clear = Math.max(0, Math.min(1, (thing.self - fake) * 2.2));
    thing.seen = thing.self;
    return thing;
  }
  const tell = ({ id, state, x, y, angle, scale, radius, outline, round, clear, color, sure }: Kept): Thing => ({ id, state, x, y, angle, scale, radius, outline, round, clear, color, sure });

  return {
    look,
    /** Apresenta o que está neste ponto. Sem contorno claro, devolve nada. */
    add(x: number, y: number): Thing | null {
      if (!now) return null;
      const shape = cutOut(now, x, y);
      const thing = shape && shape.sure > 0.12 && shape.area < now.light.length * 0.2 ? keep(shape) : null;
      // Encaixa em qualquer canto da mesa: é a própria mesa.
      if (!thing || thing.clear < 0.1) return null;
      thing.id = ++ids;
      things.push(thing);
      erase(thing);
      return tell(thing);
    },
    drop(id: number) {
      const at = things.findIndex((thing) => thing.id === id);
      if (at >= 0) things.splice(at, 1);
    },
    get things() {
      return things.map(tell);
    },
  };
}
export type Table = ReturnType<typeof createTable>;
