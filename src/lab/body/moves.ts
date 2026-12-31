import type { Body, Joint, Spot } from "./pose.ts";

/** Quanto cada junta conta no movimento do corpo. */
const WEIGHT: Partial<Record<Joint, number>> = { wristL: 0.2, wristR: 0.2, elbowL: 0.1, elbowR: 0.1, head: 0.14, shoulderL: 0.08, shoulderR: 0.08, hipL: 0.05, hipR: 0.05 };
/** A câmera treme mesmo com a pessoa parada: isto é tremor, e não dança. Em troncos por segundo. */
const TREMOR = 0.28;
/** Dançar com vontade. */
const FULL = 2.4;
/** Onde cada camada entra. Sai um pouco abaixo disso, para não piscar na beirada. */
const DOORS = [0.1, 0.27, 0.47, 0.68];
const SLACK = 0.07;
/** Quanto tempo os braços precisam ficar no alto, em segundos, para valer. */
const SURE = 0.22;

export type Strike = { /** -1 é a esquerda da tela; 1, a direita. */ side: number; /** De 0 a 1. */ loud: number; /** De 0, embaixo, a 1, no alto. */ height: number };

/** Um golpe é a mão rápida que freia: soa na freada, como quem bate em um tambor. */
export function createPeak(least: number) {
  let top = 0;
  let rest = 0;
  return (speed: number, seconds: number) => {
    rest -= seconds;
    if (speed > top) top = speed;
    if (top > least && speed < top * 0.55) {
      const loud = Math.min(1, top / (least * 2.4));
      top = speed;
      if (rest > 0) return 0;
      rest = 0.17;
      return loud;
    }
    top *= Math.exp(-seconds * 3);
    return 0;
  };
}

export function createMoves() {
  let energy = 0;
  let level = 0;
  let before: Partial<Body> | null = null;
  let last = 0;
  let held = 0;
  let raised = false;
  let wanted = false;
  const peaks = [createPeak(3.4), createPeak(3.4)];
  const pointed = createPeak(1.5);

  const feed = (raw: number, seconds: number) => {
    // Entra depressa e sai devagar: uma pausa entre dois passos não derruba a música.
    energy += (raw - energy) * (1 - Math.exp(-seconds * (raw > energy ? 3.2 : 0.75)));
    while (level < DOORS.length && energy > DOORS[level]) level++;
    while (level > 0 && energy < DOORS[level - 1] - SLACK) level--;
  };
  const lift = (high: boolean, seconds: number) => {
    held = high === raised ? 0 : held + seconds;
    if (held > SURE) [raised, held] = [high, 0];
  };
  return {
    get energy() {
      return energy;
    },
    /** De 0, só o clima, a 4, tudo. */
    get level() {
      return level;
    },
    get raised() {
      return raised || wanted;
    },
    /** Botão ou barra de espaço: os braços sobem sem precisar de câmera. */
    hold: (on: boolean) => void (wanted = on),
    /** Uma leitura da câmera. */
    see(body: Partial<Body>, at: number): Strike[] {
      const seconds = (at - last) / 1000;
      last = at;
      const then = before;
      before = body;
      if (!then || seconds <= 0 || seconds > 0.5) return [];
      let [sum, weight] = [0, 0];
      const speeds: Partial<Record<Joint, number>> = {};
      for (const [joint, part] of Object.entries(WEIGHT) as [Joint, number][]) {
        const [now, old] = [body[joint], then[joint]];
        if (!now || !old) continue;
        const speed = Math.hypot(now.x - old.x, now.y - old.y) / seconds;
        speeds[joint] = speed;
        sum += Math.min(8, speed) * part;
        weight += part;
      }
      feed(weight ? Math.min(1, Math.max(0, sum / weight - TREMOR) / (FULL - TREMOR)) : 0, seconds);
      const { head, wristL, wristR, shoulderL, shoulderR } = body;
      if (head && wristL && wristR) lift(raised ? wristL.y < (shoulderL?.y ?? head.y) - 0.1 && wristR.y < (shoulderR?.y ?? head.y) - 0.1 : wristL.y < head.y - 0.12 && wristR.y < head.y - 0.12, seconds);
      else lift(false, seconds);
      return (["wristL", "wristR"] as const).flatMap((joint, side) => {
        const [speed, spot] = [speeds[joint], body[joint]];
        const loud = speed === undefined || !spot ? 0 : peaks[side](speed, seconds);
        return loud ? [{ side: side ? 1 : -1, loud, height: heightOf(spot!) }] : [];
      });
    },
    /** Cursor, dedo ou celular: a velocidade já vem pronta, em telas por segundo. */
    push(speed: number, seconds: number, spot?: Spot, high = false): Strike[] {
      feed(Math.min(1, speed / 1.7), seconds);
      lift(high, seconds);
      const loud = pointed(speed, seconds);
      return loud ? [{ side: spot && spot.x < 0 ? -1 : 1, loud, height: spot ? heightOf(spot) : 0.5 }] : [];
    },
    /** A pessoa saiu da frente da câmera. */
    lose(seconds: number) {
      before = null;
      feed(0, seconds);
      lift(false, seconds);
    },
  };
}
export type Moves = ReturnType<typeof createMoves>;

/** Do joelho até a mão no alto. */
const heightOf = ({ y }: Spot) => Math.min(1, Math.max(0, (0.6 - y) / 2.6));
