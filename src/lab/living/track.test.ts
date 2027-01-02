import assert from "node:assert/strict";
import { test } from "node:test";
import { agree, createTrack, createWorld, extentOf, pyramidOf, type Frame, type Pose } from "./track.ts";

const [W, H] = [240, 180];
/** Uma mesa de mentira: manchas fixas no fundo e um objeto com desenho próprio na frente. */
const dots = (seed: number, count: number, spread: number) => {
  let value = seed;
  const next = () => (value = (value * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => ({ x: (next() - 0.5) * spread, y: (next() - 0.5) * spread, r: 3 + next() * 9, lum: next() }));
};
const [BACK, THING] = [dots(7, 120, 420), dots(99, 26, 74)];
/** As manchas pintadas uma vez só, em uma folha com três pontos por unidade: fotografar depois é barato. */
const sheet = (spots: ReturnType<typeof dots>, base: number, reach: number) => {
  const side = reach * 6;
  const data = new Float32Array(side * side).fill(base);
  for (const spot of spots)
    for (let y = Math.floor((spot.y - spot.r * 1.3 + reach) * 3); y <= (spot.y + spot.r * 1.3 + reach) * 3; y++)
      for (let x = Math.floor((spot.x - spot.r * 1.3 + reach) * 3); x <= (spot.x + spot.r * 1.3 + reach) * 3; x++) {
        const far = Math.hypot(x / 3 - reach - spot.x, y / 3 - reach - spot.y) / spot.r;
        if (far < 1.3 && x >= 0 && y >= 0 && x < side && y < side) data[y * side + x] += (spot.lum - data[y * side + x]) * Math.min(1, (1.3 - far) / 0.3);
      }
  return (x: number, y: number) => data[Math.round((y + reach) * 3) * side + Math.round((x + reach) * 3)] ?? base;
};
const [back, face] = [sheet(BACK, 0.35, 260), sheet(THING, 0.75, 40)];
/** `hand` cobre uma faixa da imagem, como alguém passando na frente. */
function shoot(view: Pose, { gone = false, light = 1, hand = -99 } = {}): Frame {
  const data = new Float32Array(W * H);
  const [cos, sin] = [Math.cos(-view.a) / view.r, Math.sin(-view.a) / view.r];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [dx, dy] = [x - view.x, y - view.y];
      const [u, v] = [dx * cos - dy * sin, dx * sin + dy * cos];
      const thing = !gone && Math.hypot(u, v) < 34;
      data[y * W + x] = (Math.abs(x - hand) < 16 ? 0.9 : thing ? face(u, v) : back(u, v)) * light;
    }
  return pyramidOf({ data, w: W, h: H });
}
/** A câmera na mão de alguém: `r` aqui é o tamanho, com 1 no começo. */
function walk(path: (at: number) => Pose, frames: number, options: (at: number) => Parameters<typeof shoot>[1] = () => ({})) {
  let was = shoot(path(0), options(0));
  const from = path(0);
  const track = createTrack(was, { x: from.x, y: from.y, r: 30, a: 0 });
  const world = createWorld();
  const errors: number[] = [];
  for (let at = 1; at < frames; at++) {
    const now = shoot(path(at), options(at));
    track.step(was, now, world(was, now));
    was = now;
    const real = path(at);
    errors.push(Math.hypot(track.pose.x - real.x, track.pose.y - real.y));
  }
  return { track, errors, real: path(frames - 1) };
}

test("o rosto fica no objeto enquanto a câmera anda, gira e chega perto", () => {
  const { track, errors, real } = walk((at) => ({ x: 120 + Math.sin(at / 14) * 45, y: 90 + Math.sin(at / 9) * 22, r: 1 + Math.sin(at / 25) * 0.3, a: Math.sin(at / 18) * 0.35 }), 120);
  assert.ok(Math.max(...errors) < 4, `erro ${Math.max(...errors)}`);
  assert.ok(Math.abs(track.pose.r / 30 - real.r) < 0.08 && Math.abs(track.pose.a - real.a) < 0.08, JSON.stringify([track.pose, real]));
});

test("a luz muda e o rosto não escorrega", () => {
  const { errors } = walk((at) => ({ x: 120 + at * 0.3, y: 90, r: 1, a: 0 }), 90, (at) => ({ light: 1 - Math.abs(Math.sin(at / 20)) * 0.45 }));
  assert.ok(Math.max(...errors) < 3, `erro ${Math.max(...errors)}`);
});

test("uma mão passa na frente e não leva o rosto embora", () => {
  const { track, real } = walk(() => ({ x: 120, y: 90, r: 1, a: 0 }), 70, (at) => ({ hand: at * 5 - 20 }));
  assert.ok(Math.hypot(track.pose.x - real.x, track.pose.y - real.y) < 3, JSON.stringify(track.pose));
  assert.ok(track.seen);
});

test("o objeto sai da vista e é reconhecido na volta", () => {
  const { track, real } = walk((at) => ({ x: 120 + Math.sin((at / 90) * Math.PI) * 210, y: 90, r: 1, a: 0 }), 100);
  assert.ok(track.seen);
  assert.ok(Math.hypot(track.pose.x - real.x, track.pose.y - real.y) < 4, JSON.stringify([track.pose, real]));
});

test("sem o objeto, ninguém é confundido com ele", () => {
  const { track } = walk(() => ({ x: 120, y: 90, r: 1, a: 0 }), 50, (at) => ({ gone: at > 10 }));
  assert.equal(track.seen, false);
});

test("a maioria decide como a cena andou", () => {
  const pairs = Array.from({ length: 20 }, (_, at) => [[at * 9, (at * 37) % 100], [at * 9 + (at % 4 ? 5 : 40), ((at * 37) % 100) - (at % 4 ? 2 : 30)]] as [[number, number], [number, number]]);
  const told = agree(pairs)!;
  assert.equal(told.kept.length, 15);
  assert.ok(Math.abs(told.shift.x - 5) < 0.01 && Math.abs(told.shift.y + 2) < 0.01);
});

test("o rosto tem o tamanho do que foi tocado, e o fundo não vira objeto", () => {
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) rgba.set(x >= 90 && x < 150 && y >= 50 && y < 130 ? [200 - x / 3, 70, 60, 255] : [90, 150, 170, 255], (y * W + x) * 4);
  assert.deepEqual(extentOf(rgba, W, H, 110, 90), { x: 119.5, y: 89.5, w: 60, h: 80 });
  assert.equal(extentOf(rgba, W, H, 20, 20), null);
});

test("uma parede lisa não tem retrato: o rosto anda com a cena, sai da vista e volta no lugar", () => {
  const wall = (x: number): Frame => {
    const data = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let at = 0; at < W; at++) data[y * W + at] = Math.abs(y - 90) < 34 && Math.abs(at - x) < 34 ? 0.6 : back(at - x, y - 90);
    return pyramidOf({ data, w: W, h: H });
  };
  const path = (at: number) => 120 + Math.sin((at / 80) * Math.PI) * 150;
  let was = wall(path(0));
  const track = createTrack(was, { x: 120, y: 90, r: 24, a: 0 });
  const world = createWorld();
  for (let at = 1; at <= 80; at++) {
    const now = wall(path(at));
    track.step(was, now, world(was, now));
    was = now;
  }
  assert.ok(track.seen && Math.hypot(track.pose.x - path(80), track.pose.y - 90) < 5 && Math.abs(track.pose.r / 24 - 1) < 0.1, JSON.stringify(track.pose));
});
