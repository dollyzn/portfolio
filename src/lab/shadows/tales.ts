import { AT_EASE, BODY, FLIES, type Act } from "./beasts.ts";
import type { Beast } from "./hands.ts";
import { CALM, type Mood, type Scene } from "./mood.ts";
import type { Actor, Palm, Troupe } from "./troupe.ts";

/** As peças que só existem na história. A lua fica acesa; o resto é sombra como os bichos. */
export type PropKind = "chick" | "hen" | "egg" | "baby" | "log" | "moon" | "kitten" | "cap" | "tail";
export type Prop = { kind: PropKind; x: number; /** Altura do chão. */ y: number; face: 1 | -1; /** De 0 a 1: aparecer e sumir. */ show: number; turn: number; /** Rachado, aberto, encolhido: depende da peça. */ part: number; act: Act };
/** O que se ouve na virada de cada cena. */
export type Cue = "peep" | "glad" | "thunder" | "clear" | "lift" | "home" | "crack" | "bump" | "roll" | "beacon" | "splash" | "fall" | "mew" | "rise" | "window" | "deep";
export type Places = { width: number; nest: Spot; moon: Spot; shore: number; chimney: Spot };
type Spot = { x: number; y: number };

/** Segundos que a história espera por um bicho antes de achar outro caminho. */
export const PATIENCE = 20;
type Play = Generator<void, void, number>;

const ease = (part: number) => part * part * (3 - 2 * part);
const clamp = (value: number, from = 0, to = 1) => Math.max(from, Math.min(to, value));

/**
 * Uma história é uma fila de cenas contadas passo a passo. Cada cena pede ajuda; qualquer bicho
 * serve, do jeito dele. Se ninguém aparecer, acontece outra coisa e a história segue.
 */
export function createTale(scene: Scene, troupe: Troupe, places: () => Places, { patience = PATIENCE }: { patience?: number } = {}) {
  const mood: Mood = { ...CALM };
  let goal: Mood = { ...CALM };
  const props: Prop[] = [];
  const used = new Set<number>();
  let cues: Cue[] = [];
  let palms: readonly Palm[] = [];
  let hint: Beast | null = null;
  let scenes = 0;
  let ended = false;
  /** Por onde a história passou: serve aos testes e a ninguém mais. */
  const path: string[] = [];

  const add = (kind: PropKind, x: number, y = 0, more: Partial<Prop> = {}) => {
    const prop: Prop = { kind, x, y, face: 1, show: 0, turn: 0, part: 0, act: { ...AT_EASE }, ...more };
    props.push(prop);
    return prop;
  };
  const drop = (prop: Prop) => void props.splice(props.indexOf(prop), 1);
  const cue = (one: Cue) => cues.push(one);

  function* pause(seconds: number): Play {
    for (let spent = 0; spent < seconds; ) spent += yield;
  }
  function* over(seconds: number, each: (part: number, step: number) => void): Play {
    for (let spent = 0; spent < seconds; ) {
      const step = yield;
      spent += step;
      each(clamp(spent / seconds), step);
    }
  }
  const appear = (prop: Prop, seconds = 0.6) => over(seconds, (part) => void (prop.show = part));
  /** Um salto de um lugar ao outro, em arco. */
  function* leap(prop: Prop, to: () => Spot, high: number, seconds: number): Play {
    const from = { x: prop.x, y: prop.y };
    if (Math.abs(to().x - from.x) > 6) prop.face = to().x > from.x ? 1 : -1;
    yield* over(seconds, (part) => {
      const end = to();
      prop.x = from.x + (end.x - from.x) * part;
      prop.y = from.y + (end.y - from.y) * part + Math.sin(part * Math.PI) * high;
      prop.act.air = part < 1 ? 1 : 0;
      prop.act.a = Math.sin(part * 40);
    });
  }
  /** Espera por alguém. O recém-chegado tem a vez; quem já ajudou só volta se ninguém mais vier. */
  function* helper(hints: readonly Beast[], wait = patience, meanwhile?: (step: number, waited: number) => boolean | void): Generator<void, Actor | null, number> {
    const live = () => troupe.actors.filter((one) => !one.cast && !["fall", "leave"].includes(one.mood) && one.beast !== "whale");
    for (let waited = 0; ; ) {
      hint = hints.find((beast) => !troupe.actors.some((one) => one.beast === beast)) ?? hints[0];
      const step = yield;
      waited += step;
      if (meanwhile?.(step, waited)) {
        hint = null;
        return null;
      }
      const fresh = live().filter(({ id }) => !used.has(id));
      const one = fresh[fresh.length - 1] ?? (waited > wait * 0.6 ? live()[0] : undefined);
      if (one && waited > 1.2) {
        used.add(one.id);
        troupe.enlist(one);
        hint = null;
        return one;
      }
      if (waited > wait) {
        hint = null;
        return null;
      }
    }
  }
  const flies = (one: Actor) => FLIES.includes(one.beast);
  const lost = (one: Actor) => !troupe.find(one.id);
  /** Leva o ajudante até perto de um lugar. Nunca espera para sempre. */
  function* bring(one: Actor, x: () => number, gap: number, hurry = 1, y?: () => number): Play {
    const side = one.x < x() ? -1 : 1;
    one.want = { a: one.beast === "turtle" ? 1 : 0.3, head: 0 };
    for (let spent = 0; spent < 14 && !lost(one); ) {
      const step = yield;
      spent += step;
      // Quem é lento ganha um empurrãozinho: a história não pode dormir.
      const rush = hurry * Math.max(1, 95 / BODY[one.beast].speed) * (spent > 7 ? 1.6 : 1);
      const spot = x() + side * gap;
      if (flies(one)) {
        const high = y?.() ?? 0;
        one.want = { air: one.y > 20 || high > 20 ? 1 : 0, head: 0.1 };
        if (troupe.glide(one, spot, high, step, rush)) break;
      } else if (troupe.walk(one, spot, step, rush)) break;
    }
    if (flies(one) && (y?.() ?? 0) < 12) one.y = 0;
    troupe.face(one, x());
    one.want = { a: one.beast === "turtle" ? 1 : 0.2 };
  }
  const talk = (one: Actor) =>
    over(1.1, (part) => {
      if (part < 0.1) troupe.say(one);
      one.want = { open: Math.max(0, Math.sin(part * 16)) * 0.8, head: 0.25, a: one.beast === "turtle" ? 1 : 0.6, wag: 1 };
    });
  const seatOf = (one: Actor): Spot => {
    const [x, y] = BODY[one.beast].seat;
    return { x: one.x + x * one.face, y: one.y - y * (1 - one.act.low * 0.4) };
  };
  const free = (one: Actor | null) => one && !lost(one) && troupe.release(one);

  function* forest(): Play {
    const chick = add("chick", places().width * 0.58);
    yield* appear(chick);
    cue("peep");
    // O filhote caiu do ninho e olha para cima.
    let beat = 0;
    const call = (step: number) => {
      beat += step;
      chick.act.head = -0.7;
      chick.act.open = Math.max(0, Math.sin(beat * 9)) * (beat % 2.6 < 0.7 ? 1 : 0);
      chick.y = Math.max(0, Math.sin(beat * 9)) * (beat % 2.6 < 0.7 ? 9 : 0);
      if (beat % 2.6 < step) cue("peep");
    };
    const friend = yield* helper(["rabbit", "dog", "ox"], patience, call);
    if (friend) {
      path.push("amigo");
      yield* bring(friend, () => chick.x, BODY[friend.beast].wide + 34);
      chick.face = friend.x > chick.x ? 1 : -1;
      yield* talk(friend);
      cue("glad");
      yield* over(1.3, (part) => void (chick.y = Math.abs(Math.sin(part * 14)) * 16));
    } else {
      path.push("vaga-lumes");
      goal.sparks = 1;
      yield* pause(2);
      cue("glad");
    }
    scenes++;

    // A chuva. Qualquer teto serve: um bicho, a mão de quem está olhando, ou um cogumelo.
    cue("thunder");
    goal.rain = 1;
    let [dry, waited] = [0, 0];
    let cap: Prop | null = null;
    hint = "ox";
    if (friend && !lost(friend)) yield* bring(friend, () => chick.x, flies(friend) ? 10 : BODY[friend.beast].wide * 0.34, 0.9, flies(friend) ? () => 62 : undefined);
    while (dry < 3.6) {
      const step = yield;
      waited += step;
      const hand = palms.some((palm) => palm.y > 60 && Math.abs(palm.x - chick.x) < 110 && palm.speed < 300);
      const roof = (friend && !lost(friend) && waited > 1.5) || hand || (cap && cap.show >= 1);
      if (friend && !lost(friend)) friend.want = flies(friend) ? { air: 1, head: 0.3 } : { low: BODY[friend.beast].tall > 90 ? 0.12 : 0, head: -0.1, a: friend.beast === "turtle" ? 1 : 0 };
      if (hand && !path.includes("mão")) path.push("mão");
      if (!roof && waited > 5 && !cap) {
        path.push("cogumelo");
        cap = add("cap", chick.x);
      }
      if (cap) cap.show = Math.min(1, cap.show + step * 0.7);
      dry = roof ? dry + step : Math.max(0, dry - step);
      chick.act.low = clamp(chick.act.low + (roof ? -step : step) * 1.5, 0, 0.6);
      chick.turn = roof ? 0 : Math.sin(waited * 38) * 0.05;
    }
    chick.turn = chick.act.low = 0;
    hint = null;
    goal = { ...goal, rain: 0, bloom: 1, moon: 1, sparks: 0.6 };
    cue("clear");
    yield* pause(2.6);
    scenes++;

    // De volta ao ninho, nas costas, no pescoço ou nas asas de alguém.
    let lift = yield* helper(["giraffe", "bird", "owl"], patience * 0.8, call);
    if (lift) free(friend);
    else if (friend && !lost(friend)) lift = friend;
    chick.y = 0;
    const under = () => places().nest.x - 26;
    if (lift) {
      path.push("carona");
      const one = lift;
      const grip = () => (flies(one) ? { x: one.x, y: one.y - 34 } : seatOf(one));
      yield* bring(one, () => chick.x, flies(one) ? 0 : BODY[one.beast].wide * 0.5, 1, flies(one) ? () => 46 : undefined);
      cue("lift");
      yield* leap(chick, grip, 46, 0.55);
      const end = flies(one) ? () => places().nest.x - 6 : under;
      const side = one.x < end() ? -1 : 1;
      for (let spent = 0; spent < 15 && !lost(one); ) {
        const step = yield;
        spent += step;
        const rush = Math.max(1, 110 / BODY[one.beast].speed);
        one.want = { air: flies(one) ? 1 : 0, head: one.beast === "giraffe" ? -0.6 : -0.1, a: one.beast === "turtle" ? 1 : 0 };
        const there = flies(one) ? troupe.glide(one, end(), places().nest.y + 44, step, rush) : troupe.walk(one, end() + side * 10, step, rush);
        Object.assign(chick, grip(), { face: one.face });
        chick.act.air = 0;
        chick.act.a = 0;
        if (there) break;
      }
      // Para quem é baixo ainda falta um pedaço: o filhote descobre que tem asas.
      if (!flies(one)) yield* pause(0.5);
    } else {
      path.push("sozinho");
      for (const high of [24, 52, 88]) {
        cue("peep");
        yield* leap(chick, () => ({ x: chick.x + (under() - chick.x) * 0.12, y: 0 }), high, 0.5 + high / 130);
        yield* pause(0.35);
      }
    }
    cue("lift");
    const gap = Math.max(0, places().nest.y - chick.y);
    yield* leap(chick, () => ({ x: places().nest.x, y: places().nest.y + 8 }), 24 + gap * 0.1, 0.5 + gap / 190);
    chick.act.air = 0;
    scenes++;

    const hen = add("hen", places().width + 90, places().nest.y + 130, { face: -1, show: 1 });
    hen.act.air = 1;
    const from = { x: hen.x, y: hen.y };
    yield* over(2.3, (part, step) => {
      const { nest } = places();
      hen.x = from.x + (nest.x + 24 - from.x) * ease(part);
      hen.y = from.y + (nest.y + 9 - from.y) * ease(part);
      hen.act.step += step * 11;
      hen.act.a = Math.sin(hen.act.step);
      chick.act.open = Math.abs(Math.sin(part * 22));
      chick.face = 1;
    });
    hen.act.air = hen.act.a = 0;
    cue("home");
    goal.sparks = 1;
    free(lift);
    free(friend);
    yield* over(2.6, (part) => {
      hen.act.head = Math.max(0, Math.sin(part * 9)) * 0.7;
      chick.act.open = Math.max(0, Math.sin(part * 20)) * (1 - part);
    });
    chick.act.eye = hen.act.eye = 0;
    troupe.hush();
    yield* pause(3.5);
  }

  function* sea(): Play {
    const egg = add("egg", places().width * 0.3);
    yield* appear(egg);
    let beat = 0;
    const warm = () => palms.some((palm) => palm.kind === "open" && Math.hypot(palm.x - egg.x, palm.y - 30) < 120);
    let heat = 0;
    const friend = yield* helper(["turtle", "crab", "bird"], patience, (step) => {
      beat += step;
      heat += warm() ? step : 0;
      egg.turn = Math.sin(beat * 17) * 0.13 * (beat % 2.4 < 0.6 ? 1 : 0);
      if (beat % 2.4 < step) cue("bump");
      // A mão parada em cima também choca um ovo.
      return heat > 1.6;
    });
    if (friend) {
      path.push("amigo");
      yield* bring(friend, () => egg.x, BODY[friend.beast].wide + 24);
      yield* talk(friend);
    } else path.push(heat > 1.6 ? "calor da mão" : "sozinho");
    for (const crack of [0.35, 0.7, 1]) {
      cue("crack");
      yield* over(0.28, (part) => {
        egg.part = crack - 0.35 + part * 0.35;
        egg.turn = Math.sin(part * 20) * 0.14;
      });
      yield* pause(0.25);
    }
    const baby = add("baby", egg.x, 0, { show: 1 });
    baby.act.a = -1;
    yield* over(1.1, (part) => {
      baby.act.a = -1 + part * 2;
      egg.show = 1 - part * 0.999;
    });
    drop(egg);
    cue("glad");
    free(friend);
    scenes++;

    /** O filhote anda sempre para o mar. */
    const crawl = function* (to: () => number, pace = 46): Play {
      for (let spent = 0; spent < 22 && Math.abs(to() - baby.x) > 3; ) {
        const step = yield;
        spent += step;
        baby.face = to() > baby.x ? 1 : -1;
        const move = Math.min(Math.abs(to() - baby.x), pace * step);
        baby.x += move * baby.face;
        baby.act.step += move * 0.16;
      }
    };
    const log = add("log", places().width * 0.5);
    yield* appear(log);
    yield* crawl(() => log.x - 52);
    const bump = (step: number, waited: number) => {
      const at = waited % 1.9;
      baby.x = log.x - 52 + (at < 0.3 ? Math.sin((at / 0.3) * Math.PI) * 10 : 0);
      baby.act.head = at > 0.5 ? -0.8 : 0;
      if (at < step) cue("bump");
    };
    const strong: readonly Beast[] = ["ox", "dog", "crab", "giraffe"];
    const second = yield* helper(["ox", "crab", "dog"], patience * 0.8, bump);
    const clear = () => log.x + 66;
    if (second && strong.includes(second.beast)) {
      path.push("empurra");
      yield* bring(second, () => log.x, BODY[second.beast].wide * 0.55 + 44);
      // Empurra para longe dele, para o lado em que estiver.
      const way = second.x < log.x ? 1 : -1;
      cue("roll");
      yield* over(2.4, (part, step) => {
        const pace = 150 * Math.sin(part * Math.PI) ** 0.6 * step * way;
        log.x += pace;
        log.turn += pace / 24;
        second.want = { head: 0.7, low: 0.08 };
        troupe.walk(second, second.x + way * 60, step, 1.2);
        if (way < 0 && log.x < baby.x + 70) baby.x = Math.min(baby.x, log.x - 60);
      });
      yield* over(0.7, (part) => void (log.show = 1 - part));
      drop(log);
    } else if (second) {
      path.push("carona");
      const grip = () => (flies(second) ? { x: second.x, y: second.y - 26 } : seatOf(second));
      yield* bring(second, () => baby.x, flies(second) ? 0 : BODY[second.beast].wide * 0.7, 1, flies(second) ? () => 44 : undefined);
      yield* leap(baby, grip, 30, 0.6);
      cue("lift");
      const from = second.x;
      const hopper = !flies(second);
      yield* over(2.6, (part, step) => {
        second.x = from + (clear() + 30 - from) * ease(part);
        second.y = Math.sin(part * Math.PI) * (hopper ? 78 : 40) + (hopper ? 0 : 44);
        second.face = 1;
        second.act.step += step * 7;
        second.want = { air: hopper ? (part > 0.12 && part < 0.9 ? 1 : 0) : 1, a: second.beast === "turtle" ? 1 : 0 };
        Object.assign(baby, grip());
      });
      if (hopper) second.y = 0;
      yield* leap(baby, () => ({ x: clear() + 20, y: 0 }), 20, 0.5);
    } else {
      // Ninguém veio: a maré sobe, e o mar leva o tronco.
      path.push("maré");
      goal.tide = 1;
      cue("splash");
      yield* over(3.4, (part, step) => {
        log.x += (30 + part * 190) * step;
        log.y = Math.sin(part * 9) * 5 + part * 8;
        log.turn += step * 0.8;
      });
      yield* over(0.6, (part) => void (log.show = 1 - part));
      drop(log);
      goal.tide = 0.45;
    }
    cue("glad");
    free(second);
    scenes++;

    // Anoitece, e o filhote não sabe para que lado fica o mar.
    goal.sparks = 0.9;
    const spin = (step: number, waited: number) => {
      baby.face = waited % 2.2 < 1.1 ? 1 : -1;
      baby.act.head = -0.5;
      baby.act.step += step * 2;
    };
    const guide = yield* helper(["owl", "bird", "turtle"], patience * 0.55, spin);
    path.push(guide ? "guia" : "farol");
    cue("beacon");
    goal = { ...goal, lamp: 1, moon: 1, bloom: 1 };
    yield* pause(1.2);
    if (guide) {
      yield* bring(guide, () => baby.x, 40, 1.2, flies(guide) ? () => 96 : undefined);
      yield* talk(guide);
    }
    const end = () => places().shore + 54;
    for (let spent = 0; spent < 20 && baby.x < end(); ) {
      const step = yield;
      spent += step;
      baby.face = 1;
      baby.act.head = 0;
      const pace = baby.x > places().shore - 30 ? 74 : 54;
      baby.x += pace * step;
      baby.act.step += pace * step * 0.16;
      if (guide && !lost(guide)) {
        if (flies(guide)) {
          guide.want = { air: 1 };
          troupe.glide(guide, baby.x - 30, 96, step);
        } else if (baby.x < places().shore - 40) {
          guide.want = { a: 1 };
          troupe.walk(guide, baby.x - BODY[guide.beast].wide - 20, step, Math.max(1, 80 / BODY[guide.beast].speed));
        } else guide.want = { head: -0.3, a: 1, wag: 1 };
      }
    }
    cue("splash");
    goal.tide = 0.7;
    free(guide);
    scenes++;
    yield* over(2.4, (part, step) => {
      baby.x += 40 * step;
      baby.y = -part * 46 + Math.sin(part * 12) * 7;
      baby.show = 1 - Math.max(0, part - 0.7) / 0.3;
    });
    drop(baby);
    // Lá no fundo, alguém muito grande responde.
    const tail = add("tail", places().width - 70, -90, { show: 1 });
    cue("deep");
    yield* over(4.2, (part) => {
      tail.y = -90 + Math.sin(Math.min(1, part * 1.1) * Math.PI) * 148;
      tail.turn = Math.sin(part * 7) * 0.14;
    });
    drop(tail);
    cue("home");
    troupe.hush();
    yield* pause(2.6);
  }

  function* roofs(): Play {
    const kitten = add("kitten", places().chimney.x, places().chimney.y, { show: 1 });
    kitten.act.low = 1;
    kitten.act.eye = 0;
    const moon = add("moon", places().width * 0.5, places().moon.y, { show: 1 });
    yield* pause(1.4);
    // A lua se solta, cai no telhado, quica e fica presa.
    cue("fall");
    const from = { x: moon.x, y: moon.y };
    yield* over(0.95, (part) => void Object.assign(moon, { x: from.x - part * 30, y: from.y + (40 - from.y) * part * part, turn: -part * 2 }));
    cue("bump");
    for (const high of [70, 28]) {
      const x = moon.x;
      yield* over(0.3 + high / 150, (part) => void Object.assign(moon, { x: x - part * high * 0.5, y: 40 + Math.sin(part * Math.PI) * high, turn: moon.turn - 0.05 }));
      cue("bump");
    }
    kitten.act.eye = 1;
    yield* over(0.8, (part) => void (kitten.act.low = 1 - part));
    cue("mew");
    const push = (one: { x: number }, way: number, step: number, pace = 96) => {
      moon.x += pace * step * way;
      moon.turn += (pace * step * way) / 40;
      moon.y = 40;
      one.x = moon.x - way * 40;
    };
    const look = (step: number, waited: number) => {
      kitten.face = moon.x > kitten.x ? 1 : -1;
      kitten.act.head = 0.4;
      kitten.act.open = waited % 4 < 0.5 ? 1 : 0;
      if (waited % 4 < step) cue("mew");
    };
    const friend = yield* helper(["rabbit", "dog", "ox"], patience, look);
    const middle = () => places().width * 0.54;
    if (friend) {
      path.push("empurra");
      const gap = BODY[friend.beast].wide * 0.6 + 40;
      yield* bring(friend, () => moon.x, gap, 1, flies(friend) ? () => 30 : undefined);
      yield* talk(friend);
      cue("roll");
      const way = friend.x < moon.x ? 1 : -1;
      const end = way > 0 ? middle() : Math.max(90, moon.x - 90);
      for (let spent = 0; spent < 6 && (end - moon.x) * way > 4; ) {
        const step = yield;
        spent += step;
        push({ x: 0 }, way, step);
        friend.want = { head: 0.5, a: 1, air: flies(friend) ? 1 : 0 };
        friend.face = way;
        friend.x = moon.x - way * gap;
        friend.act.step += step * 6;
      }
    } else {
      path.push("gatinho");
      yield* leap(kitten, () => ({ x: moon.x - 64, y: 0 }), 50, 0.8);
      cue("roll");
      for (let spent = 0; spent < 6 && moon.x < middle(); ) {
        const step = yield;
        spent += step;
        push(kitten, 1, step, 80);
        kitten.x = moon.x - 62;
        kitten.face = 1;
        kitten.act.step += step * 9;
      }
      kitten.act.step = 0;
    }
    scenes++;

    const lift = (yield* helper(["giraffe", "owl", "bird"], patience * 0.8, (step, waited) => {
      look(step, waited);
      moon.turn += Math.sin(waited * 2) * 0.006;
    })) ?? (friend && !lost(friend) && flies(friend) ? friend : null);
    if (lift !== friend) free(friend);
    const up = () => places().moon;
    if (lift && flies(lift)) {
      path.push("voa");
      yield* bring(lift, () => moon.x, 0, 1, () => 96);
      cue("rise");
      for (let spent = 0; spent < 12 && !lost(lift); ) {
        const step = yield;
        spent += step;
        lift.want = { air: 1, head: -0.2 };
        const there = troupe.glide(lift, up().x, up().y + 52, step, 0.9);
        Object.assign(moon, { x: lift.x, y: lift.y - 52 });
        if (there) break;
      }
    } else if (lift) {
      // No ombro de quem é alto, ou aos saltos nas costas de quem é baixo: cada um sobe como pode.
      path.push("arremessa");
      const one = lift;
      yield* bring(one, () => moon.x, BODY[one.beast].wide * 0.5);
      const top = () => (one.beast === "giraffe" ? { x: one.x + 62 * one.face, y: 318 } : { x: seatOf(one).x, y: seatOf(one).y + 38 });
      yield* leap(moon, top, 60, 0.7);
      cue("lift");
      for (const high of [60, 120]) {
        const start = top();
        cue("lift");
        one.act.low = 0.5;
        yield* over(0.55 + high / 260, (part) => void Object.assign(moon, { x: start.x, y: start.y + Math.sin(part * Math.PI) * high, turn: moon.turn + 0.03 }));
      }
      one.act.low = 0.7;
      cue("rise");
      const start = { x: moon.x, y: moon.y };
      yield* over(1.9, (part) => void Object.assign(moon, { x: start.x + (up().x - start.x) * ease(part), y: start.y + (up().y - start.y) * (1 - (1 - part) ** 2.4), turn: moon.turn + 0.02 }));
    } else {
      // Sem ajuda, ela sobe como um balão, com o ar quente das chaminés.
      path.push("balão");
      cue("rise");
      const start = { x: moon.x, y: moon.y };
      yield* over(5.5, (part) => void Object.assign(moon, { x: start.x + (up().x - start.x) * ease(part) + Math.sin(part * 9) * 24 * (1 - part), y: start.y + (up().y - start.y) * ease(part) }));
    }
    Object.assign(moon, up());
    free(friend);
    free(lift);
    scenes++;
    // Com a lua no lugar, a cidade acorda janela por janela.
    goal = { ...goal, sparks: 1, bloom: 1 };
    yield* over(6, (part, step) => {
      const before = Math.floor(mood.windows * 12);
      goal.windows = mood.windows = part;
      if (Math.floor(part * 12) > before) cue("window");
      kitten.act.head = -0.3;
      moon.turn += step * 0.02;
    });
    cue("home");
    if (kitten.y < 10) yield* leap(kitten, () => ({ ...places().chimney }), 60, 0.9);
    yield* over(1.4, (part) => void (kitten.act.low = part));
    kitten.act.eye = 0;
    troupe.hush();
    yield* pause(3);
  }

  const play = { forest, sea, roofs }[scene]();
  play.next();
  return {
    mood,
    get props(): readonly Prop[] {
      return props;
    },
    get hint() {
      return hint;
    },
    /** Quantas viradas já aconteceram. */
    get scenes() {
      return scenes;
    },
    get ended() {
      return ended;
    },
    path,
    tick(seconds: number, hands: readonly Palm[]): Cue[] {
      cues = [];
      palms = hands;
      if (!ended) ended = play.next(seconds).done === true;
      for (const prop of props) prop.act.time += seconds;
      for (const key of Object.keys(mood) as (keyof Mood)[]) mood[key] += (goal[key] - mood[key]) * (1 - Math.exp(-seconds * (key === "windows" ? 9 : key === "rain" ? 1.3 : 0.8)));
      return cues;
    },
  };
}
export type Tale = ReturnType<typeof createTale>;
