/**
 * O que acontece no museu, sem desenho nenhum. A parede tem 3000 por 1000. A regra de
 * tudo que é vivo aqui: só se mexe onde a luz não está.
 */
export const WALL = { width: 3000, height: 1000, floor: 850 };
export type Point = { x: number; y: number };
export type Beam = Point & { on: boolean };
/** O raio do círculo de luz. */
export const REACH = 170;

export type WorkId = "sitter" | "moons" | "grapes" | "sea" | "empty" | "sparks";
/** Os quadros: o centro e o tamanho da tela pintada, sem a moldura. */
export const WORKS: Record<WorkId, Point & { width: number; height: number }> = {
  sitter: { x: 300, y: 410, width: 300, height: 400 },
  moons: { x: 800, y: 350, width: 480, height: 300 },
  grapes: { x: 1260, y: 440, width: 270, height: 270 },
  sea: { x: 1760, y: 400, width: 560, height: 380 },
  empty: { x: 2265, y: 420, width: 270, height: 340 },
  sparks: { x: 2690, y: 400, width: 340, height: 400 },
};

/** Onde o pássaro pousa: em cima das molduras, no banco, no chão. `way` é para onde ele olha. */
const PERCHES: (Point & { way: 1 | -1 })[] = [
  { x: 1260, y: 262, way: -1 },
  { x: 1000, y: 744, way: 1 },
  { x: 620, y: 156, way: 1 },
  { x: 2010, y: 868, way: -1 },
  { x: 2560, y: 156, way: 1 },
  { x: 330, y: 166, way: 1 },
  { x: 1560, y: 166, way: -1 },
  { x: 1480, y: 872, way: 1 },
];
export const HOME = { x: WORKS.empty.x, y: WORKS.empty.y + 120 };

export const FINDS = ["bird", "grapes", "lamp", "stars", "whale", "home"] as const;
export type FindId = (typeof FINDS)[number];
export type Pose = "stand" | "back" | "peck" | "fly" | "look";
const IDLE: Pose[] = ["stand", "back", "peck", "look"];
export const GRAPES = 9;
export const STARS = 14;

/** Escuro o bastante para o pássaro se mexer, em segundos. */
const BRAVE = 1.1;
/** Uma uva leva isto no escuro. */
const BITE = 3.2;
/** Quantas vezes ele é pego antes de desistir e virar quadro. */
const CAUGHT = 3;
const FLIGHT = 620;

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** As estrelas da tela que guarda luz, dentro do quadro `sparks`. */
export const starAt = (index: number): Point => {
  const { x, y, width, height } = WORKS.sparks;
  const angle = index * 2.39996;
  const out = Math.sqrt((index + 0.6) / STARS);
  return { x: x + Math.cos(angle) * out * width * 0.4, y: y + Math.sin(angle) * out * height * 0.4 };
};

export type Happening = { what: "found"; id: FindId } | { what: "hop" | "land" | "bite"; x: number };

export function createMuseum({ random = Math.random }: { random?: () => number } = {}) {
  const found = new Set<FindId>();
  const bird = { ...PERCHES[0], pose: "stand" as Pose, home: false, lit: false, goal: null as (Point & { way: 1 | -1 }) | null, dark: 0, seen: 0, caught: 0, still: 0, next: 1 };
  const stars = Array.from({ length: STARS }, () => 0);
  let grapes = GRAPES;
  let hunger = 0;
  let missing = false;
  let charged = false;
  const waits = { lamp: 0, whale: 0, grapes: 0 };
  let queue: Happening[] = [];
  const find = (id: FindId) => {
    if (found.has(id)) return;
    found.add(id);
    queue.push({ what: "found", id });
  };
  const choose = () => {
    // Ele não vai para perto da luz, nem volta para onde estava.
    const list = PERCHES.filter((perch) => far(perch, bird) > 120);
    return list[Math.floor(random() * list.length)];
  };

  return {
    found,
    bird,
    stars,
    get grapes() {
      return grapes;
    },
    /** O farol do quadro das luas acende quando ninguém olha direto para ele. */
    get lamp() {
      return waits.lamp;
    },
    step(seconds: number, beam: Beam): Happening[] {
      queue = [];
      const from = (point: Point) => (beam.on ? far(beam, point) : Infinity);
      const lit = (point: Point, reach = REACH) => from(point) < reach;
      const body = { x: bird.x, y: bird.y - 45 };
      bird.lit = lit(body, REACH * 1.12);

      if (bird.lit) {
        // Pego no meio do voo, ele fica parado no ar, fingindo que é de bronze.
        bird.dark = bird.next = 0;
        bird.seen += seconds;
        if (bird.seen > 0.35 && bird.still !== 1) {
          bird.still = 1;
          bird.caught++;
          find("bird");
          if (bird.home) find("home");
        }
      } else if (!bird.home) {
        bird.dark += seconds;
        bird.seen = 0;
        if (bird.goal) {
          const left = far(bird, bird.goal);
          const move = Math.min(left, FLIGHT * seconds);
          bird.pose = "fly";
          if (left > 1) Object.assign(bird, { x: bird.x + ((bird.goal.x - bird.x) / left) * move, y: bird.y + ((bird.goal.y - bird.y) / left) * move, way: bird.goal.x > bird.x ? 1 : -1 });
          if (left - move < 1) {
            bird.home = bird.goal.x === HOME.x && bird.goal.y === HOME.y;
            Object.assign(bird, { ...bird.goal, goal: null, pose: bird.home ? "look" : "stand", next: bird.dark + 1 + random() * 2, still: 0 });
            queue.push({ what: "land", x: bird.x });
          }
        } else if (bird.dark > BRAVE && bird.dark > bird.next) {
          if (bird.still || random() < 0.3) {
            bird.goal = bird.caught >= CAUGHT && found.size >= 3 ? { ...HOME, way: -1 } : choose();
            queue.push({ what: "hop", x: bird.x });
          } else {
            bird.pose = IDLE[Math.floor(random() * IDLE.length)];
            bird.next = bird.dark + 0.7 + random() * 1.6;
            queue.push({ what: "hop", x: bird.x });
          }
        }
      }

      // As uvas somem uma a uma, só no escuro.
      const fruit = WORKS.grapes;
      if (from(fruit) > REACH * 1.5) {
        waits.grapes = 0;
        hunger += seconds;
        if (hunger > BITE && grapes > 1) {
          hunger = 0;
          grapes--;
          missing = true;
          queue.push({ what: "bite", x: fruit.x });
        }
      } else {
        hunger = 0;
        if (missing && lit(fruit, REACH * 0.8) && (waits.grapes += seconds) > 0.6) find("grapes");
      }

      // As estrelas guardam a luz e devolvem devagar.
      for (let at = 0; at < STARS; at++) {
        const near = lit(starAt(at), REACH * 0.9);
        stars[at] = near ? Math.min(1, stars[at] + seconds * 1.4) : stars[at] * Math.exp(-seconds * 0.11);
      }
      if (stars.filter((charge) => charge > 0.8).length >= STARS * 0.6) charged = true;
      if (charged && from(WORKS.sparks) > REACH * 1.5) find("stars");

      const house = { x: WORKS.moons.x + 150, y: WORKS.moons.y + 10 };
      const close = from(house);
      waits.lamp = close > REACH * 1.05 ? Math.min(1, waits.lamp + seconds * 0.6) : Math.max(0, waits.lamp - seconds * 6);
      if (waits.lamp > 0.9 && close < REACH * 2.6) find("lamp");

      // A baleia está embaixo da tinta: só aparece com a luz de raspão.
      const whale = { x: WORKS.sea.x + 20, y: WORKS.sea.y + 75 };
      waits.whale = from(whale) > REACH * 0.62 && from(whale) < REACH * 1.15 ? waits.whale + seconds : 0;
      if (waits.whale > 0.9) find("whale");
      return queue;
    },
  };
}
export type Museum = ReturnType<typeof createMuseum>;
