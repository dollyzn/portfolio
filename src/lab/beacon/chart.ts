/**
 * O mapa de uma noite, tirado inteiro de um número: os dois aparelhos desenham o mesmo.
 * `x` cresce para a direita e `y` para a frente, no rumo do porto, em metros.
 */
export type Spot = { x: number; y: number };
/** Cada pedra tem uma silhueta que dá para contar em voz alta: dente, chifres, mesa, corcova, dedo e arco. */
export const SHAPES = ["tooth", "horns", "table", "hump", "finger", "arch"] as const;
export type Shape = (typeof SHAPES)[number];
/** Quem dorme em cima da pedra. */
export const BEASTS = ["crab", "seal", "gull", "octopus", "penguin", "turtle"] as const;
export type Beast = (typeof BEASTS)[number];
export type Rock = Spot & { id: number; r: number; tall: number; shape: Shape; seed: number; beast: Beast };
export type Current = Spot & { r: number; push: Spot };
export type Fog = Spot & { r: number };
/** O vento que vem: `to` é para que lado ele empurra, -1 é a esquerda de quem olha o mapa. */
export type Gust = { at: number; to: -1 | 1 };
export type Chart = { seed: number; rocks: Rock[]; currents: Current[]; fogs: Fog[]; gusts: Gust[]; /** O meio do canal, a cada `STEP` metros. */ way: number[]; harbour: Spot; tower: Spot };

export const LEG = 150;
export const LEGS = 3;
export const LONG = LEG * LEGS;
/** Meia largura do mapa. */
export const SIDE = 55;
export const STEP = 5;
/** A noite, em segundos. Depois dela o sol nasce, e a partida termina de outro jeito. */
export const NIGHT = 300;
/** Quanto antes o vento aparece no mapa. */
export const NOTICE = 9;
export const GUST = 2.6;
/** Meia largura do canal em cada trecho. */
const ROOM = [13, 10.5, 9];
const ROCKS = [17, 24, 30];
const SWAY = [0.55, 0.85, 1];

export const dice = (seed: number) => {
  let value = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  for (let at = 0; at < 3; at++) value = (value * 16807) % 2147483647;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
};
export const legOf = (y: number) => Math.max(0, Math.min(LEGS - 1, Math.floor(y / LEG)));
export const midOf = (way: readonly number[], y: number) => {
  const at = Math.max(0, Math.min(way.length - 1.001, y / STEP));
  const low = Math.floor(at);
  return way[low] + (way[low + 1] - way[low]) * (at - low);
};

export function createChart(seed: number): Chart {
  const next = dice(seed);
  const between = (low: number, high: number) => low + next() * (high - low);
  const pick = <T,>(from: readonly T[]) => from[Math.floor(next() * from.length) % from.length];
  const waves = [[between(150, 200), between(0, 6.3), 17], [between(72, 96), between(0, 6.3), 11]] as const;
  const way = Array.from({ length: LONG / STEP + 2 }, (_, at) => {
    const y = at * STEP;
    // Sai e chega em linha reta: ninguém começa nem termina com uma pedra na cara.
    const ease = Math.min(1, y / 50) * Math.min(1, (LONG - y) / 45 + 0.15);
    const sway = SWAY[legOf(y)];
    return ease * sway * waves.reduce((sum, [long, turn, wide]) => sum + Math.sin((y / long) * Math.PI * 2 + turn) * wide, 0);
  });
  const rocks: Rock[] = [];
  const clear = (x: number, y: number) => Math.min(...Array.from({ length: 15 }, (_, at) => Math.hypot(x - midOf(way, y + (at - 7) * 3), (at - 7) * 3)));
  let last: Shape = "arch";
  const put = (x: number, y: number, r: number) => {
    if (Math.abs(x) > SIDE || y < 22 || y > LONG - 16) return false;
    if (clear(x, y) < ROOM[legOf(y)] + r || rocks.some((one) => Math.hypot(one.x - x, one.y - y) < one.r + r + 2.5)) return false;
    // Vizinhas com silhuetas diferentes: senão, contar o que se vê não diz onde se está.
    const near = new Set(rocks.filter((one) => Math.hypot(one.x - x, one.y - y) < 34).map(({ shape }) => shape));
    const free = SHAPES.filter((shape) => !near.has(shape));
    const shape = free.length ? pick(free) : pick(SHAPES.filter((one) => one !== last));
    last = shape;
    rocks.push({ id: rocks.length, x, y, r, tall: r * between(1.25, 1.7), shape, seed: Math.floor(next() * 1000), beast: pick(BEASTS) });
    return true;
  };
  // As pedras da beira é que fazem o canal ser um canal: uma de cada lado, desencontradas.
  for (let y = 30; y < LONG - 18; y += between(13, 19)) {
    const side = rocks.length % 2 ? 1 : -1;
    const r = between(3.6, 6);
    for (let out = 0; out < 8; out += 1) if (put(midOf(way, y) + side * (ROOM[legOf(y)] + r + 0.4 + out), y, r)) break;
  }
  for (let leg = 0; leg < LEGS; leg++) for (let at = 0, tries = 0; at < ROCKS[leg] && tries < 300; tries++) if (put(between(-SIDE, SIDE), leg * LEG + between(0, LEG), between(3.4, 6.8))) at++;
  const currents = [1.35, 1.7, 2.35].map((part) => {
    const y = part * LEG + between(-14, 14);
    const to = next() < 0.5 ? -1 : 1;
    return { x: midOf(way, y), y, r: 19, push: { x: to * between(0.75, 1), y: between(-0.3, 0.2) } };
  });
  const fogs = [2.15, 2.62].map((part) => {
    const y = part * LEG + between(-12, 12);
    return { x: midOf(way, y), y, r: 24 };
  });
  const gusts: Gust[] = [];
  for (let at = between(26, 34); at < NIGHT; at += between(30, 40) - Math.min(8, at / 30)) gusts.push({ at, to: next() < 0.5 ? -1 : 1 });
  const harbour = { x: midOf(way, LONG), y: LONG };
  return { seed, rocks, currents, fogs, gusts, way, harbour, tower: { x: harbour.x + (harbour.x > 0 ? -19 : 19), y: LONG + 12 } };
}

/** O vento que sopra agora, e o que já se vê chegando. */
export const windOf = ({ gusts }: Chart, time: number) => {
  const now = gusts.find(({ at }) => time >= at && time < at + GUST) ?? null;
  const soon = gusts.find(({ at }) => time < at && time >= at - NOTICE) ?? null;
  return { now, soon, left: soon ? soon.at - time : 0 };
};
/** Quanto de neblina há em um ponto, de 0 a 1. */
export const fogAt = ({ fogs }: Chart, { x, y }: Spot) => Math.max(0, ...fogs.map((fog) => Math.min(1, (1 - Math.hypot(x - fog.x, y - fog.y) / fog.r) * 2.4)));
