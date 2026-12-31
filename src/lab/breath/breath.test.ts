import assert from "node:assert/strict";
import { test } from "node:test";
import { createBreath, listen } from "./blow.ts";
import { headOf, RIPE, seedsOf } from "./plant.ts";

const HERTZ = 47;
const wave = (size: number) => Array.from({ length: 256 }, (_, at) => Math.sin(at * 0.4) * size);
/** Um sopro: tudo forte nos graves e caindo aos poucos. */
const hiss = Array.from({ length: 512 }, (_, at) => Math.max(0, 215 - at * 1.4 + Math.sin(at * 7) * 8));
/** Uma vogal: silêncio com picos nos harmônicos. */
const voice = Array.from({ length: 512 }, (_, at) => (at % 5 === 3 && at < 40 ? 230 : 40));

test("sopro é chiado, e voz não é", () => {
  assert.ok(listen(wave(0.3), hiss, HERTZ).flat > 0.3, String(listen(wave(0.3), hiss, HERTZ).flat));
  assert.ok(listen(wave(0.3), voice, HERTZ).flat < 0.2, String(listen(wave(0.3), voice, HERTZ).flat));
});
test("a força sobe com o sopro e cai quando ele para", () => {
  const breath = createBreath();
  const blow = listen(wave(0.4), hiss, HERTZ);
  let force = 0;
  for (let at = 0; at < 20; at++) force = breath(blow, 1 / 60);
  assert.ok(force > 0.6, String(force));
  for (let at = 0; at < 120; at++) force = breath({ level: 0.005, flat: 0.4 }, 1 / 60);
  assert.equal(force, 0);
});
test("falar alto não solta as sementes", () => {
  const breath = createBreath();
  const talk = listen(wave(0.4), voice, HERTZ);
  for (let at = 0; at < 60; at++) assert.equal(breath(talk, 1 / 60), 0);
});
test("em lugar barulhento, o que era ruído de fundo deixa de contar", () => {
  const breath = createBreath();
  // Um ventilador: chiado baixo e constante, que logo no começo passaria por sopro fraco.
  for (let at = 0; at < 600; at++) breath({ level: 0.034, flat: 0.5 }, 1 / 60);
  assert.equal(breath({ level: 0.06, flat: 0.5 }, 1 / 60), 0);
});

test("as sementes se espalham pela bola toda, sem buraco", () => {
  const seeds = seedsOf(160);
  assert.equal(seeds.length, 160);
  for (const { x, y, z } of seeds) assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9);
  const sum = seeds.reduce((all, { x, y, z }) => [all[0] + x, all[1] + y, all[2] + z], [0, 0, 0]);
  assert.ok(Math.hypot(...sum) / 160 < 0.05);
});
test("sem sementes, a flor nasce de novo: fecha, abre amarela e vira bola", () => {
  assert.deepEqual(headOf(0), { bud: 0, petals: 0, puff: 0 });
  assert.ok(headOf(RIPE * 0.45).petals > 0.6);
  assert.deepEqual(headOf(RIPE), { bud: 0, petals: 0, puff: 1 });
  assert.equal(headOf(RIPE * 5).puff, 1);
});
