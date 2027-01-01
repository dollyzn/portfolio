import { DUO, heartOf, palmOf, RARE, SOLO, type Beast, type Deep, type Solo, type Spot } from "./hands.ts";
import { TUNING } from "./tuning.ts";

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (from: number, to: number, value: number) => {
  const part = clamp((value - from) / (to - from));
  return part * part * (3 - 2 * part);
};
const away = (a: Spot | Deep, b: Spot | Deep) => Math.hypot(a.x - b.x, a.y - b.y, "z" in a && "z" in b ? a.z - b.z : 0);

/** O que se lê de uma mão, sem depender de tamanho, lado ou distância. */
export type Reading = {
  /** De 0, dobrado, a 1, esticado: indicador, médio, anelar e mínimo. */
  up: [number, number, number, number];
  thumb: number;
  /** Para onde a mão aponta, em graus. Zero é para cima, positivo é para a direita. */
  lean: number;
  /** A abertura entre o indicador e o médio, e a da mão inteira, em graus. */
  split: number;
  spread: number;
  /** As pontas do polegar e do indicador se tocando, de 0 a 1. */
  pinch: number;
  heart: Spot;
  palm: number;
};

const BASES = [5, 9, 13, 17] as const;
/** Quanto cada dedo está aberto. Um dedo apontado para a câmera parece curto na imagem: aí a profundidade desempata. */
function opened(hand: readonly (Spot | Deep)[], base: number) {
  const { bent, straight, near, far } = TUNING.finger;
  const long = away(hand[base], hand[base + 1]) + away(hand[base + 1], hand[base + 2]) + away(hand[base + 2], hand[base + 3]);
  const line = clamp((away(hand[base], hand[base + 3]) / Math.max(1e-6, long) - bent) / (straight - bent));
  const reach = clamp((away(hand[0], hand[base + 3]) / Math.max(1e-6, away(hand[0], hand[base])) - near) / (far - near));
  return { line, reach };
}
const bearing = (from: Spot, to: Spot) => (Math.atan2(to.x - from.x, from.y - to.y) * 180) / Math.PI;
const between = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** Os pontos precisam estar na mesma escala em x e y. `world` são os mesmos pontos em 3D, quando a câmera dá. */
export function readHand(hand: readonly Spot[], world?: readonly Deep[]): Reading {
  const palm = palmOf(hand);
  const up = BASES.map((base) => {
    const flat = opened(hand, base);
    const seen = flat.reach * 0.6 + flat.line * 0.4;
    if (!world) return seen;
    const deep = opened(world, base);
    return seen * 0.68 + (deep.reach * 0.7 + deep.line * 0.3) * 0.32;
  }) as Reading["up"];
  const knuckles = { x: (hand[5].x + hand[17].x + hand[9].x) / 3, y: (hand[5].y + hand[17].y + hand[9].y) / 3 };
  const tips = { x: (hand[8].x + hand[12].x + hand[16].x) / 3, y: (hand[8].y + hand[12].y + hand[16].y) / 3 };
  const open = (up[0] + up[1] + up[2]) / 3;
  // Com os dedos abertos, são eles que dizem para onde a mão aponta; fechada, só a palma.
  const aim = { x: knuckles.x + (tips.x - knuckles.x) * open, y: knuckles.y + (tips.y - knuckles.y) * open };
  const along = (base: number) => bearing(hand[base], hand[base + 3]);
  return {
    up,
    thumb: clamp((away(hand[4], hand[17]) / Math.max(1e-6, away(hand[2], hand[17])) - 0.92) / 0.5),
    lean: bearing(hand[0], aim),
    split: between(along(5), along(9)),
    spread: between(along(5), along(17)),
    pinch: clamp(1.35 - away(hand[4], hand[8]) / (palm * 0.26)),
    heart: heartOf(hand),
    palm,
  };
}

const PATTERN: Record<Solo, readonly [number, number, number, number]> = { rabbit: [1, 1, 0, 0], bird: [1, 1, 1, 1], ox: [1, 0, 0, 1], dog: [1, 1, 1, 1], giraffe: [1, 0, 0, 0], turtle: [0, 0, 0, 0] };
/** Dedos que mandam em cada pose. O anelar e o mínimo são preguiçosos: quase ninguém dobra os dois por inteiro. */
const WEIGHT = [1, 1, 0.8, 0.85];
/** De 0 a 1, o quanto cada dedo já está como a pose pede. */
export const fitOf = (reading: Reading, beast: Solo) => PATTERN[beast].map((want, at) => 1 - Math.abs(reading.up[at] - want)) as [number, number, number, number];

/** O quanto a mão se parece com cada bicho de uma mão só, de 0 a 1. */
export function soloScores(reading: Reading): Record<Solo, number> {
  const { upright, lying } = TUNING.pose;
  const tilt = Math.abs(reading.lean);
  const flat = tilt > 125 ? 0 : ease(upright, lying, tilt);
  const stands = tilt > 115 ? 0 : 1 - ease(upright, lying, tilt);
  return Object.fromEntries(
    SOLO.map((beast) => {
      const misses = fitOf(reading, beast).map((fit, at) => (1 - fit) * WEIGHT[at]);
      const worst = Math.max(...misses);
      const mean = misses.reduce((sum, one) => sum + one, 0) / 4;
      const shape = clamp(1 - worst * 0.72 - mean * 0.5);
      return [beast, shape * (beast === "dog" ? flat : beast === "bird" ? stands : 1)];
    }),
  ) as Record<Solo, number>;
}

/** Quanto as duas mãos, juntas, parecem cada bicho de duas mãos. */
export function duoScores(a: Reading, b: Reading): Partial<Record<Beast, number>> {
  const palm = (a.palm + b.palm) / 2;
  const gap = Math.hypot(a.heart.x - b.heart.x, a.heart.y - b.heart.y) / palm;
  const { together } = TUNING.pose;
  const close = 1 - ease(together, together * 1.25, gap);
  if (!close) return {};
  const [left, right] = a.heart.x <= b.heart.x ? [a, b] : [b, a];
  const [one, other] = [soloScores(left), soloScores(right)];
  const open = (scores: Record<Solo, number>) => Math.max(scores.bird, scores.dog);
  const pair = (p: number, q: number) => close * Math.min(p, q) * 0.7 + close * ((p + q) / 2) * 0.3;
  // Abertas para fora, uma para cada lado, são a cauda: as duas deitadas e de costas uma para a outra.
  const out = ease(46, 64, -left.lean) * ease(46, 64, right.lean);
  const wings = (1 - ease(46, 64, Math.abs(left.lean))) * (1 - ease(46, 64, Math.abs(right.lean)));
  const both = (reading: Reading) => clamp(1 - Math.max(...reading.up.map((up) => 1 - up)) * 0.72 - (reading.up.reduce((sum, up) => sum + 1 - up, 0) / 4) * 0.5);
  return {
    owl: pair(both(left), both(right)) * wings,
    crab: pair(one.rabbit, other.rabbit),
    snail: Math.max(pair(one.turtle, other.rabbit), pair(one.rabbit, other.turtle)),
    [RARE]: Math.max(0, pair(Math.max(open(one), both(left)), Math.max(open(other), both(right))) * out),
  };
}

export type Guess = { beast: Beast | null; /** O quanto a mão parece o melhor palpite, mesmo sem chegar a ele. */ score: number; best: Beast };
/** Escolhe um bicho só quando ele ganha com folga. Na dúvida, nenhum: errar de bicho é pior do que esperar. */
export function choose(scores: Partial<Record<Beast, number>>): Guess {
  const order = (Object.entries(scores) as [Beast, number][]).sort((a, b) => b[1] - a[1]);
  const [[best, score], second] = [order[0] ?? ["turtle", 0], order[1]];
  const { need, margin } = TUNING.pose;
  return { beast: score >= need && score - (second?.[1] ?? 0) >= margin ? best : null, score, best };
}
export const isDuo = (beast: Beast) => beast === RARE || (DUO as readonly string[]).includes(beast);

/**
 * Espera a pose firmar e cuida de não trocar por engano. `tick` recebe o palpite do quadro e
 * conta em que pé está: esperando, virou bicho agora, ou soltou o bicho agora.
 */
export function createHold() {
  let pose: Beast | null = null;
  let other: Beast | null = null;
  let doubt = 0;
  let held = 0;
  let kept: Beast | null = null;
  let loose = 0;
  return {
    /** O bicho que a mão é agora. */
    get kept() {
      return kept;
    },
    get pose() {
      return pose;
    },
    /** De 0 a 1: quanto falta para virar. Serve para a sombra começar a derreter. */
    get part() {
      return pose && !kept ? Math.min(1, held / TUNING.pose.hold) : 0;
    },
    tick(guess: Beast | null, scores: Partial<Record<Beast, number>>, seconds: number): { born?: Beast; freed?: Beast } {
      const { hold, doubt: patience, keep, release } = TUNING.pose;
      if (kept) {
        // Continua sendo ele enquanto a mão ainda lembra a pose e não firmou outra.
        const still = (scores[kept] ?? 0) >= keep && !(guess && guess !== kept && scores[guess]! - scores[kept]! > 0.25);
        loose = still ? Math.max(0, loose - seconds * 2) : loose + seconds;
        if (loose < release) return {};
        const freed = kept;
        kept = null;
        [pose, other, held, doubt, loose] = [null, null, 0, 0, 0];
        return { freed };
      }
      if (guess !== pose) {
        if (guess !== other) [other, doubt] = [guess, 0];
        doubt += seconds;
        if (doubt >= patience || !pose) [pose, held, doubt] = [guess, 0, 0];
        return {};
      }
      doubt = 0;
      other = guess;
      if (!pose) return {};
      held += seconds;
      if (held < hold) return {};
      kept = pose;
      held = loose = 0;
      return { born: kept };
    },
    /** A mão sumiu, ou alguém mandou soltar. */
    drop() {
      const freed = kept;
      [pose, other, kept, held, doubt, loose] = [null, null, null, 0, 0, 0];
      return freed;
    },
  };
}
export type Hold = ReturnType<typeof createHold>;
