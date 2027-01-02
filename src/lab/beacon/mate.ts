import { fogAt, LONG, midOf, windOf, type Chart, type Rock, type Shape, type Spot } from "./chart.ts";
import { CRUISE, GLOW, HULL, litBy, type Helm, type Lamp, type Light } from "./trip.ts";

/**
 * Quem joga com a pessoa que está sozinha. Os dois só usam o que uma pessoa no lugar deles veria:
 * o faroleiro não sabe onde o barco está sem iluminá-lo ou ver o lampião, e quem conduz não conhece o mapa.
 */
export type Word =
  | { say: "wind"; to: -1 | 1 }
  | { say: "lost" }
  | { say: "here" }
  | { say: "rock"; shape: Shape; side: -1 | 1 }
  | { say: "dark" }
  | { say: "stop" }
  | { say: "hold" };
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const turned = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** O faroleiro. `seen` é o barco quando a luz pega nele ou quando o lampião pisca; senão, vazio. */
export function createKeeper(chart: Chart) {
  let guess = { x: chart.way[0], y: 2 };
  let trust = 1;
  let told = -Infinity;
  let asked = -Infinity;
  let spun = 0;
  return {
    get guess() {
      return guess;
    },
    step(seconds: number, time: number, seen: Spot | null): { to: Spot; lamp: Lamp; word: Word | null } {
      const { now, soon, left } = windOf(chart, time);
      const blow = now ?? (soon && left < 3.4 ? soon : null);
      let word: Word | null = null;
      if (seen) {
        guess = { ...seen };
        trust = 1;
      } else {
        // Sem ver, ele supõe que o barco seguiu a luz pelo canal.
        trust = Math.max(0, trust - seconds / 9);
        if (!blow) guess.y = Math.min(LONG, guess.y + CRUISE * 0.55 * seconds * trust);
        guess.x += (midOf(chart.way, guess.y) - guess.x) * Math.min(1, seconds * 0.5);
      }
      if (soon && soon.at !== told) {
        told = soon.at;
        word = { say: "wind", to: soon.to };
      }
      if (blow) return { to: guess, lamp: "red", word };
      if (trust < 0.25) {
        // Perdeu de vista: procura em círculos que crescem, e pede um sinal.
        spun += seconds;
        if (time - asked > 9) {
          asked = time;
          word ??= { say: "lost" };
        }
        const wide = 6 + Math.min(26, spun * 2.4);
        return { to: { x: guess.x + Math.cos(spun * 1.5) * wide, y: guess.y + Math.sin(spun * 1.5) * wide * 0.8 }, lamp: "white", word };
      }
      spun = 0;
      // A beira da luz fica no barco, e o centro, no caminho: assim os dois se enxergam.
      const ahead = GLOW * (1 - fogAt(chart, guess) * 0.35) * 0.72;
      const y = Math.min(LONG, guess.y + ahead);
      return { to: { x: midOf(chart.way, y), y }, lamp: "green", word };
    },
  };
}

/** Quem conduz. Recebe a luz como ela aparece no mar, e as pedras que ela ou a espuma mostram. */
export function createSkipper(chart: Chart) {
  let dark = 0;
  let flashed = -Infinity;
  let spoke = -Infinity;
  const named = new Set<number>();
  let held = false;
  return {
    step(seconds: number, time: number, boat: Spot & { h: number }, light: Light): { helm: Helm; flash: boolean; word: Word | null } {
      const [dx, dy] = [light.x - boat.x, light.y - boat.y];
      const far = Math.hypot(dx, dy);
      const bearing = turned(Math.atan2(dx, dy) - boat.h);
      // Atrás do barco a luz não se vê, e longe demais ela é só um clarão.
      const visible = light.on && far < 62 && (Math.abs(bearing) < 1.25 || far < GLOW);
      dark = visible ? 0 : dark + seconds;
      let word: Word | null = null;
      let flash = false;
      const say = (next: Word, gap = 7) => {
        if (time - spoke < gap) return;
        spoke = time;
        word = next;
      };
      if (light.on && light.lamp === "red" && far < GLOW * 1.3) {
        if (!held) say({ say: "stop" }, 2);
        held = true;
        return { helm: { turn: 0, sail: false }, flash, word };
      }
      held = false;
      if (dark > 2.2) {
        if (time - flashed > 5) {
          [flashed, flash] = [time, true];
          say({ say: "dark" }, 4);
        }
        return { helm: { turn: 0, sail: false }, flash, word };
      }
      const seen = chart.rocks.filter((rock) => {
        const away = Math.hypot(rock.x - boat.x, rock.y - boat.y) - rock.r;
        return away < 7 || (away < 60 && litBy(chart, light, rock) > 0.15);
      });
      // Longe da luz, avisa onde está, com a silhueta que vê.
      const mark = seen.find((rock) => !named.has(rock.id) && Math.hypot(rock.x - boat.x, rock.y - boat.y) < 24);
      if (mark) {
        const side = turned(Math.atan2(mark.x - boat.x, mark.y - boat.y) - boat.h) < 0 ? -1 : 1;
        const before = spoke;
        say({ say: "rock", shape: mark.shape, side }, 8);
        if (spoke !== before) named.add(mark.id);
      }
      const course = steerClear(boat, Math.atan2(dx, dy), seen);
      const turn = clamp(turned(course - boat.h) * 2.2, -1, 1);
      // Já dentro da luz branca ou verde, espera ela andar.
      return { helm: { turn, sail: far > (light.lamp === "green" ? 5 : 8) && Math.abs(turned(course - boat.h)) < 1.5 }, flash, word };
    },
  };
}

/** Desvia do que se vê: escolhe o rumo livre mais perto do que se quer. */
function steerClear(boat: Spot, want: number, rocks: readonly Rock[]) {
  let [best, cost] = [want, Infinity];
  for (let at = -12; at <= 12; at++) {
    const course = want + at * 0.11;
    let price = Math.abs(at) * 0.11;
    for (const rock of rocks) {
      const [dx, dy] = [rock.x - boat.x, rock.y - boat.y];
      const along = dx * Math.sin(course) + dy * Math.cos(course);
      if (along < -rock.r || along > 26) continue;
      const aside = Math.abs(dx * Math.cos(course) - dy * Math.sin(course)) - rock.r - HULL;
      if (aside < 1.4) price += (1.4 - aside) * (26 - Math.max(0, along)) * 0.16;
    }
    if (price < cost) [best, cost] = [course, price];
  }
  return best;
}
