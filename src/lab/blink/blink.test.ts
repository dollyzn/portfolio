import assert from "node:assert/strict";
import { test } from "node:test";
import { createLids } from "./lids.ts";
import { BLINKS, STORY } from "./story.ts";

/** Uma gravação a 30 quadros por segundo: o nível de sempre e piscadas de 150 ms. */
function watch(rest: number, blinks: number[], seconds: number, peak = 0.75, only?: "left") {
  const lids = createLids();
  const seen: number[] = [];
  for (let at = 0; at < seconds * 1000; at += 33) {
    const near = Math.min(...blinks.map((when) => Math.abs(at - when * 1000 - 75)), 1e9);
    const value = near < 90 ? rest + (peak - rest) * (1 - near / 180) : rest + Math.sin(at / 170) * 0.03;
    if (lids.see(value, only ? rest : value, at)) seen.push(at / 1000);
  }
  return seen;
}

test("conta cada piscada uma vez, no começo dela", () => {
  const seen = watch(0.08, [1, 2.5, 4], 6);
  assert.equal(seen.length, 3);
  seen.forEach((at, index) => assert.ok(Math.abs(at - [1, 2.5, 4][index]) < 0.1, String(at)));
});
test("quem tem os olhos mais fechados também é entendido", () => assert.equal(watch(0.32, [1.5, 3], 5, 0.8).length, 2));
test("piscar um olho só não conta", () => assert.equal(watch(0.08, [1, 2], 4, 0.8, "left").length, 0));
test("olhar para baixo por um tempo não vira uma fila de piscadas", () => {
  const lids = createLids();
  let seen = 0;
  for (let at = 0; at < 12_000; at += 33) if (lids.see(at > 2000 && at < 9000 ? 0.45 : 0.08, at > 2000 && at < 9000 ? 0.45 : 0.08, at)) seen++;
  assert.ok(seen <= 3, String(seen));
});
test("cada piscada muda alguma coisa, e a história termina dentro da casa", () => {
  for (let at = 1; at < STORY.length; at++) assert.notDeepEqual(STORY[at], STORY[at - 1]);
  assert.equal(BLINKS, 10);
  assert.equal(STORY.at(-1)!.place, "room");
});
