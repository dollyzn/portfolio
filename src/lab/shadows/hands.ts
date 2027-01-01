export type Spot = { x: number; y: number };
export type Deep = Spot & { z: number };

/** Os bichos de uma mão, os de duas e o raro, que ninguém anuncia. */
export const SOLO = ["rabbit", "bird", "ox", "dog", "giraffe", "turtle"] as const;
export const DUO = ["owl", "crab", "snail"] as const;
export const RARE = "whale";
export const BEASTS = [...SOLO, ...DUO, RARE] as const;
export type Beast = (typeof BEASTS)[number];
export type Solo = (typeof SOLO)[number];

/** Os quatro dedos: a base, o rumo em graus com a mão aberta, e o tamanho. O palmo vale 1. */
const FINGERS = [
  { x: -0.26, y: -0.88, turn: -13, long: 0.82 },
  { x: -0.02, y: -0.94, turn: -2, long: 0.92 },
  { x: 0.2, y: -0.88, turn: 9, long: 0.84 },
  { x: 0.38, y: -0.75, turn: 21, long: 0.66 },
] as const;
export type Shape = { up: readonly [number, number, number, number]; turn?: number; spread?: number; thumb?: readonly [turn: number, long: number] };
const SHAPES: Record<Solo | "rest" | "pinch", Shape> = {
  rest: { up: [0.9, 0.95, 0.9, 0.85], turn: 8, spread: 0.9, thumb: [-52, 0.9] },
  /** A pitada que oferece comida. */
  pinch: { up: [0.42, 0.9, 0.92, 0.88], turn: 14, spread: 1.05, thumb: [-4, 0.98] },
  rabbit: { up: [1, 1, 0, 0], spread: 1.5, thumb: [28, 0.75] },
  bird: { up: [1, 1, 1, 1], spread: 1.7, thumb: [-66, 1.05] },
  ox: { up: [1, 0, 0, 1], spread: 1.35, thumb: [30, 0.75] },
  dog: { up: [1, 1, 1, 0.96], turn: 84, spread: 0.45, thumb: [-72, 1] },
  giraffe: { up: [1, 0, 0, 0], spread: 0.3, thumb: [32, 0.75] },
  turtle: { up: [0, 0, 0, 0], thumb: [36, 0.7] },
};
export type PoseName = keyof typeof SHAPES;

export const turned = ({ x, y }: Spot, degrees: number): Spot => {
  const angle = (degrees * Math.PI) / 180;
  return { x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) };
};

/** Uma mão desenhada com os mesmos 21 pontos que a câmera dá: pulso, polegar e quatro dedos. */
export function shapeHand({ up, turn = 0, spread = 1, thumb = [-50, 1] }: Shape): Spot[] {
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
  return points.map(({ x, y }) => turned({ x, y: y + 0.6 }, turn));
}
export const shapeOf = (pose: PoseName): Shape => SHAPES[pose];
export const handFor = (pose: PoseName) => shapeHand(SHAPES[pose]);

const flip = (hand: readonly Spot[]) => hand.map(({ x, y }) => ({ x: -x, y }));
const moved = (hand: readonly Spot[], x: number, y: number) => hand.map((spot) => ({ x: spot.x + x, y: spot.y + y }));
const leaned = (pose: PoseName, turn: number) => shapeHand({ ...SHAPES[pose], turn });
/** As mãos que fazem cada bicho, em volta do meio delas e medidas em palmos. */
export function handsFor(beast: Beast): Spot[][] {
  switch (beast) {
    case "owl":
      return [moved(flip(leaned("bird", -22)), -0.98, 0), moved(leaned("bird", -22), 0.98, 0)];
    case "crab":
      return [moved(flip(leaned("rabbit", 14)), -1.05, 0), moved(leaned("rabbit", 14), 1.05, 0)];
    case "snail":
      return [moved(leaned("turtle", 0), -0.82, -0.15), moved(leaned("rabbit", 26), 0.72, 0.2)];
    case "whale":
      return [moved(flip(leaned("dog", 78)), -1.02, 0), moved(leaned("dog", 78), 1.02, 0)];
    default:
      return [handFor(beast)];
  }
}

const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
/** O palmo, do pulso à base do dedo do meio. É a régua da mão: não depende da distância até a câmera. */
export const palmOf = (hand: readonly Spot[]) => Math.max(1e-6, far(hand[0], hand[9]), far(hand[5], hand[17]) * 1.25);
/** O meio da palma. */
export const heartOf = (hand: readonly Spot[]): Spot => ({ x: (hand[0].x + hand[9].x) / 2, y: (hand[0].y + hand[9].y) / 2 });
