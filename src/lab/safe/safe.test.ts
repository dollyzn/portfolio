import assert from "node:assert/strict";
import { test } from "node:test";
import { facingOf, spinOf } from "../senses/facing.ts";
import { createLock, distance, forceAt, NOTCHES, PINS } from "./lock.ts";

/** Uma marca de cada vez, com um respiro entre elas, como em uma tecla. */
const go = (lock: ReturnType<typeof createLock>, by: number, pause = 1 / 20) =>
  Array.from({ length: Math.abs(by) }, () => {
    const clicks = lock.turn(Math.sign(by));
    lock.tick(pause);
    return clicks;
  }).flat();

test("cada marca dá um clique, e o mais fundo é o do número certo", () => {
  const lock = createLock(() => 0.5);
  const clicks = go(lock, NOTCHES);
  assert.equal(clicks.length, NOTCHES);
  const deepest = clicks.reduce((best, one) => (one.force > best.force ? one : best));
  assert.equal(deepest.notch, lock.code[0]);
  assert.ok(forceAt(lock.code[0] + 1, lock.code[0]) > forceAt(lock.code[0] + 6, lock.code[0]));
});
test("girando para trás, os cliques vêm na ordem inversa", () => {
  const lock = createLock(() => 0.5);
  go(lock, 5);
  assert.deepEqual(go(lock, -3).map(({ notch }) => notch), [4, 3, 2]);
});
test("passar pelo número não basta: é preciso parar nele", () => {
  const lock = createLock(() => 0.31);
  go(lock, lock.code[0]);
  assert.equal(lock.tick(0.2), false);
  go(lock, 1);
  assert.equal(lock.tick(2), false);
  go(lock, -1);
  assert.equal(lock.tick(0.5), true);
  // Ficar parado não derruba o próximo, mesmo que o número fosse vizinho.
  assert.equal(lock.tick(5), false);
});
test("a mão que treme em cima do número também abre", () => {
  const lock = createLock(() => 0.31);
  go(lock, lock.code[0]);
  let fell = false;
  for (let at = 0; at < 60; at++) {
    lock.turn(at % 2 ? 0.2 : -0.2);
    fell ||= lock.tick(1 / 60);
  }
  assert.ok(fell);
});
test("depressa demais, os cliques não contam nada", () => {
  const lock = createLock(() => 0.31);
  assert.ok(go(lock, lock.code[0], 1 / 120).slice(-3).every(({ force }) => force < 0.2));
});
test("todo segredo se abre, com os números longe uns dos outros", () => {
  let seed = 3;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let round = 0; round < 200; round++) {
    const lock = createLock(random);
    for (let pin = 0; pin < PINS; pin++) {
      for (let other = 0; other < pin; other++) assert.ok(distance(lock.code[pin], lock.code[other]) >= 11);
      const way = lock.code[pin] - (((Math.round(lock.position) % NOTCHES) + NOTCHES) % NOTCHES);
      go(lock, way);
      assert.ok(lock.tick(1));
    }
    assert.ok(lock.open);
    assert.deepEqual(lock.turn(4), []);
  }
});
test("girar o aparelho mede igual deitado na mesa e em pé na mão", () => {
  assert.ok(Math.abs(spinOf(facingOf(80, 0, 0), facingOf(60, 0, 0)) - 20) < 1e-6);
  // Em pé, girar no plano da tela mexe em beta e gamma juntos.
  const standing = facingOf(0, 90, 0);
  assert.ok(Math.abs(standing.up[2] - 1) < 1e-9);
  const leaned = { right: [Math.cos(0.3), 0, -Math.sin(0.3)], up: [Math.sin(0.3), 0, Math.cos(0.3)], out: standing.out } as const;
  assert.ok(Math.abs(spinOf(standing, leaned) - (0.3 * 180) / Math.PI) < 1e-6);
});
