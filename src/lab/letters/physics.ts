const { sin, cos, hypot, min, max, abs, ceil } = Math;

/** Uma letra é uma caixa que cai, bate, escorrega e gira. As medidas são em pixels. */
export type Box = {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  spin: number;
  /** Metade da largura e da altura. */
  hw: number;
  hh: number;
  /** Peso em relação às outras: só importa quando duas se batem. */
  heft: number;
  /** De 0, gelo, a 1, lixa. */
  grip: number;
  /** De 0, massa de pão, a 1, bola de borracha. */
  bounce: number;
  /** Presa no lugar: empurra, mas não é empurrada. */
  fixed: boolean;
  /** Atravessa tudo. */
  ghost: boolean;
  /** Puxão extra, em pixels por segundo ao quadrado, refeito a cada quadro. */
  ax: number;
  ay: number;
};
export type Room = { left: number; right: number; floor: number; /** Sem teto quando vazio. */ ceiling?: number };
type Contact = { a: Box; b: Box | null; x: number; y: number; nx: number; ny: number; deep: number; push: number; rub: number; back: number };

export const boxOf = (x: number, y: number, hw: number, hh: number): Box => ({ x, y, angle: 0, vx: 0, vy: 0, spin: 0, hw, hh, heft: 1, grip: 0.6, bounce: 0.2, fixed: false, ghost: false, ax: 0, ay: 0 });

/** Os quatro cantos, no sentido do relógio na tela. */
export function cornersOf({ x, y, angle, hw, hh }: Box) {
  const [s, c] = [sin(angle), cos(angle)];
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([px, py]) => [x + px * c - py * s, y + px * s + py * c] as const);
}
const NORMALS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const normalOf = ({ angle }: Box, side: number) => {
  const [s, c] = [sin(angle), cos(angle)];
  const [nx, ny] = NORMALS[side];
  return [nx * c - ny * s, nx * s + ny * c] as const;
};

/** O lado de `a` que mais separa as duas caixas, e por quanto. */
function apartBy(a: Box, b: Box) {
  const [mine, others] = [cornersOf(a), cornersOf(b)];
  let [side, gap] = [0, -Infinity];
  for (let at = 0; at < 4; at++) {
    const [nx, ny] = normalOf(a, at);
    const near = min(...others.map(([x, y]) => (x - mine[at][0]) * nx + (y - mine[at][1]) * ny));
    if (near > gap) [side, gap] = [at, near];
  }
  return { side, gap };
}

/** Onde duas caixas se tocam: no máximo dois pontos. */
export function touch(a: Box, b: Box): Pick<Contact, "x" | "y" | "nx" | "ny" | "deep">[] {
  if (hypot(a.x - b.x, a.y - b.y) > hypot(a.hw, a.hh) + hypot(b.hw, b.hh)) return [];
  const [fromA, fromB] = [apartBy(a, b), apartBy(b, a)];
  if (fromA.gap > 0 || fromB.gap > 0) return [];
  const flip = fromB.gap > fromA.gap + 0.5;
  const [base, other, { side }] = flip ? [b, a, fromB] : [a, b, fromA];
  const [nx, ny] = normalOf(base, side);
  const corners = cornersOf(base);
  const [start, end] = [corners[side], corners[(side + 1) % 4]];
  // O lado da outra caixa que está de frente para este.
  let [facing, least] = [0, Infinity];
  for (let at = 0; at < 4; at++) {
    const normal = normalOf(other, at);
    const along = normal[0] * nx + normal[1] * ny;
    if (along < least) [facing, least] = [at, along];
  }
  const theirs = cornersOf(other);
  let line = [theirs[facing], theirs[(facing + 1) % 4]] as (readonly [number, number])[];
  const long = hypot(end[0] - start[0], end[1] - start[1]);
  const [tx, ty] = [(end[0] - start[0]) / long, (end[1] - start[1]) / long];
  for (const [ox, oy, dx, dy] of [[start[0], start[1], tx, ty], [end[0], end[1], -tx, -ty]]) {
    const [p, q] = line;
    const [dp, dq] = [(p[0] - ox) * dx + (p[1] - oy) * dy, (q[0] - ox) * dx + (q[1] - oy) * dy];
    if (dp < 0 && dq < 0) return [];
    const cut = [p[0] + ((q[0] - p[0]) * dp) / (dp - dq), p[1] + ((q[1] - p[1]) * dp) / (dp - dq)] as const;
    line = [dp < 0 ? cut : p, dq < 0 ? cut : q];
  }
  return line.flatMap(([x, y]) => {
    const deep = -((x - start[0]) * nx + (y - start[1]) * ny);
    return deep < 0 ? [] : [{ x, y, nx: flip ? -nx : nx, ny: flip ? -ny : ny, deep }];
  });
}

const weightOf = (box: Box | null) => (!box || box.fixed ? 0 : 1 / (box.heft * box.hw * box.hh * 4));
const turnOf = (box: Box | null) => (!box || box.fixed ? 0 : weightOf(box) / (((box.hw * 2) ** 2 + (box.hh * 2) ** 2) / 12));

/** Um passo do mundo. Avisa cada batida, com a velocidade dela. */
export function advance(boxes: readonly Box[], room: Room, gravity: number, seconds: number, onHit?: (box: Box, speed: number, x: number, y: number, other: Box | null) => void) {
  const rounds = max(1, ceil(seconds * 120));
  const step = seconds / rounds;
  for (let round = 0; round < rounds; round++) {
    const contacts: Contact[] = [];
    const add = (a: Box, b: Box | null, x: number, y: number, nx: number, ny: number, deep: number) => {
      const speed = speedAt(a, b, x, y);
      const into = speed[0] * nx + speed[1] * ny;
      const hit = into < 0 ? -into : 0;
      if (hit > 90 && onHit) onHit(a, hit, x, y, b);
      const bounce = b ? max(a.bounce, b.bounce) : a.bounce;
      contacts.push({ a, b, x, y, nx, ny, deep, push: 0, rub: 0, back: hit > 60 ? bounce * hit : 0 });
    };
    for (const box of boxes) {
      if (box.fixed) continue;
      box.vx += box.ax * step;
      box.vy += (gravity + box.ay) * step;
      if (box.ghost) continue;
      for (const [x, y] of cornersOf(box)) {
        if (y > room.floor) add(box, null, x, y, 0, -1, y - room.floor);
        if (room.ceiling !== undefined && y < room.ceiling) add(box, null, x, y, 0, 1, room.ceiling - y);
        if (x < room.left) add(box, null, x, y, 1, 0, room.left - x);
        if (x > room.right) add(box, null, x, y, -1, 0, x - room.right);
      }
    }
    for (let at = 0; at < boxes.length; at++)
      for (let next = at + 1; next < boxes.length; next++) {
        const [a, b] = [boxes[at], boxes[next]];
        if (a.ghost || b.ghost || (a.fixed && b.fixed)) continue;
        // O contato aponta de `a` para `b`; a conta é feita do ponto de vista de `b`.
        for (const { x, y, nx, ny, deep } of touch(a, b)) add(b, a, x, y, nx, ny, deep);
      }
    for (let pass = 0; pass < 10; pass++)
      for (const contact of contacts) {
        const { a, b, x, y, nx, ny } = contact;
        const [wa, wb, ia, ib] = [weightOf(a), weightOf(b), turnOf(a), turnOf(b)];
        if (wa + wb === 0) continue;
        const [ax, ay, bx, by] = [x - a.x, y - a.y, x - (b?.x ?? 0), y - (b?.y ?? 0)];
        const shove = (jx: number, jy: number) => {
          a.vx += jx * wa;
          a.vy += jy * wa;
          a.spin += (ax * jy - ay * jx) * ia;
          if (!b) return;
          b.vx -= jx * wb;
          b.vy -= jy * wb;
          b.spin -= (bx * jy - by * jx) * ib;
        };
        const mass = (dx: number, dy: number) => 1 / (wa + wb + (ax * dy - ay * dx) ** 2 * ia + (bx * dy - by * dx) ** 2 * ib);
        let speed = speedAt(a, b, x, y);
        const goal = max(contact.back, min(260, (max(0, contact.deep - 0.6) * 0.14) / step));
        const before = contact.push;
        contact.push = max(0, before + (goal - (speed[0] * nx + speed[1] * ny)) * mass(nx, ny));
        shove(nx * (contact.push - before), ny * (contact.push - before));
        speed = speedAt(a, b, x, y);
        const [tx, ty] = [-ny, nx];
        const grip = (b ? Math.sqrt(a.grip * b.grip) : a.grip) * contact.push;
        const rubbed = contact.rub;
        contact.rub = max(-grip, min(grip, rubbed - (speed[0] * tx + speed[1] * ty) * mass(tx, ty)));
        shove(tx * (contact.rub - rubbed), ty * (contact.rub - rubbed));
      }
    for (const box of boxes) {
      if (box.fixed) continue;
      box.x += box.vx * step;
      box.y += box.vy * step;
      box.angle += box.spin * step;
      // O giro cansa: sem isso, uma letra em pé nunca para de tremer.
      box.spin *= 1 - min(1, step * (abs(box.spin) < 0.4 ? 5 : 0.7));
    }
  }
}
function speedAt(a: Box, b: Box | null, x: number, y: number): [number, number] {
  const mine = [a.vx - a.spin * (y - a.y), a.vy + a.spin * (x - a.x)];
  return b ? [mine[0] - (b.vx - b.spin * (y - b.y)), mine[1] - (b.vy + b.spin * (x - b.x))] : [mine[0], mine[1]];
}
/** Se um ponto cai dentro da caixa, com uma folga para o dedo. */
export function holds({ x, y, angle, hw, hh }: Box, px: number, py: number, room = 0) {
  const [s, c, dx, dy] = [sin(angle), cos(angle), px - x, py - y];
  return abs(dx * c + dy * s) <= hw + room && abs(dy * c - dx * s) <= hh + room;
}
