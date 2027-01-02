import type { Gait } from "./kind.ts";

/** O mundo em medidas: o prado, o mar na frente dele e o céu em cima. A folha de papel tem altura 1. */
export type Land = { /** Meia largura do que se vê. */ wide: number; field: readonly [back: number, front: number]; /** As raias do mar, uma entre cada duas tiras de onda. */ sea: readonly number[]; sky: readonly [low: number, high: number] };
export type Point = { x: number; y: number; z: number };
export type Meeting = "dance" | "greet" | "chase" | "leap";
export type Beast = Point & {
  id: number;
  gait: Gait;
  /** Altura dele no mundo. */
  size: number;
  ratio: number;
  /** Para onde o desenho olha: 1 é a direita. */
  face: 1 | -1;
  round: number;
  vx: number;
  vy: number;
  vz: number;
  /** De -1 a 1: o lado de papel que se vê. Em 1, como foi desenhado. */
  turn: number;
  way: 1 | -1;
  goal: Point | null;
  rest: number;
  pace: number;
  beat: number;
  stretch: number;
  spring: number;
  lean: number;
  joy: number;
  held: boolean;
  /** Quem ele está seguindo, e por quanto tempo ainda. */
  friend: number | null;
  since: number;
  /** Até quando não repara em mais ninguém. */
  shy: number;
  seed: number;
  /** Nadador que acabou de cruzar a água. */
  wet: boolean;
};
export type Told = { onMeet(a: Beast, b: Beast, how: Meeting): void; onStep(beast: Beast): void; onSplash(beast: Beast, hard: number): void; onLand(beast: Beast, hard: number): void };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const FAST: Record<Gait, number> = { walk: 0.3, fly: 0.46, swim: 0.36, crawl: 0.13, hop: 0.34, roll: 0.42 };
const GRAVITY = 3.4;
/** O chão de cada um: os nadadores ficam com a barriga na água. */
export const SUNK = 0.2;

export const createBeast = (from: Pick<Beast, "id" | "gait" | "size" | "ratio" | "face" | "round"> & Partial<Point>, seed: number): Beast => ({
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, turn: 1, way: from.face, goal: null, rest: 0.5 + seed, pace: 0, beat: seed * 4, stretch: 1, spring: 0, lean: 0, joy: 0, held: false, friend: null, since: 0, shy: 2 + seed * 3, seed, wet: from.gait === "swim", ...from,
});

/** A raia mais perto. */
export const laneOf = (z: number, { sea }: Pick<Land, "sea">) => sea.reduce((old, one) => (Math.abs(one - z) < Math.abs(old - z) ? one : old));

/** Um lugar qualquer onde ele se sente em casa. */
export function spotFor({ gait, size, ratio, seed }: Beast, { wide, field, sea, sky }: Land, chance = Math.random): Point {
  const room = Math.max(0.1, wide - size * ratio * 0.5);
  const x = (chance() * 2 - 1) * room;
  if (gait === "swim") return { x, y: -SUNK * size, z: sea[Math.floor(((seed * 3.7 + chance() * 0.4) % 1) * sea.length)] };
  const z = field[0] + (field[1] - field[0]) * chance();
  return { x, y: gait === "fly" ? sky[0] + (sky[1] - sky[0]) * chance() : 0, z };
}

/** Um instante da vida de todos. Nada aqui desenha: só diz onde cada um está e o que o corpo faz. */
export function live(herd: readonly Beast[], seconds: number, clock: number, land: Land, { onMeet, onStep, onSplash, onLand }: Told, { still = false, chance = Math.random } = {}) {
  const ease = (speed: number) => 1 - Math.exp(-seconds * speed);
  for (const one of herd) {
    const { gait, size } = one;
    const swims = gait === "swim";
    const flies = gait === "fly";
    const ground = swims ? -SUNK * size : 0;
    // Bicho pequeno dá dois passos enquanto o grande dá um, mas sempre no tempo da música.
    const tempo = flies ? 2 : size < 0.36 ? 2 : 1;
    const before = one.beat;
    one.beat = clock * tempo + one.seed * (flies || swims ? 3 : 0);
    one.joy = Math.max(0, one.joy - seconds * 0.9);
    one.since -= seconds;
    one.shy -= seconds;

    // A mola do corpo: aterrissar achata, pular estica.
    one.spring += ((1 - one.stretch) * 190 - one.spring * 13) * seconds;
    one.stretch = clamp(one.stretch + one.spring * seconds, 0.55, 1.5);

    if (one.held) {
      one.pace = 1;
      one.lean += (clamp(-one.vx * 0.5, -0.8, 0.8) - one.lean) * ease(9);
      continue;
    }

    const mate = one.friend === null ? null : herd.find(({ id }) => id === one.friend);
    if (one.friend !== null && (one.since < 0 || !mate)) one.friend = null;
    else if (mate) one.goal = { x: mate.x - mate.way * (mate.size * mate.ratio + size * one.ratio) * 0.55, y: flies ? mate.y + 0.3 : ground, z: swims ? one.z : clamp(mate.z + 0.03, ...land.field) };
    if (!one.goal) {
      one.rest -= seconds;
      if (one.rest < 0) one.goal = spotFor(one, land, chance);
    }

    const air = one.y > ground + 0.004 || one.vy > 0;
    let [wantX, wantZ] = [0, 0];
    if (one.goal) {
      const [dx, dy, dz] = [one.goal.x - one.x, one.goal.y - one.y, one.goal.z - one.z];
      const far = Math.hypot(dx, dz, flies ? dy * 0.6 : 0);
      const speed = FAST[gait] * (0.75 + size * 0.6) * (still ? 0.55 : 1) * Math.min(1, far * 4) * (one.friend !== null || one.joy > 0.4 ? 1.35 : 1);
      if (far < 0.05) {
        one.goal = null;
        one.rest = 0.6 + chance() * 2.6;
      } else [wantX, wantZ] = [(dx / far) * speed, (dz / far) * speed * 0.8];
      if (flies) one.vy += (clamp(dy * 1.4, -0.4, 0.4) - one.vy) * ease(2.4);
      if (Math.abs(dx) > 0.03) one.way = dx > 0 ? 1 : -1;
    } else if (flies) one.vy += (Math.sin(clock * 1.3 + one.seed * 9) * 0.05 - one.vy) * ease(3);

    if (gait === "hop") {
      // Só anda no ar. No chão, junta força e espera a batida.
      if (!air) {
        [one.vx, one.vz] = [one.vx * (1 - ease(20)), one.vz * (1 - ease(20))];
        if (one.goal && Math.floor(one.beat) !== Math.floor(before)) {
          one.vy = (still ? 0.5 : 0.85) + size * 0.5;
          [one.vx, one.vz] = [wantX * 1.9, wantZ * 1.9];
          one.spring += 3;
          onStep(one);
        } else if (one.goal) one.stretch += (0.88 - one.stretch) * ease(6) * (one.beat % 1);
      }
    } else if (!air || flies || swims) {
      const grip = ease(flies ? 2.2 : swims ? 2.8 : 7);
      one.vx += (wantX - one.vx) * grip;
      one.vz += (wantZ - one.vz) * grip;
    }
    if (!flies) {
      if (air) one.vy -= GRAVITY * seconds;
      if (swims && !air) one.y = ground + Math.sin(clock * 1.7 + one.seed * 8) * 0.016;
    }
    one.x += one.vx * seconds;
    one.z += one.vz * seconds;
    if (flies || air) one.y += one.vy * seconds;
    if (!flies && one.y < ground && one.vy < 0) {
      const hard = clamp(-one.vy / 2, 0, 1);
      [one.y, one.vy] = [ground, 0];
      one.spring -= 2 + hard * 5;
      if (swims) onSplash(one, hard);
      else onLand(one, hard);
    }
    const room = Math.max(0.05, land.wide - size * one.ratio * 0.35);
    if (Math.abs(one.x) > room) one.x += (clamp(one.x, -room, room) - one.x) * ease(5);

    const moving = Math.hypot(one.vx, one.vz);
    const full = FAST[gait] * 0.8;
    one.pace += (clamp(moving / full, flies ? 0.55 : 0, 1) - one.pace) * ease(6);
    if (gait === "roll") one.lean -= (one.vx * seconds) / Math.max(0.06, size * 0.46);
    else one.lean += (clamp(flies ? -one.vx * 0.5 : 0, -0.35, 0.35) - one.lean) * ease(5);
    one.turn += (one.way * one.face - one.turn) * ease(7);
    if ((gait === "walk" || gait === "crawl") && one.pace > 0.4 && Math.floor(one.beat) !== Math.floor(before)) onStep(one);
  }
  // Quem se encontra repara no outro.
  for (let a = 0; a < herd.length; a++)
    for (let b = a + 1; b < herd.length; b++) {
      const [one, two] = [herd[a], herd[b]];
      if (one.held || two.held || one.shy > 0 || two.shy > 0) continue;
      const reach = (one.size * Math.max(0.6, one.ratio) + two.size * Math.max(0.6, two.ratio)) * 0.55 + 0.12;
      if (Math.abs(one.x - two.x) > reach || Math.hypot(one.x - two.x, one.z - two.z) > reach * 1.9) continue;
      onMeet(one, two, meet(one, two, land, chance));
    }
}

/** O que acontece quando dois se encontram. Depende de quem são, e não só da sorte. */
export function meet(one: Beast, two: Beast, land: Land, chance = Math.random): Meeting {
  const [small, big] = one.size < two.size ? [one, two] : [two, one];
  for (const [me, other] of [[one, two], [two, one]] as const) {
    me.shy = 5 + chance() * 5;
    me.way = other.x > me.x ? 1 : -1;
    me.joy = 1;
    me.goal = null;
    me.rest = 1.3 + chance();
  }
  const jump = (who: Beast, force: number) => {
    who.vy = force;
    who.spring += 3;
  };
  const lands = (who: Beast) => who.gait !== "fly" && who.gait !== "swim";
  if ((one.gait === "swim") !== (two.gait === "swim")) {
    const fish = one.gait === "swim" ? one : two;
    jump(fish, 1.5);
    return "leap";
  }
  if (lands(one) && lands(two) && big.size > small.size * 1.5) {
    // O pequeno foge, e o grande vai atrás, só para brincar.
    const away = small.x >= big.x ? 1 : -1;
    small.goal = { x: clamp(small.x + away * 1.2, -land.wide * 0.9, land.wide * 0.9), y: 0, z: clamp(small.z + (chance() - 0.5) * 0.6, ...land.field) };
    [big.friend, big.since] = [small.id, 4.5];
    jump(small, 0.9);
    return "chase";
  }
  if (one.gait === two.gait) {
    if (lands(one)) [one, two].forEach((who) => jump(who, 0.95));
    [small.friend, small.since] = [big.id, 7];
    return "dance";
  }
  if (lands(one)) jump(one, 0.6);
  if (lands(two)) jump(two, 0.8);
  if (chance() > 0.5) [small.friend, small.since] = [big.id, 5];
  return "greet";
}

/** Alguém tocou nele. */
export function cheer(one: Beast) {
  one.joy = 1;
  one.vy = one.gait === "swim" ? 1.6 : one.gait === "fly" ? 0.5 : 1.15;
  one.spring += 4;
  one.rest = Math.max(one.rest, 0.8);
}

/** Alguém chamou de um ponto do chão: todos vão ver, cada um no seu canto. */
export function call(herd: readonly Beast[], { x, z }: { x: number; z: number }, land: Land) {
  herd.forEach((one, at) => {
    const angle = at * 2.4;
    const gap = 0.12 + Math.sqrt(at) * 0.16;
    const [wide, room] = [Math.cos(angle) * gap, land.wide * 0.94];
    one.friend = null;
    one.shy = Math.max(one.shy, 2.5);
    one.goal =
      one.gait === "swim"
        ? { x: clamp(x + wide, -room, room), y: 0, z: laneOf(one.z, land) }
        : { x: clamp(x + wide, -room, room), y: one.gait === "fly" ? land.sky[0] + 0.1 * (at % 3) : 0, z: clamp(z + Math.sin(angle) * gap * 0.6, ...land.field) };
  });
}
