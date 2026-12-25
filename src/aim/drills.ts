import type { GunId, RoundResult } from "./progress.ts";

/**
 * O treino de cada arma, só com números: onde o alvo está, quando a rodada
 * acaba e quanto ela valeu. Quem desenha e decide se o tiro pegou é o motor.
 * Todo tempo é o relógio do jogo, em ms, que para junto com a pausa.
 */
export type Target = { x: number; y: number; z: number; r: number; visible: boolean };

export type Drill = {
  readonly target: Target;
  readonly hits: number;
  readonly misses: number;
  /** O que falta: segundos na submetralhadora, balas no rifle, alvos nas outras. */
  readonly left: number;
  readonly done: boolean;
  /** Pode atirar agora? */
  ready(now: number): boolean;
  step(now: number, onTarget: boolean, firing: boolean): void;
  shoot(now: number, hit: boolean): void;
  /** Quanto o próximo tiro empurra a mira, em radianos: lado e cima. */
  recoil(): readonly [number, number];
  result(): RoundResult;
};

type Random = () => number;
type Options = {
  now: number;
  reach: number;
  random?: Random;
  /** Os alvos são robôs em pé: só a cabeça conta, sempre na mesma altura, e eles não param quietos. */
  bots?: boolean;
};

export const PISTOL_TARGETS = 20;
export const SMG_SECONDS = 20;
export const MAGS = 3;
export const MAG_SIZE = 20;
export const CROSSINGS = 8;
/** O vão da porta da sniper: distância e meia largura, em metros. */
export const DOOR = { z: -9.3, half: 0.85, behind: -12 } as const;
/** A cabeça de um robô: altura e raio. */
export const HEAD = { y: 1.72, r: 0.23 } as const;
/** Quem pega o jeito do recuo gasta o pente em 2 s. Quem atira de um em um não dá tempo. */
const MAG_TIME = 2900;
const MAG_PAUSE = 550;
const BOLT = 850;

const between = (random: Random, low: number, high: number) => low + (high - low) * random();
const mean = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);
const still = [0, 0] as const;

function pistol({ now, reach, random = Math.random, bots = false }: Options): Drill {
  const times: number[] = [];
  let misses = 0;
  let born = now;
  let last = now;
  /** O robô anda de lado, para de repente e volta: a hora de atirar é quando ele para. */
  let speed = 0;
  let turn = 0;
  const target: Target = { x: 0, y: 1.8, z: -10, r: 0.34, visible: true };
  const place = (at: number) => {
    const { x, y, z } = target;
    do {
      target.x = between(random, -reach, reach);
      target.y = between(random, 1.3, 3.7);
      target.z = between(random, -12.5, -9);
    } while (Math.hypot(target.x - x, target.y - y, target.z - z) < 1.6);
    target.r = between(random, 0.26, 0.42);
    if (bots) {
      Object.assign(target, HEAD);
      speed = 0;
      turn = at + between(random, 250, 700);
    }
    born = at;
  };
  place(now);
  return {
    target,
    get hits() { return times.length; },
    get misses() { return misses; },
    get left() { return PISTOL_TARGETS - times.length; },
    get done() { return times.length === PISTOL_TARGETS; },
    ready: () => true,
    step(at) {
      const delta = at - last;
      last = at;
      if (!bots) return;
      if (at >= turn) {
        speed = speed ? 0 : between(random, 1.4, 2.4) * (target.x > reach * 0.6 || (target.x > -reach * 0.6 && random() < 0.5) ? -1 : 1);
        turn = at + between(random, 350, 800);
      }
      target.x = Math.min(reach, Math.max(-reach, target.x + (speed * delta) / 1000));
    },
    shoot(at, hit) {
      if (!hit) return void misses++;
      times.push(at - born);
      if (times.length < PISTOL_TARGETS) place(at);
      else target.visible = false;
    },
    recoil: () => still,
    result: () => ({ gun: "pistol", hits: times.length, misses, accuracy: times.length / Math.max(1, times.length + misses), avg: mean(times), best: times.length ? Math.min(...times) : null, series: times }),
  };
}

function smg({ now, reach, random = Math.random, bots = false }: Options): Drill {
  const total = SMG_SECONDS * 1000;
  const target: Target = { x: 0, y: 2, z: -10, r: 0.42, visible: true, ...(bots && HEAD) };
  let last = now;
  let elapsed = 0;
  let on = 0;
  let run = 0;
  let longest = 0;
  const bySecond = Array.from({ length: SMG_SECONDS }, () => 0);
  let speedX = 2.4;
  let speedY = 0;
  let turn = now;
  return {
    target,
    get hits() { return Math.round((on / Math.max(1, elapsed)) * 100); },
    misses: 0,
    get left() { return Math.ceil((total - elapsed) / 1000); },
    get done() { return elapsed >= total; },
    ready: () => true,
    step(at, onTarget, firing) {
      const delta = Math.min(at - last, total - elapsed);
      last = at;
      elapsed += delta;
      if (onTarget && firing) {
        on += delta;
        bySecond[Math.min(SMG_SECONDS - 1, Math.floor((elapsed - delta / 2) / 1000))] += delta / 1000;
        run += delta;
        longest = Math.max(longest, run);
      } else run = 0;
      // Muda de ideia de repente, como gente: nada de ir e vir previsível.
      if (at >= turn) {
        turn = at + between(random, 450, 1300);
        speedX = between(random, 1.5, 3.4) * (random() < 0.5 ? -1 : 1);
        speedY = bots ? 0 : between(random, -0.9, 0.9);
      }
      target.x += (speedX * delta) / 1000;
      target.y += (speedY * delta) / 1000;
      if (Math.abs(target.x) > reach) {
        target.x = Math.sign(target.x) * reach;
        speedX = -speedX;
      }
      if (target.y < 1.3 || target.y > 3.3) {
        target.y = Math.min(3.3, Math.max(1.3, target.y));
        speedY = -speedY;
      }
    },
    shoot: () => {},
    recoil: () => still,
    result: () => ({ gun: "smg", hits: on > 0 ? 1 : 0, misses: 0, accuracy: on / total, avg: null, best: longest / 1000, series: bySecond.map((part) => Math.min(1, part)) }),
  };
}

/** Sobe reto, puxa para a direita e volta para a esquerda: sempre igual, para dar para decorar. */
export function spray(shot: number): readonly [number, number] {
  const up = shot < 2 ? 0.008 : shot < 9 ? 0.017 : 0.006;
  const side = shot < 5 ? 0 : shot < 11 ? -0.012 : 0.013;
  return [side, up];
}

function rifle({ reach, random = Math.random }: Options): Drill {
  const mags = Array.from({ length: MAGS }, () => ({ fired: 0, hits: 0 }));
  const byBullet = Array.from({ length: MAG_SIZE }, () => 0);
  const target: Target = { x: 0, y: 1.75, z: -9.5, r: 0.36, visible: true };
  const side = Math.min(reach, 2.6);
  let mag = 0;
  let opened: number | null = null;
  let next: number | null = null;
  let done = false;
  const fired = () => mags.reduce((sum, one) => sum + one.fired, 0);
  const hits = () => mags.reduce((sum, one) => sum + one.hits, 0);
  return {
    target,
    get hits() { return hits(); },
    get misses() { return fired() - hits(); },
    get left() { return next === null && !done ? MAG_SIZE - mags[mag].fired : 0; },
    get done() { return done; },
    ready: () => next === null && !done,
    step(at) {
      if (next === null && opened !== null && (mags[mag].fired === MAG_SIZE || at - opened > MAG_TIME)) next = at + MAG_PAUSE;
      if (next === null || at < next) return;
      next = opened = null;
      if (++mag === MAGS) {
        done = true;
        mag = MAGS - 1;
        target.visible = false;
        return;
      }
      target.x = between(random, 0.4, 1) * side * (mag % 2 ? 1 : -1);
      target.y = between(random, 1.5, 2);
    },
    shoot(at, hit) {
      opened ??= at;
      const bullet = mags[mag].fired++;
      if (!hit) return;
      mags[mag].hits++;
      byBullet[bullet] += 1 / MAGS;
    },
    recoil: () => spray(mags[mag].fired),
    // Bala que ficou no pente conta: senão bastava dar um tiro só.
    result: () => ({ gun: "rifle", hits: hits(), misses: MAGS * MAG_SIZE - hits(), accuracy: hits() / (MAGS * MAG_SIZE), avg: null, best: Math.max(...mags.map((one) => one.hits)), series: byBullet }),
  };
}

function sniper({ now, random = Math.random, bots = false }: Options): Drill {
  const times: number[] = [];
  const series: (number | null)[] = [];
  const target: Target = { x: -9, y: 1.7, z: DOOR.behind, r: bots ? HEAD.r : 0.34, visible: false };
  /** Até onde dá para ver atrás da porta. */
  const edge = (DOOR.half * DOOR.behind) / DOOR.z;
  let misses = 0;
  let crossed = 0;
  let bolt = 0;
  let speed = 5;
  let start = 0;
  let seen = 0;
  const wait = (at: number) => {
    target.visible = false;
    start = at + between(random, 800, 2600);
    speed = between(random, 3.6, 5.2) * (random() < 0.5 ? -1 : 1);
    target.y = bots ? HEAD.y : between(random, 1.4, 2.1);
    target.x = -Math.sign(speed) * (edge + 2);
    seen = start + ((2 - target.r) / Math.abs(speed)) * 1000;
  };
  wait(now);
  const over = (at: number) => {
    crossed++;
    if (crossed < CROSSINGS) wait(at);
    else target.visible = false;
  };
  return {
    target,
    get hits() { return times.length; },
    get misses() { return misses; },
    get left() { return CROSSINGS - crossed; },
    get done() { return crossed === CROSSINGS; },
    ready: (at) => at >= bolt,
    step(at) {
      if (crossed === CROSSINGS || at < start) return;
      target.visible = true;
      target.x = -Math.sign(speed) * (edge + 2) + (speed * (at - start)) / 1000;
      if (target.x * Math.sign(speed) > edge + target.r) {
        misses++;
        series.push(null);
        over(at);
      }
    },
    shoot(at, hit) {
      bolt = at + BOLT;
      if (!hit) return void misses++;
      times.push(Math.max(0, at - seen));
      series.push(times[times.length - 1]);
      over(at);
    },
    recoil: () => still,
    result: () => ({ gun: "sniper", hits: times.length, misses, accuracy: times.length / Math.max(1, times.length + misses), avg: mean(times), best: times.length ? Math.min(...times) : null, series }),
  };
}

const DRILLS: Record<GunId, (options: Options) => Drill> = { pistol, smg, rifle, sniper };
export const startDrill = (gun: GunId, options: Options) => DRILLS[gun](options);
