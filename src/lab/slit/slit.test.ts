import assert from "node:assert/strict";
import { test } from "node:test";
import { createReel, delayAt } from "./delay.ts";

test("em cima é agora e embaixo é o passado; do centro, vale a distância", () => {
  assert.equal(delayAt("down", 0.3, 0), 0);
  assert.equal(delayAt("down", 0.3, 1), 1);
  assert.equal(delayAt("side", 0.25, 0.9), 0.25);
  assert.equal(delayAt("out", 0.5, 0.5), 0);
  assert.ok(Math.abs(delayAt("out", 0, 0) - 1) < 1e-9);
});
test("a fila guarda os últimos quadros e nunca aponta para um que não existe", () => {
  const reel = createReel(4);
  assert.deepEqual([reel.push(), reel.push()], [0, 1]);
  assert.equal(reel.at(0), 1);
  assert.equal(reel.at(1), 0);
  assert.equal(reel.at(3), 0);
  for (let turn = 0; turn < 4; turn++) reel.push();
  assert.equal(reel.head, 1);
  assert.deepEqual([0, 1, 2, 3, 9].map(reel.at), [1, 0, 3, 2, 2]);
});
