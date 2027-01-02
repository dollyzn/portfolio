import { farBetween, type Finger, type Spot } from "./share.ts";

const ring = (x: number, y: number, size: number, from: number, to: number, count: number): Spot[] => Array.from({ length: count + 1 }, (_, at) => ({ x: x + Math.cos(from + ((to - from) * at) / count) * size, y: y + Math.sin(from + ((to - from) * at) / count) * size }));
const TAU = Math.PI * 2;
/** O que a visita sabe desenhar, em alturas do vidro, a partir do meio do desenho. */
const SKETCHES: readonly (readonly Spot[][])[] = [
  // Um rosto contente.
  [ring(0, 0, 0.13, -Math.PI / 2, TAU - Math.PI / 2, 34), [{ x: -0.045, y: -0.04 }, { x: -0.045, y: -0.012 }], [{ x: 0.045, y: -0.04 }, { x: 0.045, y: -0.012 }], ring(0, 0.01, 0.07, Math.PI * 0.85, Math.PI * 0.15, 12)],
  // Um coração.
  [Array.from({ length: 41 }, (_, at) => ((at / 40) * TAU) + Math.PI).map((turn) => ({ x: 0.0078 * 16 * Math.sin(turn) ** 3, y: -0.0078 * (13 * Math.cos(turn) - 5 * Math.cos(2 * turn) - 2 * Math.cos(3 * turn) - Math.cos(4 * turn)) }))],
  // Uma estrela sem tirar o dedo.
  [Array.from({ length: 6 }, (_, at) => ({ x: 0.14 * Math.sin((at * 2 * TAU) / 5), y: -0.14 * Math.cos((at * 2 * TAU) / 5) }))],
];

/** O traço com passos iguais, para a mão andar no mesmo ritmo. */
function walk(stroke: readonly Spot[], step: number): Spot[] {
  const out = [stroke[0]];
  for (let at = 1; at < stroke.length; at++) {
    const [a, b] = [stroke[at - 1], stroke[at]];
    const many = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let part = 1; part <= many; part++) out.push({ x: a.x + ((b.x - a.x) * part) / many, y: a.y + ((b.y - a.y) * part) / many });
  }
  return out;
}

const PACE = 0.34;
const STEP = 0.008;

/**
 * A visita do outro lado, enquanto não chega ninguém: desenha alguma coisa, encosta o dedo e espera.
 * Se a pessoa desenha, a mão vai atrás do traço dela; se encosta, fica junto.
 */
export function createGuest(aspect: () => number, roll: () => number = Math.random) {
  let finger: Finger = { x: 0.5, y: 1.2, down: false, near: false };
  let plan: { spots: Spot[]; down: boolean }[] = [];
  let at = 0;
  let clock = 0;
  let wait = 0.5;
  let turn = 0;
  let act: "rest" | "draw" | "offer" | "follow" = "rest";
  /** O rastro da pessoa que a mão ainda vai percorrer. */
  let trail: { spot: Spot; at: number }[] = [];
  let quiet = 0;
  /** Há quanto tempo o dedo da pessoa está no vidro. */
  let held = 0;
  const mark = (spot: Spot) => ({ x: Math.min(0.94, Math.max(0.06, spot.x)), y: Math.min(0.94, Math.max(0.06, spot.y)) });
  const begin = () => {
    act = "draw";
    const wide = aspect();
    const size = Math.min(1, wide / 0.75);
    const center = { x: turn ? 0.3 + roll() * 0.4 : 0.5, y: 0.34 + (turn ? roll() * 0.14 : 0) };
    plan = SKETCHES[turn++ % SKETCHES.length].map((stroke) => ({ down: true, spots: walk(stroke.map(({ x, y }) => mark({ x: center.x + (x * size) / wide, y: center.y + y * size })), STEP / wide) }));
    at = 0;
  };
  const go = (to: Spot, seconds: number, speed: number) => {
    const far = farBetween(finger, to, aspect());
    const part = Math.min(1, (seconds * speed) / Math.max(1e-6, far));
    finger = { ...finger, x: finger.x + (to.x - finger.x) * part, y: finger.y + (to.y - finger.y) * part };
    return far <= seconds * speed + 1e-4;
  };
  return {
    /** O dedo da visita agora, já visto do lado de cá. */
    step(mine: Finger, together: boolean, seconds: number): Finger {
      clock += seconds;
      if (mine.down) {
        quiet = 0;
        held += seconds;
        if (!trail.length || farBetween(trail.at(-1)!.spot, mine, aspect()) > 0.01) trail.push({ spot: { x: mine.x, y: mine.y }, at: clock });
        if (trail.length > 400) trail.shift();
      } else {
        quiet += seconds;
        held = 0;
      }
      // Encontraram-se: a mão fica com a da pessoa, aonde ela for.
      if (together) {
        act = "follow";
        trail = [];
        const ease = 1 - Math.exp(-seconds * 14);
        return (finger = { x: finger.x + (mine.x - finger.x) * ease, y: finger.y + (mine.y - finger.y) * ease, down: true, near: true });
      }
      // Um traço, ou só um dedo parado à espera: a mão larga o que fazia e vai até lá.
      if ((trail.length > 6 || held > 1) && act !== "follow") {
        act = "follow";
        wait = 0;
      }
      if (act === "follow") {
        const next = trail.find((one) => clock - one.at < 30);
        if (next && clock - next.at > 0.55) {
          const arrived = go(next.spot, seconds, finger.down ? 0.9 : 1.8);
          finger = { ...finger, near: true, down: finger.down || arrived };
          if (arrived) trail.shift();
          // A pessoa parou com o dedo no vidro: a mão vem até ele.
          if (trail.length > 60) trail.splice(0, 20);
        } else if (!next && mine.down) {
          go(mine, seconds, 0.7);
          finger = { ...finger, near: true, down: true };
        } else if (!trail.length && quiet > 1.2) {
          finger = { ...finger, down: false };
          act = "rest";
          wait = 2.4;
        }
        return finger;
      }
      if (act === "rest") {
        wait -= seconds;
        finger = { ...finger, down: false, near: wait > 1 && finger.near };
        if (wait < 0) begin();
        return finger;
      }
      if (act === "draw") {
        const stroke = plan[0];
        if (!stroke) {
          act = "offer";
          wait = 9;
          return finger;
        }
        const arrived = go(stroke.spots[at], seconds, at ? PACE : 1.1);
        finger = { ...finger, near: true, down: at > 0 };
        if (arrived && ++at >= stroke.spots.length) {
          plan.shift();
          at = 0;
          finger = { ...finger, down: false };
        }
        return finger;
      }
      // Encosta o dedo embaixo do desenho e espera por outro.
      const arrived = go({ x: 0.5, y: 0.62 }, seconds, 0.6);
      wait -= seconds;
      finger = { ...finger, near: true, down: arrived };
      if (wait < 0) {
        act = "rest";
        wait = 3;
      }
      return finger;
    },
    get act() {
      return act;
    },
  };
}
