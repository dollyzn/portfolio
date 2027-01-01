import type { Act } from "./mood";

/** Um gato em números: tudo aqui pode ser misturado com outra pose, número a número. */
export type Pose = {
  /** Dez pontos em volta do corpo, no sentido do relógio a partir da frente. */
  body: number[];
  head: [x: number, y: number, tilt: number];
  /** Cada pata: onde sai do corpo e onde pisa. */
  legs: number[];
  /** A raiz do rabo, o tamanho de cada gomo e o rumo de cada um, em graus. */
  tail: number[];
  /** A curva da coxa. */
  haunch: number[];
  /** De 0 (de frente) a 1 (de costas). */
  away: number;
};
export type Stance = "lie" | "curl" | "sit" | "stretch" | "back" | "hidden" | "spy";

const SIT: Pose = {
  body: [436, 488, 438, 430, 452, 368, 474, 318, 520, 296, 574, 316, 628, 368, 664, 430, 664, 486, 550, 496],
  head: [494, 256, 0],
  legs: [482, 380, 472, 478, 536, 392, 522, 480],
  tail: [640, 474, 46, 12, 4, 0, -8, -26, -52],
  haunch: [580, 480, 556, 410, 612, 380, 646, 420],
  away: 0,
};
const down = (pose: Pose, by: number): Pose => ({
  ...pose,
  body: pose.body.map((value, at) => (at % 2 ? value + by : value)),
  head: [pose.head[0], pose.head[1] + by, 0],
  legs: pose.legs.map((value, at) => (at % 2 ? value + by : value)),
  tail: pose.tail.map((value, at) => (at === 1 ? value + by : value)),
  haunch: pose.haunch.map((value, at) => (at % 2 ? value + by : value)),
});

export const POSES: Record<Stance, Pose> = {
  curl: {
    body: [360, 488, 352, 440, 396, 378, 474, 336, 560, 322, 650, 336, 728, 386, 760, 446, 752, 486, 556, 494],
    head: [384, 424, -4],
    legs: [430, 460, 420, 480, 470, 470, 456, 482],
    tail: [742, 456, 62, 62, 128, 176, 181, 181, 184],
    haunch: [626, 478, 604, 418, 652, 374, 708, 394],
    away: 0,
  },
  lie: {
    body: [376, 488, 372, 430, 400, 374, 474, 344, 560, 326, 650, 338, 728, 388, 760, 446, 752, 486, 556, 494],
    head: [404, 344, 0],
    legs: [420, 440, 352, 482, 470, 452, 420, 484],
    tail: [742, 456, 50, 40, 12, 0, -10, -30, -56],
    haunch: [626, 478, 604, 418, 652, 374, 708, 394],
    away: 0,
  },
  sit: SIT,
  stretch: {
    body: [366, 470, 368, 436, 424, 414, 500, 386, 578, 334, 660, 300, 730, 336, 742, 410, 716, 490, 610, 424],
    head: [372, 404, -10],
    legs: [400, 450, 286, 478, 440, 452, 340, 480],
    tail: [716, 332, 42, -48, -66, -84, -86, -66, -34],
    haunch: [646, 416, 640, 368, 676, 334, 716, 356],
    away: 0,
  },
  back: {
    body: [446, 488, 440, 430, 460, 366, 494, 318, 548, 298, 602, 318, 636, 366, 656, 430, 650, 488, 548, 498],
    head: [548, 262, 0],
    legs: [500, 450, 492, 480, 598, 450, 606, 480],
    tail: [604, 480, 46, 14, 4, 0, -10, -30, -62],
    haunch: [548, 486, 548, 440, 548, 390, 548, 344],
    away: 1,
  },
  hidden: down(SIT, 330),
  spy: down(SIT, 232),
};

export const stanceOf = (act: Act): Stance => ({ asleep: "curl", lie: "lie", sit: "sit", stretch: "stretch", peek: "spy", duck: "hidden", back: "back" } as const)[act];

const round = (value: number) => value.toFixed(1);
/** Uma curva macia que passa por todos os pontos. */
export function through(points: readonly number[], closed: boolean) {
  const count = points.length / 2;
  const at = (index: number) => {
    const safe = closed ? (index + count) % count : Math.min(count - 1, Math.max(0, index));
    return [points[safe * 2], points[safe * 2 + 1]];
  };
  let path = `M${round(points[0])} ${round(points[1])}`;
  for (let index = 0; index < (closed ? count : count - 1); index++) {
    const [before, from, to, after] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    path += `C${[from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6, to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6, to[0], to[1]].map(round).join(" ")}`;
  }
  return closed ? `${path}z` : path;
}

/** O rabo: cada gomo balança um pouco depois do anterior. */
export function tailOf([x, y, length, ...turns]: readonly number[], phase: number, swing: number) {
  const points = [x, y];
  turns.forEach((turn, at) => {
    const angle = ((turn + Math.sin(phase - at * 0.75) * swing * (at + 1)) * Math.PI) / 180;
    points.push(points[at * 2] + Math.cos(angle) * length, Math.min(506, points[at * 2 + 1] + Math.sin(angle) * length));
  });
  return through(points, false);
}
