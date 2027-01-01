import { bodyOf, follow, type Body } from "./koi.ts";
import { createLedger } from "./ledger.ts";
import { contains, createShoal, SHOAL, swim, type Fish, type Point, type Rect } from "./pond.ts";
import { angleIn, facing, headingOf, mirror, openingOf, pointOf, seamFrom, SIDES, spotOf, type Seam, type Side, type Size } from "./seam.ts";

/**
 * O lago de um aparelho ligado a outro. Cada um cuida só dos seus peixes, e pela rede
 * passam apenas os que atravessam, as ondas perto da costura e onde ela fica. Aqui não há
 * desenho nem rede: os testes rodam dois destes com uma conexão ruim de mentira.
 */
export type Mail =
  | ({ t: "size" } & Size)
  | ({ t: "seam"; turn: number; placed: boolean } & Seam)
  | { t: "pass"; id: number; hop: number; along: number; heading: number; speed: number; hurry: number; phase: number; at: number }
  | { t: "took"; id: number; hop: number }
  | { t: "swipe"; way: Way; side: Side; along: number; at: number }
  | { t: "wave"; along: number; out: number; force: number; at: number }
  | { t: "lure"; along: number };
type Way = "in" | "out";
export type Swimmer = Fish & { id: number; body: Body };
export type Wave = Point & { since: number; force: number };
/** Quantos peixes estão aqui, a caminho e lá, e onde as telas se encostam. */
export type Count = { here: number; passing: number; there: number; seam: Seam; opening: [number, number]; placed: boolean };

const FAR = 5000;
const number = (value: unknown, most = FAR): value is number => typeof value === "number" && Math.abs(value) <= most;
const side = (value: unknown): value is Side => SIDES.includes(value as Side);
const whole = (value: unknown, most: number): value is number => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) < most;

/** O que chega do outro aparelho só entra se fizer sentido para um lago. */
export function readMail(value: unknown): Mail | null {
  const said = (typeof value === "object" && value ? value : {}) as Record<string, unknown>;
  const { t, width, height, mine, theirs, shift, turn, placed, id, hop, along, heading, speed, hurry, phase, at, way, out, force } = said;
  const when = number(at, Number.MAX_SAFE_INTEGER);
  switch (t) {
    case "size":
      return number(width, 9000) && number(height, 9000) && width >= 100 && height >= 100 ? { t, width, height } : null;
    case "seam":
      return side(mine) && side(theirs) && number(shift) && whole(turn, 1e6) && typeof placed === "boolean" ? { t, mine, theirs, shift, turn, placed } : null;
    case "pass":
      return whole(id, SHOAL) && whole(hop, 1e9) && number(along) && number(heading, 4) && number(speed, 800) && speed >= 0 && number(hurry, 10) && number(phase, 1e6) && when ? { t, id, hop, along, heading, speed, hurry, phase, at: at as number } : null;
    case "took":
      return whole(id, SHOAL) && whole(hop, 1e9) ? { t, id, hop } : null;
    case "swipe":
      return (way === "in" || way === "out") && side(said.side) && number(along) && when ? { t, way, side: said.side, along, at: at as number } : null;
    case "wave":
      return number(along) && number(out) && number(force, 3) && when ? { t, along, out, force, at: at as number } : null;
    case "lure":
      return number(along) ? { t, along } : null;
    default:
      return null;
  }
}

/** Depois da boca da costura, a faixa onde fica o destino de quem vai atravessar. */
const STRIP = 50;
/** Ondas mais longe que isto da costura não chegam do outro lado. */
const REACH = 420;
const PLIP = 26;
const WAVES = 14;
/** Uma onda vive isto, em milissegundos. */
const LIFE = 5000;
/** O dedo que sai de uma tela tem este tempo para entrar na outra. */
const SWIPE = 2500;
/** Passado isto, o dedo que só saiu basta: a outra tela pode não ter toque. */
const LONELY = 1400;
/** O corpo inteiro, com o rabo, já saiu da tela. */
const TAIL = 150;

type Options = {
  /** Quem está há mais tempo na sala começa com todos os peixes. */
  first: boolean;
  size: Size;
  /** Onde os peixes já estavam nadando. */
  shoal?: Fish[];
  still?: boolean;
  /** Recado certo, recado ligeiro, relógio comum e se o outro está ouvindo. */
  send(mail: Mail): void;
  cast(mail: Mail): void;
  now(): number;
  up(): boolean;
  random?: () => number;
};

export function createTwin({ first, size, shoal = [], still = false, send, cast, now, up, random = Math.random }: Options) {
  const ids = Array.from({ length: SHOAL }, (_, id) => id);
  const ledger = createLedger(ids, first);
  let here = size;
  let there: Size = size;
  let seam = facing(first ? "right" : "left");
  let turn = 0;
  let placed = false;
  const food: Point[] = [];
  let waves: Wave[] = [];
  let marks: { mine?: Extract<Mail, { t: "swipe" }>; theirs?: Extract<Mail, { t: "swipe" }> } = {};
  /** Só o desenho de quem já foi: o resto do corpo ainda está saindo. */
  let ghosts: Swimmer[] = [];
  const view = (): Rect => ({ x: 0, y: 0, ...here });
  const swimmer = (fish: Fish, id: number): Swimmer => ({ ...fish, id, body: bodyOf(fish) });
  const fill = () => {
    const made = createShoal([view()], random, SHOAL);
    return ids.map((id) => swimmer(shoal[id] && contains(view(), shoal[id]) ? shoal[id] : made[id], id));
  };
  const mine: Swimmer[] = first ? fill() : [];
  const hooks = { cross: (() => {}) as (into: boolean) => void };

  const opening = () => openingOf(seam, here, there);
  const inside = (along: number, pad = 0) => {
    const [low, high] = opening();
    const most = Math.max(0, (high - low) / 2 - pad);
    const middle = (low + high) / 2;
    return Math.max(middle - most, Math.min(middle + most, along));
  };
  /** A faixa logo depois da costura, para onde vão os que querem atravessar. */
  const strip = (): Rect => {
    const [low, high] = opening();
    const [a, b] = [pointOf(seam.mine, here, { along: low, out: 6 }), pointOf(seam.mine, here, { along: high, out: 6 + STRIP })];
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
  };
  const rects = () => (up() ? [view(), strip()] : [view()]);

  /** Os mais próximos da costura vão para o outro lado. */
  const call = (many: number, along: number) => {
    const door = pointOf(seam.mine, here, { along: inside(along, 20), out: 6 + STRIP / 2 });
    const near = [...mine].sort((a, b) => Math.hypot(a.x - door.x, a.y - door.y) - Math.hypot(b.x - door.x, b.y - door.y));
    for (const fish of near.slice(0, many)) Object.assign(fish, { goal: door, hurry: 2.5 });
  };
  let called = false;

  const settle = (next: Seam, isPlaced: boolean) => {
    seam = next;
    placed = isPlaced;
    turn++;
    send({ t: "seam", ...mirror(next), turn, placed });
  };
  const wave = (point: Point, force: number) => {
    waves = [...waves, { ...point, since: now(), force: still ? force * 0.4 : force }].slice(-WAVES);
    const { along, out } = spotOf(seam.mine, here, point);
    // Quem recebe vê a onda nascer do lado de fora da sua tela, e a frente dela entra na hora certa.
    if (up() && out > -REACH) cast({ t: "wave", along, out, force, at: now() });
  };
  const match = () => {
    const [mineMark, theirMark] = [marks.mine, marks.theirs];
    if (!mineMark || !theirMark || mineMark.way === theirMark.way || Math.abs(mineMark.at - theirMark.at) > SWIPE) return;
    marks = {};
    // Um só decide, para os dois não decidirem diferente.
    if (first) settle(seamFrom(mineMark.side, mineMark.along, theirMark.side, theirMark.along, here, there), true);
  };
  const enter = (id: number, along: number, heading: number, { speed, hurry, phase }: { speed: number; hurry: number; phase: number }, ahead: number) => {
    const angle = angleIn(seam.mine, heading);
    const door = pointOf(seam.mine, here, { along: inside(along, 8), out: -1 });
    const at = { x: door.x + Math.cos(angle) * ahead, y: door.y + Math.sin(angle) * ahead };
    const depth = Math.min(260, (seam.mine === "left" || seam.mine === "right" ? here.width : here.height) * 0.5);
    const goal = { x: Math.max(30, Math.min(here.width - 30, door.x + Math.cos(angle) * depth)), y: Math.max(30, Math.min(here.height - 30, door.y + Math.sin(angle) * depth)) };
    const fish = swimmer({ ...at, angle, speed, goal, hurry }, id);
    fish.body.phase = phase;
    mine.push(fish);
  };

  return {
    hooks,
    get fish() {
      return [...mine, ...ghosts];
    },
    get own() {
      return mine;
    },
    get food() {
      return food;
    },
    get waves() {
      return waves;
    },
    /** Apresenta a tela ao outro aparelho. */
    greet() {
      send({ t: "size", ...here });
      if (first) settle(seam, placed);
    },
    resize(next: Size) {
      if (next.width === here.width && next.height === here.height) return;
      here = next;
      for (const fish of mine) Object.assign(fish, { x: Math.min(fish.x, next.width - 20), y: Math.min(fish.y, next.height - 20) });
      send({ t: "size", ...here });
    },
    /** A outra tela está deste lado. */
    place: (mySide: Side) => settle(facing(mySide), true),
    /** O dedo saiu ou entrou por um lado desta tela. */
    swipe(way: Way, from: Side, point: Point) {
      const mark = { t: "swipe", way, side: from, along: spotOf(from, here, point).along, at: now() } as const;
      marks.mine = mark;
      send(mark);
      match();
    },
    stir: (point: Point, force: number) => wave(point, force),
    feed(point: Point) {
      wave(point, 1);
      if (food.length < PLIP) food.push(point);
      // Os do outro lado também sentem o cheiro.
      if (up()) cast({ t: "lure", along: inside(spotOf(seam.mine, here, point).along, 30) });
    },
    hear(mail: Mail) {
      switch (mail.t) {
        case "size":
          there = { width: mail.width, height: mail.height };
          break;
        case "seam":
          // Se os dois escolheram ao mesmo tempo, vale a escolha do mais antigo na sala.
          if (mail.turn < turn || (mail.turn === turn && first)) break;
          seam = { mine: mail.mine, theirs: mail.theirs, shift: mail.shift };
          [turn, placed] = [mail.turn, mail.placed];
          break;
        case "pass": {
          if (ledger.arrive(mail.id, mail.hop)) {
            ghosts = ghosts.filter(({ id }) => id !== mail.id);
            // O que ele nadou enquanto o recado viajava.
            enter(mail.id, seam.shift - mail.along, mail.heading, mail, Math.max(0, Math.min(0.6, (now() - mail.at) / 1000)) * mail.speed);
            hooks.cross(true);
          }
          send({ t: "took", id: mail.id, hop: mail.hop });
          break;
        }
        case "took":
          ledger.took(mail.id, mail.hop);
          break;
        case "swipe":
          marks.theirs = mail;
          match();
          break;
        case "wave":
          waves = [...waves, { ...pointOf(seam.mine, here, { along: seam.shift - mail.along, out: -mail.out }), since: mail.at, force: still ? mail.force * 0.4 : mail.force }].slice(-WAVES);
          break;
        case "lure":
          call(3, seam.shift - mail.along);
      }
    },
    /** O outro saiu de vez: os peixes voltam pela costura, um atrás do outro. */
    part() {
      ghosts = [];
      const [low, high] = opening();
      ledger.reclaim().forEach((id, at) => {
        enter(id, low + (high - low) * random(), (random() - 0.5) * 0.6, { speed: 90, hurry: 1, phase: random() * 6 }, -30 - at * 45);
      });
    },
    step(seconds: number) {
      const at = now();
      waves = waves.filter(({ since }) => at - since < LIFE && at >= since - 400);
      if (marks.mine?.way === "out" && at - marks.mine.at > LONELY) {
        const { side: from } = marks.mine;
        marks = {};
        settle(facing(from), true);
      }
      const pace = still ? seconds * 0.45 : seconds;
      const open = up();
      // A tela que chega está vazia: alguns vão conhecer na hora.
      if (open && first && !called) {
        called = true;
        call(5, 0);
      }
      for (let rest = pace; rest > 0; rest -= 0.05) {
        const part = Math.min(0.05, rest);
        swim(mine, rects(), food, part, random);
        for (const ghost of ghosts) {
          ghost.x += Math.cos(ghost.angle) * ghost.speed * part;
          ghost.y += Math.sin(ghost.angle) * ghost.speed * part;
        }
      }
      const [low, high] = opening();
      for (const fish of open ? [...mine] : []) {
        const { along, out } = spotOf(seam.mine, here, fish);
        const heading = headingOf(seam.mine, fish.angle);
        if (out < 0 || out > 120 || along < low || along > high || Math.abs(heading) > 1.5) continue;
        const hop = ledger.pass(fish.id);
        if (hop === null) continue;
        mine.splice(mine.indexOf(fish), 1);
        ghosts.push(fish);
        send({ t: "pass", id: fish.id, hop, along, heading, speed: fish.speed, hurry: fish.hurry, phase: fish.body.phase, at });
        hooks.cross(false);
      }
      ghosts = ghosts.filter((fish) => spotOf(seam.mine, here, fish).out < TAIL);
      for (const fish of [...mine, ...ghosts]) follow(fish.body, fish, fish.id, pace);
    },
    get count(): Count {
      return { here: ledger.held("mine").length, passing: ledger.held("leaving").length, there: ledger.held("theirs").length, seam, opening: opening(), placed };
    },
  };
}
export type Twin = ReturnType<typeof createTwin>;
