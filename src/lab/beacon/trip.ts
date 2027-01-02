import { createChart, GUST, LEG, legOf, LONG, NIGHT, SIDE, windOf, fogAt, type Beast, type Chart, type Rock, type Spot } from "./chart.ts";

/** A viagem do barco, sem tela nem rede. Quem conduz faz esta conta; quem ilumina só recebe o resultado. */
export type Helm = { /** De -1, esquerda, a 1, direita. */ turn: number; /** Com a vela baixa o barco para, e o vento não o leva. */ sail: boolean };
export type Bump = Spot & { rock: number; beast: Beast | null; at: number };
export type Trip = ReturnType<typeof createTrip>;
export type TripEvent = { kind: "bump"; bump: Bump; side: number } | { kind: "leg"; leg: number } | { kind: "gust"; to: -1 | 1; held: boolean } | { kind: "home" } | { kind: "dawn" };

export const CRUISE = 3.2;
/** Em radianos por segundo. */
const TURN = 0.6;
export const HULL = 1.5;
const DAZE = 2.2;
/** O rastro guardado para o fim: um ponto a cada tanto, em segundos. */
export const TRACE = 1.5;
/** Quantos cabem no barco. */
export const CREW = 7;
/** Cada bicho a bordo pesa um pouco: quem só vai batendo não chega a tempo. */
const WEIGHT = 0.06;

export function createTrip(seed: number, onEvent: (event: TripEvent) => void = () => {}, from?: { time: number; x: number; y: number; h: number; woken: number[]; crew: Beast[] }) {
  const chart: Chart = createChart(seed);
  const boat = { x: from?.x ?? chart.way[0], y: from?.y ?? 2, h: from?.h ?? 0, v: 0, /** O empurrão de lado, do vento e das batidas. */ dx: 0, dy: 0, spin: 0, dazed: 0 };
  let time = from?.time ?? 0;
  let over: "home" | "dawn" | null = null;
  let leg = legOf(boat.y);
  let blown = -1;
  const crew: Beast[] = from?.crew.slice() ?? [];
  const woken = new Set<number>(from?.woken);
  const bumps: Bump[] = [];
  const route: Spot[] = [{ x: boat.x, y: boat.y }];
  let traced = time;

  return {
    chart,
    boat,
    crew,
    bumps,
    route,
    woken,
    get time() {
      return time;
    },
    get over() {
      return over;
    },
    get leg() {
      return leg;
    },
    step(seconds: number, { turn, sail }: Helm) {
      if (over) return;
      time += seconds;
      const { now } = windOf(chart, time);
      boat.dazed = Math.max(0, boat.dazed - seconds);
      boat.v += ((sail && !boat.dazed ? CRUISE * (1 - crew.length * WEIGHT) : 0) - boat.v) * (1 - Math.exp(-seconds / (sail ? 1.3 : 0.9)));
      // Quase parado, o leme ainda responde um pouco: ninguém fica preso olhando para uma pedra.
      boat.h += Math.max(-1, Math.min(1, turn)) * TURN * seconds * Math.min(1, 0.55 + (Math.abs(boat.v) / CRUISE) * 0.45) + boat.spin * seconds;
      const fade = Math.exp(-seconds / 0.8);
      boat.dx *= fade;
      boat.dy *= fade;
      boat.spin *= Math.exp(-seconds / 0.7);
      if (now) {
        const much = sail ? 1 : 0.1;
        boat.dx += now.to * 7.5 * much * seconds;
        boat.spin += now.to * 0.55 * much * seconds;
        if (now.at !== blown) {
          blown = now.at;
          onEvent({ kind: "gust", to: now.to, held: !sail });
        }
      }
      let [flowX, flowY] = [0, 0];
      for (const { x, y, r, push } of chart.currents) {
        const much = Math.max(0, 1 - Math.hypot(boat.x - x, boat.y - y) / r);
        flowX += push.x * Math.min(1, much * 2);
        flowY += push.y * Math.min(1, much * 2);
      }
      // A beira do mundo devolve o barco, sem parede.
      const edge = Math.abs(boat.x) - SIDE;
      if (edge > 0) flowX -= Math.sign(boat.x) * edge * 0.8;
      if (boat.y < 0) flowY += -boat.y * 0.8;
      boat.x += (Math.sin(boat.h) * boat.v + boat.dx + flowX) * seconds;
      boat.y += (Math.cos(boat.h) * boat.v + boat.dy + flowY) * seconds;
      const hit = chart.rocks.find((rock) => Math.hypot(rock.x - boat.x, rock.y - boat.y) < rock.r + HULL);
      if (hit) bounce(hit);
      if (time - traced >= TRACE) {
        traced = time;
        route.push({ x: boat.x, y: boat.y });
      }
      if (legOf(boat.y) > leg) {
        leg = legOf(boat.y);
        onEvent({ kind: "leg", leg });
      }
      if (boat.y > LONG - 9) end("home");
      else if (time >= NIGHT) end("dawn");
    },
  };
  function bounce(rock: Rock) {
    const away = Math.atan2(boat.x - rock.x, boat.y - rock.y);
    boat.x = rock.x + Math.sin(away) * (rock.r + HULL + 0.05);
    boat.y = rock.y + Math.cos(away) * (rock.r + HULL + 0.05);
    boat.dx = Math.sin(away) * 8;
    boat.dy = Math.cos(away) * 8;
    const side = Math.sign(Math.sin(boat.h - away)) || 1;
    // Encostar de raspão não é batida: só a de verdade acorda alguém.
    if (boat.dazed) return;
    boat.v = 0;
    boat.spin = side * -0.9;
    boat.dazed = DAZE;
    const beast = woken.has(rock.id) || crew.length >= CREW ? null : rock.beast;
    woken.add(rock.id);
    if (beast) crew.push(beast);
    const bump = { x: boat.x, y: boat.y, rock: rock.id, beast, at: time };
    bumps.push(bump);
    onEvent({ kind: "bump", bump, side });
  }
  function end(how: "home" | "dawn") {
    over = how;
    route.push({ x: boat.x, y: boat.y });
    onEvent({ kind: how });
  }
}

/** A luz do farol: um círculo no mar, com peso, que persegue o dedo. */
export const LAMPS = ["white", "green", "red"] as const;
export type Lamp = (typeof LAMPS)[number];
export type Light = Spot & { lamp: Lamp; on: boolean };
export const GLOW = 17;
const SWING = 62;
export function steer(light: Light, to: Spot, seconds: number) {
  const [dx, dy] = [to.x - light.x, to.y - light.y];
  const far = Math.hypot(dx, dy);
  const move = Math.min(far, Math.min(SWING, far * 5) * seconds);
  if (far > 0.01) {
    light.x += (dx / far) * move;
    light.y += (dy / far) * move;
  }
}
/** Quanto um ponto do mar recebe de luz. A neblina encolhe o círculo. */
export function litBy(chart: Chart, { x, y, on }: Light, at: Spot) {
  if (!on) return 0;
  const reach = GLOW * (1 - fogAt(chart, { x, y }) * 0.35);
  return Math.max(0, Math.min(1, (1 - Math.hypot(at.x - x, at.y - y) / reach) * 2.6));
}
export { GUST, LEG, NIGHT };
