export type Spot = { x: number; y: number };
export const BEASTS = ["rabbit", "bird", "ox", "dog", "giraffe", "turtle"] as const;
export type Beast = (typeof BEASTS)[number];

/** Os quatro dedos: a base, o rumo em graus com a mão aberta, e o tamanho. O palmo vale 1. */
const FINGERS = [
  { x: -0.26, y: -0.88, turn: -13, long: 0.82 },
  { x: -0.02, y: -0.94, turn: -2, long: 0.92 },
  { x: 0.2, y: -0.88, turn: 9, long: 0.84 },
  { x: 0.38, y: -0.75, turn: 21, long: 0.66 },
] as const;
type Shape = { up: readonly [number, number, number, number]; turn?: number; spread?: number; thumb?: [number, number] };
const SHAPES: Record<Beast | "rest", Shape> = {
  rest: { up: [0.9, 0.95, 0.9, 0.85], turn: 8, spread: 0.9, thumb: [-52, 0.9] },
  rabbit: { up: [1, 1, 0, 0], spread: 1.5, thumb: [28, 0.75] },
  bird: { up: [1, 1, 1, 1], spread: 1.7, thumb: [-66, 1.05] },
  ox: { up: [1, 0, 0, 1], spread: 1.35, thumb: [30, 0.75] },
  dog: { up: [1, 1, 1, 0.96], turn: 84, spread: 0.45, thumb: [-72, 1] },
  giraffe: { up: [1, 0, 0, 0], spread: 0.3, thumb: [32, 0.75] },
  turtle: { up: [0, 0, 0, 0], thumb: [36, 0.7] },
};

const turned = ({ x, y }: Spot, degrees: number): Spot => {
  const angle = (degrees * Math.PI) / 180;
  return { x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) };
};
/** Uma mão desenhada com os mesmos 21 pontos que a câmera dá: pulso, polegar e quatro dedos. */
export function handFor(pose: Beast | "rest"): Spot[] {
  const { up, turn = 0, spread = 1, thumb = [-50, 1] } = SHAPES[pose];
  const points: Spot[] = [{ x: 0, y: 0 }, { x: -0.22, y: -0.14 }];
  const root = { x: -0.4, y: -0.38 };
  const along = turned({ x: 0, y: -1 }, thumb[0]);
  points.push(root, ...[0.26, 0.48].map((far) => ({ x: root.x + along.x * far * thumb[1], y: root.y + along.y * far * thumb[1] })));
  FINGERS.forEach((finger, at) => {
    const base = { x: finger.x, y: finger.y };
    const way = turned({ x: 0, y: -1 }, finger.turn * spread);
    // Dobrado, o dedo sobe até a junta e volta para dentro da palma.
    const open = [0.44, 0.74, 1].map((far) => ({ x: base.x + way.x * finger.long * far, y: base.y + way.y * finger.long * far }));
    const shut = [{ x: base.x * 1.02, y: base.y - 0.17 }, { x: base.x * 0.94, y: base.y + 0.12 }, { x: base.x * 0.9, y: base.y + 0.26 }];
    points.push(base, ...open.map((spot, joint) => ({ x: shut[joint].x + (spot.x - shut[joint].x) * up[at], y: shut[joint].y + (spot.y - shut[joint].y) * up[at] })));
  });
  // Gira em volta do meio da palma, para a mão ficar no mesmo lugar.
  return points.map(({ x, y }) => {
    const spot = turned({ x, y: y + 0.6 }, turn);
    return { x: spot.x, y: spot.y };
  });
}

const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
/** O palmo, do pulso à base do dedo do meio. É a régua da mão: não depende da distância até a câmera. */
export const palmOf = (hand: readonly Spot[]) => Math.max(1e-6, far(hand[0], hand[9]));

/** Qual bicho a mão está fazendo, ou nenhum. Os pontos precisam estar na mesma escala em x e y. */
export function poseOf(hand: readonly Spot[]): Beast | null {
  const reach = [5, 9, 13, 17].map((base) => far(hand[base + 3], hand[0]) / Math.max(1e-6, far(hand[base], hand[0])));
  if (reach.some((value) => value > 1.28 && value < 1.44)) return null;
  const up = reach.map((value) => (value >= 1.44 ? "1" : "0")).join("");
  if (up === "1111") {
    const [dx, dy] = [hand[12].x - hand[0].x, hand[12].y - hand[0].y];
    return Math.abs(dx) > Math.abs(dy) * 1.25 ? "dog" : "bird";
  }
  return ({ "1100": "rabbit", "1001": "ox", "1000": "giraffe", "0000": "turtle" } as Record<string, Beast>)[up] ?? null;
}

/** Quanto tempo a pose precisa ficar, em segundos, para virar bicho. */
export const HOLD = 0.7;

/** Espera a pose firmar. Cada pose vale uma vez: para repetir, a mão precisa mudar antes. */
export function createHold() {
  let pose: Beast | null = null;
  let other: Beast | null = null;
  let doubt = 0;
  let held = 0;
  let spent = false;
  return {
    /** De 0 a 1: quanto falta. Serve para a sombra começar a derreter. */
    get part() {
      return pose && !spent ? Math.min(1, held / HOLD) : 0;
    },
    get pose() {
      return pose;
    },
    tick(seen: Beast | null, seconds: number): Beast | null {
      if (seen !== pose) {
        // Uma leitura diferente no meio não desmancha a pose: só se ela insistir.
        if (seen !== other) [other, doubt] = [seen, 0];
        doubt += seconds;
        if (doubt < 0.14) return null;
        [pose, held, spent, doubt] = [seen, 0, false, 0];
        return null;
      }
      doubt = 0;
      other = seen;
      if (!pose || spent) return null;
      held += seconds;
      if (held < HOLD) return null;
      spent = true;
      return pose;
    },
  };
}
