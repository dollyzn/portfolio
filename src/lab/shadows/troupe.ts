import { AT_EASE, BODY, FLIES, type Act } from "./beasts.ts";
import type { Beast } from "./hands.ts";

/**
 * A trupe: os bichos depois que a mão os solta. Aqui não há tela nem câmera, só medidas na
 * escala dos bichos, com o chão em zero e a altura para cima.
 */
export type Mood = "fall" | "idle" | "walk" | "greet" | "chase" | "flee" | "hide" | "eat" | "sleep" | "shelter" | "perch" | "fly" | "land" | "pet" | "act" | "leave";
export type Actor = {
  id: number;
  beast: Beast;
  x: number;
  y: number;
  face: 1 | -1;
  mood: Mood;
  /** Segundos neste estado, e quantos ainda faltam. */
  since: number;
  left: number;
  /** Para onde vai, e com quem. */
  goal: { x: number; y: number } | null;
  other: number | null;
  seat: number | null;
  act: Act;
  want: Partial<Act>;
  age: number;
  energy: number;
  hunger: number;
  speed: number;
  /** A história pediu ajuda: nada o distrai. */
  cast: boolean;
  voiced: number;
};
/** Uma mão sobre a parede, na mesma medida dos bichos. */
export type Palm = { x: number; y: number; speed: number; /** Aberta para acariciar, em pitada com comida, ou sendo um bicho. */ kind: "open" | "pinch" | "beast"; still: number };
export type Crumb = { id: number; x: number; y: number; fall: number; left: number };
export type Happening = { what: "voice" | "step" | "land" | "eat" | "snip" | "splash" | "purr" | "wake"; who: Actor; loud: number };
export type World = { palms: readonly Palm[]; rain: number; night: number; /** Até onde dá para andar. */ width: number; /** Lugares altos para pousar. */ perches: readonly { x: number; y: number }[] };

type Temper = { bold: number; play: number; lazy: number; social: number; hop?: boolean };
/** O jeito de cada um, de 0 a 1: coragem, brincadeira, preguiça e o quanto gosta de companhia. */
export const TEMPER: Record<Beast, Temper> = {
  rabbit: { bold: 0.2, play: 0.8, lazy: 0.35, social: 0.6 },
  bird: { bold: 0.35, play: 0.6, lazy: 0.3, social: 0.5 },
  ox: { bold: 0.95, play: 0.15, lazy: 0.75, social: 0.5 },
  dog: { bold: 0.8, play: 1, lazy: 0.3, social: 1 },
  giraffe: { bold: 0.7, play: 0.3, lazy: 0.5, social: 0.8 },
  turtle: { bold: 0.1, play: 0.1, lazy: 0.8, social: 0.3 },
  owl: { bold: 0.7, play: 0.2, lazy: 0.5, social: 0.3 },
  crab: { bold: 0.6, play: 0.5, lazy: 0.3, social: 0.4 },
  snail: { bold: 0.05, play: 0.1, lazy: 0.9, social: 0.4 },
  whale: { bold: 1, play: 0.3, lazy: 0.4, social: 0.6 },
};
type Feeling = "chase" | "fear" | "ride" | "cuddle" | "greet";
/** O que um sente pelo outro quando se encontram. O medo passa: depois de alguns encontros, viram amigos. */
const FEELS: Partial<Record<Beast, Partial<Record<Beast, Feeling>>>> = {
  dog: { rabbit: "chase", bird: "chase", crab: "greet", ox: "cuddle", snail: "greet" },
  rabbit: { dog: "fear", owl: "fear", turtle: "greet", rabbit: "chase", ox: "cuddle" },
  bird: { ox: "ride", giraffe: "ride", turtle: "ride", dog: "fear", bird: "chase", whale: "ride" },
  ox: { rabbit: "cuddle", dog: "cuddle", giraffe: "greet" },
  giraffe: { bird: "greet", ox: "greet", rabbit: "greet" },
  turtle: { snail: "greet", turtle: "cuddle" },
  owl: { giraffe: "ride", ox: "ride", owl: "greet" },
  crab: { dog: "fear", crab: "chase", turtle: "greet" },
  snail: { turtle: "cuddle", snail: "cuddle" },
};
export const feels = (one: Beast, other: Beast, met: number): Feeling => {
  const feeling = FEELS[one]?.[other] ?? "greet";
  return feeling === "fear" && met >= 2 ? "greet" : feeling;
};
/** Cabem tantos em cena. O mais antigo que não estiver ocupado sai andando. */
export const MOST = 8;
const HIDES: readonly Beast[] = ["turtle", "snail", "crab"];
const clamp = (value: number, from: number, to: number) => Math.max(from, Math.min(to, value));

export function createTroupe(random: () => number = Math.random) {
  let actors: Actor[] = [];
  let crumbs: Crumb[] = [];
  let next = 1;
  let calm = 0;
  let news: Happening[] = [];
  const met = new Map<string, number>();
  const pairOf = (a: Actor, b: Actor) => `${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`;
  const between = (from: number, to: number) => from + (to - from) * random();
  const find = (id: number | null) => actors.find((one) => one.id === id) ?? null;
  const say = (who: Actor, what: Happening["what"] = "voice", loud = 1) => {
    if (what === "voice") {
      if (who.age - who.voiced < 0.7) return;
      who.voiced = who.age;
    }
    news.push({ what, who, loud });
  };
  const turnTo = (one: Actor, x: number) => {
    if (Math.abs(x - one.x) > 4) one.face = x > one.x ? 1 : -1;
  };
  const go = (one: Actor, mood: Mood, left: number, more: Partial<Actor> = {}) => Object.assign(one, { mood, left, since: 0, goal: null, other: null, want: {}, ...(mood === "perch" ? {} : { seat: null }) }, more);
  const flies = (one: Actor) => FLIES.includes(one.beast);

  const settle = (one: Actor) => go(one, "idle", between(1.2, 3.6) * (0.7 + TEMPER[one.beast].lazy));
  const wake = (one: Actor, loud = 1) => {
    say(one, "wake", loud);
    settle(one);
  };
  /** Quanto de um bicho fica em cima dos outros, se ele parar em `x`. Dois vultos no mesmo lugar viram um borrão. */
  const crowd = (one: Actor, x: number) =>
    actors.reduce((sum, other) => {
      if (other === one || other.y > 60 || ["leave", "flee", "chase", "fly"].includes(other.mood)) return sum;
      const at = (other.mood === "walk" || other.mood === "greet") && other.goal ? other.goal.x : other.x;
      return sum + Math.max(0, 1 - Math.abs(at - x) / ((BODY[other.beast].wide + BODY[one.beast].wide) * 0.8));
    }, 0);
  /** O lugar livre mais perto, para se afastar sem sair da conversa. */
  const roomFor = (one: Actor, width: number) => {
    const edge = Math.min(width * 0.12, BODY[one.beast].wide + 10);
    const spots = Array.from({ length: 13 }, (_, at) => edge + ((width - edge * 2) * at) / 12);
    return spots.map((x) => ({ x, cost: crowd(one, x) * 900 + Math.abs(x - one.x) })).sort((a, b) => a.cost - b.cost)[0].x;
  };
  const stroll = (one: Actor, { width }: World) => {
    const edge = Math.min(width * 0.12, BODY[one.beast].wide + 10);
    if (one.beast === "whale") return go(one, "fly", 30, { goal: { x: one.face > 0 ? width - 130 : 130, y: between(190, 300) } });
    const far = between(60, 320) * (random() < 0.5 ? -1 : 1);
    const x = clamp(one.x + far, edge, width - edge);
    const spot = Math.abs(x - one.x) < 40 ? clamp(one.x - far, edge, width - edge) : x;
    return go(one, "walk", 14, { goal: { x: crowd(one, spot) > 0.5 ? roomFor(one, width) : spot, y: 0 } });
  };
  const soar = (one: Actor, { width, perches }: World, scared = false) => {
    const free = perches.filter((spot) => !actors.some((other) => other !== one && other.goal && Math.hypot(other.goal.x - spot.x, other.goal.y - spot.y) < 30));
    if (!scared && free.length && random() < 0.4) {
      const spot = free[Math.floor(random() * free.length)];
      return go(one, "fly", 12, { goal: { ...spot }, other: -1 });
    }
    return go(one, "fly", between(3, 6), { goal: { x: between(width * 0.12, width * 0.88), y: between(150, 330) } });
  };
  const flee = (one: Actor, from: number, world: World) => {
    say(one, "voice", 1.1);
    if (flies(one)) return soar(one, world, true);
    if (HIDES.includes(one.beast)) return go(one, "hide", between(2, 4));
    const edge = BODY[one.beast].wide;
    const way = one.x > from ? 1 : -1;
    // Encurralado na beirada, ele passa por baixo e foge para o outro lado.
    const x = clamp(one.x + way * between(160, 320), edge, world.width - edge);
    return go(one, "flee", 2.6, { goal: { x: Math.abs(x - one.x) < 50 ? clamp(one.x - way * 260, edge, world.width - edge) : x, y: 0 } });
  };

  /** Dois que se encontram decidem o que fazer, e passam a se conhecer. */
  const meet = (one: Actor, other: Actor, world: World) => {
    const key = pairOf(one, other);
    const times = met.get(key) ?? 0;
    met.set(key, times + 1);
    const feeling = feels(one.beast, other.beast, times);
    if (feeling === "fear") return flee(one, other.x, world);
    if (feeling === "ride" && flies(one) && !actors.some((rider) => rider.seat === other.id)) return go(one, "fly", 8, { other: other.id, goal: { x: other.x, y: 100 } });
    if (feeling === "chase" && !flies(other) && random() < TEMPER[one.beast].play) return go(one, "chase", between(3, 5), { other: other.id });
    return go(one, "greet", 7, { other: other.id });
  };
  const decide = (one: Actor, world: World) => {
    const { lazy, social, play } = TEMPER[one.beast];
    const others = actors.filter((other) => other !== one && other.mood !== "leave" && other.beast !== "whale");
    const sleeper = others.find((other) => other.mood === "sleep");
    const nocturnal = one.beast === "owl";
    // Tudo quieto: um dorme, e os outros chegam perto para dormir junto. A coruja fica de guarda.
    if (!nocturnal && one.beast !== "whale" && (one.energy < 0.12 || (calm > 9 && random() < 0.25 + lazy * 0.35) || (sleeper && random() < 0.55))) {
      const bed = sleeper ?? others.filter((other) => !flies(other)).sort((a, b) => Math.abs(a.x - one.x) - Math.abs(b.x - one.x))[0];
      const near = bed ? clamp(bed.x + (one.x > bed.x ? 1 : -1) * (BODY[bed.beast].wide + BODY[one.beast].wide) * 0.62, 50, world.width - 50) : one.x;
      if (Math.abs(near - one.x) < 24 || flies(one)) return go(one, "sleep", between(14, 26));
      return go(one, "walk", 12, { goal: { x: near, y: 0 }, other: -2 });
    }
    if (flies(one) && one.beast !== "whale" && random() < 0.5) return soar(one, world);
    const near = others.filter((other) => other.mood !== "sleep" && Math.abs(other.x - one.x) < 420).sort((a, b) => Math.abs(a.x - one.x) - Math.abs(b.x - one.x));
    if (near.length && random() < 0.25 + social * 0.35 + play * 0.15) return meet(one, near[random() < 0.7 ? 0 : near.length - 1], world);
    if (random() < 0.28 * lazy + 0.12) return settle(one);
    return stroll(one, world);
  };

  /** Anda até o lugar. Devolve se chegou. */
  const walk = (one: Actor, x: number, seconds: number, hurry = 1, width = Infinity) => {
    const { speed } = BODY[one.beast];
    const far = x - one.x;
    const close = Math.abs(far) < 9;
    const pace = close ? 0 : speed * hurry * clamp(Math.abs(far) / 46, 0.35, 1) * clamp(one.since * 2.4, 0.15, 1);
    one.speed += (pace - one.speed) * (1 - Math.exp(-seconds * 7));
    if (!close && one.beast !== "crab") turnTo(one, x);
    // O caranguejo anda de lado, sem nunca se virar.
    const way = far > 0 ? 1 : -1;
    one.x = clamp(one.x + way * one.speed * seconds, -400, width + 400);
    const last = one.act.step;
    one.act.step += ((one.speed * seconds) / 100) * BODY[one.beast].steps * Math.PI * 2 * (one.beast === "crab" ? way : 1);
    if (Math.floor(last / Math.PI) !== Math.floor(one.act.step / Math.PI) && one.speed > 20) say(one, "step", clamp(one.speed / 200, 0.2, 1));
    return close;
  };
  const glide = (one: Actor, x: number, y: number, seconds: number, hurry = 1) => {
    const [dx, dy] = [x - one.x, y - one.y];
    const far = Math.hypot(dx, dy);
    const pace = BODY[one.beast].speed * hurry * clamp(far / 70, 0.22, 1);
    one.speed += (pace - one.speed) * (1 - Math.exp(-seconds * 3));
    if (Math.abs(dx) > 14) turnTo(one, x);
    const step = Math.min(far, one.speed * seconds);
    one.x += (dx / Math.max(1, far)) * step;
    one.y += (dy / Math.max(1, far)) * step + Math.sin(one.age * 2.1) * 9 * seconds;
    // Asas batem mais para subir do que para planar.
    one.act.step += seconds * (one.beast === "whale" ? 1.5 : one.beast === "owl" ? 7 : 11) * clamp(1 + dy / 140, 0.45, 1.5);
    return far < 12;
  };

  const ride = (one: Actor, host: Actor) => {
    const [sx, sy] = BODY[host.beast].seat;
    const low = host.act.low;
    one.x = host.x + sx * host.face;
    one.y = host.y - sy * (1 - low * 0.45) - 2;
    one.face = host.face;
  };

  const live = (one: Actor, seconds: number, world: World) => {
    const { palms, rain, width } = world;
    const body = BODY[one.beast];
    const temper = TEMPER[one.beast];
    const busy = one.cast || one.mood === "fall" || one.mood === "leave";
    const grounded = one.y < 12;

    if (!busy) {
      for (const palm of palms) {
        const far = Math.hypot(palm.x - one.x, palm.y - one.y - body.tall * 0.55);
        const reach = body.wide + 78;
        // Movimento brusco perto assusta quem é medroso. Devagar, é carinho.
        if (palm.speed > 620 && far < reach + 130 && one.mood !== "flee" && one.mood !== "hide" && !(flies(one) && one.mood === "fly")) {
          calm = 0;
          if (temper.bold < 0.65) flee(one, palm.x, world);
          else if (one.mood === "sleep") wake(one);
          return;
        }
        if (palm.kind === "open" && palm.speed < 260 && far < reach && one.mood !== "pet" && one.mood !== "eat" && one.mood !== "flee" && one.since > 0.35 && one.beast !== "whale") {
          go(one, "pet", 1.6);
          say(one, "purr");
          return;
        }
      }
      const crumb = crumbs.filter(({ fall }) => fall <= 0).sort((a, b) => Math.abs(a.x - one.x) - Math.abs(b.x - one.x))[0];
      if (crumb && one.hunger > 0.15 && Math.abs(crumb.x - one.x) < 520 && !["eat", "flee", "hide", "pet"].includes(one.mood) && one.beast !== "whale") return void go(one, "eat", 12, { goal: { x: crumb.x, y: 0 }, other: crumb.id });
      // A mão parada no alto vira telhado, ainda mais na chuva.
      const roof = palms.find((palm) => palm.kind !== "pinch" && palm.still > 0.9 && palm.y > 120 && Math.abs(palm.x - one.x) < 460);
      if (roof && rain > 0.25 && grounded && !["shelter", "pet", "eat"].includes(one.mood)) return void go(one, "shelter", 9, { goal: { x: clamp(roof.x + between(-70, 70), 40, width - 40), y: 0 } });
      if (rain > 0.5 && one.mood === "idle" && HIDES.includes(one.beast) && random() < seconds * 0.4) return void go(one, "hide", between(3, 6));
    }

    switch (one.mood) {
      case "fall": {
        // Cai da mão, com a gravidade, e quica um pouco ao tocar o chão.
        one.want = { air: 1, low: 0 };
        if (flies(one)) return void soar(one, world, true);
        one.speed += 980 * seconds;
        one.y -= one.speed * seconds;
        if (one.y > 0) return;
        say(one, "land", clamp(one.speed / 700, 0.25, 1));
        one.y = 0;
        one.speed = 0;
        one.act.low = Math.max(one.act.low, 0.55);
        settle(one).left = 0.9;
        return;
      }
      case "idle": {
        one.speed *= Math.exp(-seconds * 6);
        const look = Math.sin(one.age * 0.8 + one.id) * 0.3;
        one.want = { head: look - 0.05, a: one.beast === "turtle" ? 1 : look > 0.16 ? 0.45 : 0, wag: temper.play * 0.5, low: 0 };
        if (one.beast === "crab" && Math.sin(one.age * 2.3 + one.id) > 0.93) Object.assign(one.want, { a: 1, b: 1 });
        if (palms.some((palm) => palm.kind === "beast" && Math.abs(palm.x - one.x) < 360)) one.want.head = -0.5;
        if (one.y > 12 && one.beast !== "whale") return void soar(one, world);
        // Caiu em cima de outro: o que chegou por último dá uns passos para o lado.
        if (one.beast !== "whale" && one.since > 0.5 && actors.some((other) => other.id < one.id && other.mood !== "leave" && other.y < 60 && other.speed < 12 && Math.abs(other.x - one.x) < (BODY[other.beast].wide + body.wide) * 0.5)) {
          const x = roomFor(one, width);
          if (Math.abs(x - one.x) > 30) return void go(one, "walk", 10, { goal: { x, y: 0 } });
        }
        if (one.left <= 0) decide(one, world);
        return;
      }
      case "walk": {
        one.want = { head: -0.05, a: one.beast === "turtle" ? 1 : 0, low: 0, wag: temper.play * 0.4 };
        const there = walk(one, one.goal!.x, seconds, 0.62, width);
        if (one.y > 0) one.y = Math.max(0, one.y - 300 * seconds);
        if (there || one.left <= 0) {
          if (one.other === -2) go(one, "sleep", between(14, 26));
          else settle(one);
        }
        return;
      }
      case "greet": {
        const other = find(one.other);
        if (!other || one.left <= 0) return void settle(one);
        const gap = (BODY[other.beast].wide + body.wide) * 0.86;
        const spot = clamp(other.x + (one.x >= other.x ? 1 : -1) * gap, 30, width - 30);
        one.want = { a: one.beast === "turtle" ? 1 : 0.5, wag: 1 };
        if (!walk(one, spot, seconds, 0.8, width)) return;
        turnTo(one, other.x);
        // Um cumprimenta, o outro olha e responde.
        if (one.left > 2.4) {
          one.left = 2.4;
          say(one);
          if (!other.cast && ["idle", "walk"].includes(other.mood)) {
            go(other, "idle", 2.4);
            turnTo(other, one.x);
          }
        }
        const tall = BODY[other.beast].tall - body.tall;
        one.want = { head: tall > 40 ? -0.8 : one.beast === "giraffe" ? 0.75 : 0.25 * Math.sin(one.since * 5), open: Math.max(0, Math.sin(one.since * 7)) * (one.left > 1.6 ? 0.8 : 0.1), a: one.beast === "turtle" ? 1 : 0.5, wag: 1, low: one.beast === "dog" ? 0.15 : 0 };
        if (one.left < 1.3 && one.left + seconds >= 1.3 && ["idle", "sleep"].includes(other.mood)) say(other, "voice", 0.8);
        if (one.beast === "crab" && other.beast === "dog" && one.left < 1) {
          say(one, "snip");
          flee(other, one.x, world);
          settle(one);
        }
        return;
      }
      case "chase": {
        const prey = find(one.other);
        if (!prey || one.left <= 0 || prey.mood === "sleep") return void (say(one), settle(one));
        one.want = { open: 0.35 + Math.sin(one.since * 9) * 0.25, a: 0.8, wag: 1 };
        walk(one, prey.x, seconds, 0.94, width);
        // Quem é perseguido foge; quando o outro cansa, é a vez dele.
        if (!prey.cast && !["flee", "hide", "fly"].includes(prey.mood) && Math.abs(prey.x - one.x) < 230) flee(prey, one.x, world);
        if (Math.abs(prey.x - one.x) < 50 && random() < seconds * 0.8 && !prey.cast && FEELS[prey.beast]?.[one.beast] !== "fear") go(prey, "chase", 3, { other: one.id });
        return;
      }
      case "flee": {
        one.want = { a: one.beast === "rabbit" ? -0.6 : 0.3, head: -0.2, low: 0 };
        if (walk(one, one.goal!.x, seconds, 1.35, width) || one.left <= 0) settle(one);
        return;
      }
      case "hide":
        one.speed = 0;
        one.want = one.beast === "turtle" ? { a: -1, low: 0 } : { low: 0.9, a: -1, b: -1, eye: 0.6 };
        if (one.left <= 0) settle(one);
        return;
      case "eat": {
        const crumb = crumbs.find(({ id }) => id === one.other);
        if (!crumb || one.left <= 0) return void settle(one);
        const mouth = body.mouth[0] * 0.9;
        const side = crumb.x > one.x ? 1 : -1;
        if (flies(one) && one.y > 2) {
          one.want = { air: 1 };
          if (glide(one, crumb.x - mouth * side, 0, seconds, 1.1)) one.y = 0;
          return;
        }
        if (one.beast !== "crab" && one.beast !== "owl" && !walk(one, crumb.x - mouth * side, seconds, 1, width)) return void (one.want = { head: 0.1, a: one.beast === "turtle" ? 1 : 0.3 });
        if ((one.beast === "crab" || one.beast === "owl") && !walk(one, crumb.x, seconds, 1, width)) return;
        turnTo(one, crumb.x);
        one.want = { head: one.beast === "owl" ? 0.3 : 1, open: 0.5 + Math.sin(one.since * 15) * 0.5, a: one.beast === "turtle" ? 1 : 0.6, wag: 1 };
        crumb.left -= seconds * 0.55;
        if (random() < seconds * 4) say(one, "eat", 0.6);
        if (crumb.left <= 0) {
          crumbs = crumbs.filter((other) => other !== crumb);
          one.hunger = Math.max(0, one.hunger - 0.5);
          say(one, "voice", 0.7);
          settle(one);
        }
        return;
      }
      case "pet": {
        const palm = palms.find((hand) => hand.kind === "open" && Math.hypot(hand.x - one.x, hand.y - one.y - body.tall * 0.55) < body.wide + 110 && hand.speed < 500);
        if (palm) one.left = Math.max(one.left, 0.5);
        one.speed = 0;
        if (palm && one.beast !== "crab") turnTo(one, palm.x);
        // Ele se encosta, fecha o olho e balança de leve.
        one.want = { eye: one.since > 0.6 ? 0 : 0.6, head: one.beast === "giraffe" ? 0.5 : -0.35, low: 0.16 + Math.sin(one.since * 3) * 0.05, a: one.beast === "turtle" ? 1 : one.beast === "rabbit" ? -0.4 : 0.2, wag: 1 };
        if (one.left <= 0) {
          say(one, "voice", 0.6);
          settle(one);
        }
        return;
      }
      case "shelter":
        one.want = { a: one.beast === "turtle" ? 0.4 : 0, head: -0.3 };
        if (walk(one, one.goal!.x, seconds, 1.1, width)) one.want = { low: 0.5, head: -0.25, eye: 1, a: 0 };
        if (rain < 0.1 || one.left <= 0) settle(one);
        return;
      case "sleep": {
        one.speed = 0;
        one.want = { low: 1, eye: 0, head: 0.2, a: one.beast === "turtle" ? -0.2 : 0, wag: 0 };
        one.energy = Math.min(1, one.energy + seconds * 0.05);
        if (one.left <= 0 || calm < 1) wake(one, 0.6);
        return;
      }
      case "fly": {
        const host = one.other && one.other > 0 ? find(one.other) : null;
        const goal = host ? { x: host.x + BODY[host.beast].seat[0] * host.face, y: host.y - BODY[host.beast].seat[1] } : one.goal!;
        one.want = { air: 1, head: clamp((one.y - goal.y) / 260, -0.5, 0.5) };
        const there = glide(one, goal.x, Math.max(one.beast === "whale" ? 120 : 0, goal.y), seconds, one.since < 1 ? 1.2 : 0.85);
        if (there && host) return void (go(one, "perch", between(5, 10), { seat: host.id }), say(one, "voice", 0.8));
        if (there && one.other === -1) return void go(one, "perch", between(5, 11), { goal: { ...one.goal! } });
        if (!there && one.left > 0) return;
        if (one.beast === "whale") stroll(one, world);
        else if (random() < 0.62) go(one, "land", 6, { goal: { x: clamp(one.x + one.face * 110, 50, width - 50), y: 0 } });
        else soar(one, world);
        return;
      }
      case "land":
        one.want = { air: one.y > 26 ? 1 : 0, head: -0.1 };
        if (glide(one, one.goal!.x, 0, seconds, 0.9) || one.left <= 0) {
          one.y = 0;
          one.act.air = 0;
          say(one, "land", 0.25);
          settle(one);
        }
        return;
      case "perch": {
        const host = find(one.seat);
        one.want = { air: 0, head: Math.sin(one.age * 0.9) * 0.4, a: 0, eye: calm > 14 && one.beast !== "owl" ? 0 : 1, low: calm > 14 ? 0.5 : 0 };
        one.speed = 0;
        if (one.seat !== null) {
          if (!host || ["flee", "hide", "leave", "chase"].includes(host.mood)) return void soar(one, world, true);
          ride(one, host);
        }
        if (one.left <= 0 && calm < 14) soar(one, world);
        return;
      }
      case "leave": {
        const out = one.goal!.x;
        if (flies(one)) {
          one.want = { air: 1 };
          glide(one, out, one.y + 40, seconds);
        } else walk(one, out, seconds, 0.8, width);
        return;
      }
      case "act":
        // Quem manda é a história.
        return;
      default:
    }
  };

  const ease = (one: Actor, seconds: number) => {
    const goal: Partial<Act> = { ...AT_EASE, ...one.want };
    for (const key of ["low", "head", "open", "a", "b", "eye", "air", "wag"] as const) {
      // As asas batem no ritmo do voo; o resto vai devagar até onde quer chegar.
      if (key === "a" && one.act.air > 0.5 && (one.beast === "bird" || one.beast === "owl")) continue;
      const pace = key === "open" ? 16 : key === "eye" ? 12 : key === "air" ? 14 : key === "low" ? 4.5 : 7;
      one.act[key] += (goal[key]! - one.act[key]) * (1 - Math.exp(-seconds * pace));
    }
    if (one.act.air > 0.5 && (one.beast === "bird" || one.beast === "owl")) one.act.a = Math.sin(one.act.step);
    if (one.beast === "whale") one.act.a = Math.sin(one.act.step) * 0.8;
    one.act.time += seconds;
    // Pisca de vez em quando.
    if (one.want.eye === undefined && (one.age + one.id * 1.7) % 4.3 < 0.13) one.act.eye = 0.1;
  };

  return {
    get actors(): readonly Actor[] {
      return actors;
    },
    get crumbs(): readonly Crumb[] {
      return crumbs;
    },
    /** Segundos sem ninguém mexer em nada. */
    get calm() {
      return calm;
    },
    find,
    /** Nasce um bicho na altura em que a mão o soltou. */
    add(beast: Beast, x: number, y: number, face: 1 | -1, act: Partial<Act> = {}) {
      const one: Actor = { id: next++, beast, x, y: Math.max(0, y), face, mood: "fall", since: 0, left: 9, goal: null, other: null, seat: null, act: { ...AT_EASE, air: 1, ...act }, want: {}, age: 0, energy: between(0.7, 1), hunger: between(0.3, 0.8), speed: 0, cast: false, voiced: -9 };
      actors.push(one);
      calm = 0;
      const extra = actors.filter(({ mood }) => mood !== "leave").length - MOST;
      if (extra > 0) {
        const oldest = actors.find((other) => !other.cast && other.mood !== "leave" && other !== one && other.beast !== "whale");
        if (oldest) go(oldest, "leave", 30, { goal: { x: oldest.x > 400 ? 99_999 : -99_999, y: 0 } });
      }
      return one;
    },
    feed(x: number, y: number) {
      if (crumbs.length >= 12) crumbs.shift();
      crumbs.push({ id: next++, x, y: Math.max(0, y), fall: Math.max(0.01, y), left: 1 });
      calm = 0;
    },
    /** A história chama alguém: ele larga o que estava fazendo. `release` o devolve à vida dele. */
    enlist(one: Actor) {
      go(one, "act", 99, { cast: true });
      one.want = {};
    },
    release(one: Actor) {
      one.cast = false;
      settle(one);
    },
    /** Passos que a história usa para mover quem ela chamou. */
    walk: (one: Actor, x: number, seconds: number, hurry = 1) => walk(one, x, seconds, hurry),
    glide,
    face: turnTo,
    say,
    stir: () => void (calm = 0),
    /** Todos dormem, para o fim da noite. */
    hush() {
      for (const one of actors) if (!one.cast && !flies(one) && one.mood !== "leave") go(one, "sleep", 60);
      calm = Math.max(calm, 20);
    },
    clear() {
      actors = [];
      crumbs = [];
      met.clear();
      calm = 0;
    },
    tick(seconds: number, world: World): Happening[] {
      news = [];
      calm = world.palms.some((palm) => palm.speed > 90 || palm.kind !== "open") ? Math.max(0, calm - seconds * 3) : calm + seconds;
      for (const crumb of crumbs) {
        if (crumb.fall <= 0) continue;
        crumb.fall -= seconds * (160 + (crumb.y - crumb.fall) * 3.4);
        if (crumb.fall < 0) crumb.fall = 0;
      }
      for (const one of [...actors]) {
        one.age += seconds;
        one.since += seconds;
        one.left -= seconds;
        one.energy = Math.max(0, one.energy - seconds * 0.006 * (1 + one.speed / 120));
        one.hunger = Math.min(1, one.hunger + seconds * 0.008);
        live(one, seconds, world);
        ease(one, seconds);
      }
      actors = actors.filter((one) => one.mood !== "leave" || (one.x > -BODY[one.beast].wide * 1.6 && one.x < world.width + BODY[one.beast].wide * 1.6));
      return news;
    },
  };
}
export type Troupe = ReturnType<typeof createTroupe>;
