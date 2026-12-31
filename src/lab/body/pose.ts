/** Um corpo em treze juntas. A medida é o tronco, e o zero é o meio do quadril; y cresce para baixo. */
export const JOINTS = ["head", "shoulderL", "shoulderR", "elbowL", "elbowR", "wristL", "wristR", "hipL", "hipR", "kneeL", "kneeR", "ankleL", "ankleR"] as const;
export type Joint = (typeof JOINTS)[number];
export type Spot = { x: number; y: number };
export type Body = Record<Joint, Spot>;
/** Do quadril ao chão. */
export const FLOOR = 1.92;
const ARM = [0.6, 0.56] as const;
const LEG = [0.99, 0.97] as const;

/** Onde o modelo da câmera guarda cada junta. */
const PLACES: Record<Exclude<Joint, "head">, number> = { shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14, wristL: 15, wristR: 16, hipL: 23, hipR: 24, kneeL: 25, kneeR: 26, ankleL: 27, ankleR: 28 };
type Raw = { x: number; y: number; seen?: number };
const SURE = 0.45;

export type Read = { /** As juntas que a câmera viu mesmo. */ body: Partial<Body>; /** Onde o quadril está na imagem espelhada, de 0 a 1, e o tamanho do tronco nela. */ x: number; y: number; unit: number };

/**
 * Da câmera para o corpo. O quadril some atrás da mesa e as pernas ficam fora do
 * quadro: o que não foi visto fica de fora, em vez de ser um chute tremido.
 */
export function readBody(points: readonly Raw[], aspect: number): Read | null {
  if (points.length < 29) return null;
  const at = (index: number) => ({ x: (1 - points[index].x) * aspect, y: points[index].y });
  const sure = (index: number) => (points[index].seen ?? 1) > SURE;
  if (!sure(11) && !sure(12)) return null;
  const [left, right] = [at(11), at(12)];
  const chest = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
  const across = Math.hypot(left.x - right.x, left.y - right.y);
  const low = { x: (at(23).x + at(24).x) / 2, y: (at(23).y + at(24).y) / 2 };
  const whole = sure(23) && sure(24);
  // De lado, os ombros somem; o tronco inteiro é a medida mais firme.
  const unit = whole ? Math.max(Math.hypot(chest.x - low.x, chest.y - low.y), across * 0.9) : across * 1.35;
  if (unit < 0.03) return null;
  const hip = whole ? low : { x: chest.x, y: chest.y + unit };
  const body: Partial<Body> = {};
  const put = (joint: Joint, spot: Spot) => void (body[joint] = { x: (spot.x - hip.x) / unit, y: (spot.y - hip.y) / unit });
  for (const [joint, index] of Object.entries(PLACES) as [Joint, number][]) if (sure(index)) put(joint, at(index));
  const ears = { x: (at(7).x + at(8).x) / 2, y: (at(7).y + at(8).y) / 2 };
  if (sure(0)) put("head", ears);
  return { body, x: hip.x / aspect, y: hip.y, unit };
}

/** Duas partes de um membro que alcançam um ponto. `bend` diz para que lado a junta dobra. */
export function reach(from: Spot, to: Spot, [first, second]: readonly [number, number], bend: 1 | -1) {
  const far = Math.hypot(to.x - from.x, to.y - from.y) || 0.001;
  const long = Math.min(first + second - 0.002, Math.max(Math.abs(first - second) + 0.05, far));
  const way = { x: (to.x - from.x) / far, y: (to.y - from.y) / far };
  const along = (first ** 2 - second ** 2 + long ** 2) / (2 * long);
  const out = Math.sqrt(Math.max(0, first ** 2 - along ** 2)) * bend;
  return { joint: { x: from.x + way.x * along - way.y * out, y: from.y + way.y * along + way.x * out }, end: { x: from.x + way.x * long, y: from.y + way.y * long } };
}

export type Wish = {
  /** Em tempos, com fração. */
  beat: number;
  /** De 0 a 1. */
  energy: number;
  /** De 0 a 1, os braços no alto. */
  up: number;
  /** Para onde uma mão aponta, na medida do corpo. */
  hand?: Spot | null;
};

/** O corpo que dança sozinho: balança no tempo, segue a mão de quem guia e levanta os braços. */
export function dance({ beat, energy, up, hand }: Wish): Body {
  const turn = Math.sin(beat * Math.PI);
  const sway = turn * (0.07 + 0.2 * energy);
  const sink = (0.5 + 0.5 * Math.cos(beat * Math.PI * 2)) * (0.03 + 0.15 * energy) + 0.03 + energy * 0.06;
  const hip = { x: sway, y: sink };
  const lean = hand ? Math.max(-0.34, Math.min(0.34, hand.x * 0.2)) : 0;
  const chest = { x: sway * -0.25 + lean, y: hip.y - 1 + 0.02 * energy };
  const twist = Math.sin(beat * Math.PI + 0.7) * (0.03 + 0.1 * energy);
  const shoulders = [{ x: chest.x - 0.34, y: chest.y + twist }, { x: chest.x + 0.34, y: chest.y - twist }];
  const hips = [{ x: hip.x - 0.2, y: hip.y - turn * 0.05 * (0.4 + energy) }, { x: hip.x + 0.2, y: hip.y + turn * 0.05 * (0.4 + energy) }];
  const arms = shoulders.map((shoulder, side) => {
    const out = side ? 1 : -1;
    const swing = Math.sin(beat * Math.PI + (side ? 0 : 2.4));
    let aim = { x: shoulder.x + out * (0.36 + 0.34 * energy) + swing * 0.12, y: shoulder.y + 0.62 - energy * 0.55 - swing * (0.1 + 0.42 * energy) };
    if (hand) {
      // A mão do lado do ponto vai até ele; a outra responde espelhada, mais solta.
      const mine = hand.x * out >= 0 ? 1 : 0;
      const wanted = mine ? hand : { x: shoulder.x + out * (0.5 + 0.2 * swing), y: shoulder.y + (hand.y - shoulder.y) * -0.35 + 0.25 };
      const pull = mine ? 0.92 : 0.55;
      aim = { x: aim.x + (wanted.x - aim.x) * pull, y: aim.y + (wanted.y - aim.y) * pull };
    }
    const high = { x: shoulder.x + out * (0.3 + 0.08 * swing), y: shoulder.y - 1.06 };
    aim = { x: aim.x + (high.x - aim.x) * up, y: aim.y + (high.y - aim.y) * up };
    return reach(shoulder, aim, ARM, (aim.y < shoulder.y ? out : -out) as 1 | -1);
  });
  const step = Math.max(0, energy - 0.3) * 0.5;
  const legs = hips.map((from, side) => {
    const out = side ? 1 : -1;
    // O pé sai do chão no contratempo do próprio lado.
    const lift = Math.max(0, Math.sin(beat * Math.PI + (side ? Math.PI : 0))) * step;
    return reach(from, { x: out * (0.36 + 0.1 * energy) + lift * out * 0.4, y: FLOOR - lift }, LEG, -out as 1 | -1);
  });
  return {
    head: { x: chest.x + sway * 0.3 + lean * 0.3, y: chest.y - 0.5 + 0.03 * Math.cos(beat * Math.PI * 2) * energy },
    shoulderL: shoulders[0],
    shoulderR: shoulders[1],
    elbowL: arms[0].joint,
    elbowR: arms[1].joint,
    wristL: arms[0].end,
    wristR: arms[1].end,
    hipL: hips[0],
    hipR: hips[1],
    kneeL: legs[0].joint,
    kneeR: legs[1].joint,
    ankleL: legs[0].end,
    ankleR: legs[1].end,
  };
}

/** Completa o que a câmera não viu com o corpo que dança sozinho, preso nas juntas que ela viu. */
export function dress(seen: Partial<Body>, own: Body): Body {
  const chain: Partial<Record<Joint, Joint>> = { kneeL: "hipL", kneeR: "hipR", ankleL: "kneeL", ankleR: "kneeR", elbowL: "shoulderL", elbowR: "shoulderR", wristL: "elbowL", wristR: "elbowR", head: "shoulderL" };
  const out = {} as Body;
  for (const joint of ["shoulderL", "shoulderR", "hipL", "hipR", "head", "elbowL", "elbowR", "wristL", "wristR", "kneeL", "kneeR", "ankleL", "ankleR"] as const) {
    const base = chain[joint];
    out[joint] = seen[joint] ?? (base ? { x: out[base].x + own[joint].x - own[base].x, y: out[base].y + own[joint].y - own[base].y } : own[joint]);
  }
  return out;
}
