/**
 * O lago mora na tela do computador, e não na página: tudo aqui é medido em pixels
 * da tela. Cada janela mostra só o pedaço que está debaixo dela.
 */
export type Rect = { x: number; y: number; width: number; height: number };
export type Point = { x: number; y: number };
export type Fish = Point & {
  /** Para onde está virado, em radianos. */
  angle: number;
  /** Pixels por segundo. */
  speed: number;
  goal: Point;
  /** Segundos de arrancada que restam. */
  hurry: number;
};
/** Uma janela aberta no lago. */
export type Peer = { id: string; born: number; rect: Rect; seen: number };

export const SHOAL = 13;
const CRUISE = 58;
const DASH = 190;
/** Fora de qualquer janela, o peixe se apressa: ninguém gosta de esperar por ele. */
const UNSEEN = 2.6;
/** O quanto um peixe vira, em radianos por segundo. */
const TURN = 1.9;
/** Sem notícia por este tempo, em milissegundos, a janela fechou. */
const SILENCE = 2500;
const SHORE = 46;

export const contains = ({ x, y, width, height }: Rect, point: Point, margin = 0) => point.x >= x - margin && point.y >= y - margin && point.x <= x + width + margin && point.y <= y + height + margin;

/** Quem conta o tempo do lago: a janela mais antiga, com o nome como desempate. */
export const leaderOf = (peers: Peer[]) => peers.reduce<Peer | null>((first, peer) => (!first || peer.born < first.born || (peer.born === first.born && peer.id < first.id) ? peer : first), null);

export const awake = (peers: Peer[], now: number) => peers.filter(({ seen }) => now - seen < SILENCE);

/** As duas mostram o mesmo pedaço do lago: falta afastar uma da outra. */
export function covers(a: Rect, b: Rect) {
  const wide = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const tall = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return wide > 0 && tall > 0 && wide * tall > 0.4 * Math.min(a.width * a.height, b.width * b.height);
}

type Browser = Pick<Window, "screenX" | "screenY" | "outerWidth" | "outerHeight" | "innerWidth" | "innerHeight">;
/**
 * Onde a página está na tela. O navegador só conta a posição da janela, com barras e
 * tudo: sem um clique para medir de verdade, a borda é dividida igual e o resto fica em cima.
 */
export function viewOf(browser: Browser, measured?: Point | null): Rect {
  const side = Math.max(0, (browser.outerWidth - browser.innerWidth) / 2);
  const top = Math.max(0, browser.outerHeight - browser.innerHeight - side);
  return { x: browser.screenX + (measured?.x ?? side), y: browser.screenY + (measured?.y ?? top), width: browser.innerWidth, height: browser.innerHeight };
}

const within = (rect: Rect, random: () => number): Point => {
  const [padX, padY] = [Math.min(SHORE, rect.width / 4), Math.min(SHORE, rect.height / 4)];
  return { x: rect.x + padX + random() * (rect.width - padX * 2), y: rect.y + padY + random() * (rect.height - padY * 2) };
};

/** Um destino novo. Com mais de uma janela, metade dos passeios é para a outra. */
export function nextGoal(from: Point, rects: Rect[], random: () => number): Point {
  if (!rects.length) return from;
  const here = rects.findIndex((rect) => contains(rect, from));
  const others = rects.filter((_, at) => at !== here);
  if (here < 0 || (others.length && random() < 0.5)) return within(others[Math.floor(random() * others.length)] ?? rects[0], random);
  return within(rects[here], random);
}

export function createShoal(rects: Rect[], random: () => number, count = SHOAL): Fish[] {
  return Array.from({ length: count }, () => {
    const place = within(rects[Math.floor(random() * rects.length)], random);
    return { ...place, angle: random() * Math.PI * 2, speed: CRUISE, goal: nextGoal(place, rects, random), hurry: 0 };
  });
}

/** Manda alguns peixes conhecerem uma janela que acabou de abrir, os mais próximos primeiro. */
export function invite(shoal: Fish[], rect: Rect, count: number, random: () => number) {
  const middle = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  [...shoal]
    .sort((a, b) => Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y))
    .slice(0, count)
    .forEach((fish) => Object.assign(fish, { goal: within(rect, random), hurry: 2.5 }));
}

const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Um passo do cardume. Mexe em `shoal` e tira de `food` o que foi comido. */
export function swim(shoal: Fish[], rects: Rect[], food: Point[], seconds: number, random: () => number) {
  for (const fish of shoal) {
    const seen = rects.some((rect) => contains(rect, fish, 8));
    let goal = fish.goal;
    let hungry = false;
    if (food.length) {
      const bite = food.reduce((near, crumb) => (Math.hypot(crumb.x - fish.x, crumb.y - fish.y) < Math.hypot(near.x - fish.x, near.y - fish.y) ? crumb : near));
      const far = Math.hypot(bite.x - fish.x, bite.y - fish.y);
      if (far < 900) [goal, hungry] = [bite, true];
      if (far < 24) {
        food.splice(food.indexOf(bite), 1);
        fish.goal = nextGoal(fish, rects, random);
      }
    }
    // A janela mudou de lugar: o destino antigo pode ter ficado no escuro.
    if (!rects.some((rect) => contains(rect, fish.goal))) fish.goal = nextGoal(fish, rects, random);
    const [dx, dy] = [goal.x - fish.x, goal.y - fish.y];
    const far = Math.hypot(dx, dy);
    if (!hungry && far < 60) fish.goal = nextGoal(fish, rects, random);
    let want = turnTo(fish.angle, Math.atan2(dy, dx));
    for (const other of shoal) {
      if (other === fish) continue;
      const [ox, oy] = [fish.x - other.x, fish.y - other.y];
      const gap = Math.hypot(ox, oy);
      if (gap < 70 && gap > 0.01) want += turnTo(fish.angle, Math.atan2(oy, ox)) * (1 - gap / 70) * 0.8;
    }
    const pace = (hungry || fish.hurry > 0 ? DASH : CRUISE) * (seen ? 1 : UNSEEN);
    fish.hurry = Math.max(0, fish.hurry - seconds);
    fish.speed += (pace - fish.speed) * (1 - Math.exp(-seconds * 2.6));
    // Quanto mais rápido, mais fechada a curva que ele consegue, para nunca orbitar o alvo.
    const most = TURN * Math.max(1, fish.speed / CRUISE) * seconds * (far < 140 ? 1.7 : 1);
    fish.angle += Math.max(-most, Math.min(most, want * 3 * seconds));
    fish.x += Math.cos(fish.angle) * fish.speed * seconds;
    fish.y += Math.sin(fish.angle) * fish.speed * seconds;
  }
}

/** Só o que as outras janelas precisam para desenhar e, se for o caso, assumir o lago. */
export const pack = (shoal: Fish[]) => shoal.map(({ x, y, angle, speed, goal, hurry }) => [x, y, angle, speed, goal.x, goal.y, hurry]);
export const unpack = (rows: number[][]): Fish[] => rows.map(([x, y, angle, speed, goalX, goalY, hurry]) => ({ x, y, angle, speed, goal: { x: goalX, y: goalY }, hurry }));

/** As folhas têm lugar fixo na tela: a mesma célula sempre dá a mesma planta. */
export type Lily = Point & { size: number; turn: number; flower: boolean };
const CELL = 330;
const dice = (x: number, y: number, salt: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;
  return value - Math.floor(value);
};
export function liliesIn(rect: Rect): Lily[] {
  const found: Lily[] = [];
  for (let cx = Math.floor((rect.x - 200) / CELL); cx * CELL < rect.x + rect.width + 200; cx++) {
    for (let cy = Math.floor((rect.y - 200) / CELL); cy * CELL < rect.y + rect.height + 200; cy++) {
      if (dice(cx, cy, 1) > 0.42) continue;
      const [x, y] = [(cx + 0.2 + dice(cx, cy, 2) * 0.6) * CELL, (cy + 0.2 + dice(cx, cy, 3) * 0.6) * CELL];
      const pads = 2 + Math.floor(dice(cx, cy, 4) * 3);
      for (let pad = 0; pad < pads; pad++) {
        const angle = dice(cx, cy, 10 + pad) * 1.4 + (pad / pads) * Math.PI * 2;
        const size = 26 + dice(cx, cy, 20 + pad) * 34;
        const far = pad ? 38 + size * 0.8 : 0;
        found.push({ x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far, size, turn: dice(cx, cy, 30 + pad) * Math.PI * 2, flower: pad === 1 && dice(cx, cy, 40) < 0.6 });
      }
    }
  }
  return found;
}
