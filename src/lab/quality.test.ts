import assert from "node:assert/strict";
import { test } from "node:test";
import { createGovernor } from "./quality.ts";

const run = (governor: ReturnType<typeof createGovernor>, ms: number, frames: number) => Array.from({ length: frames }, () => governor.feed(ms)).filter(Boolean).length;

test("em 60 fps, a qualidade fica como está", () => {
  const governor = createGovernor(3);
  assert.equal(run(governor, 16.7, 600), 0);
  assert.equal(governor.level, 0);
});
test("em aparelho lento, desce um nível por vez e para no último", () => {
  const governor = createGovernor(3);
  assert.equal(run(governor, 40, 45), 1);
  assert.equal(governor.level, 1);
  run(governor, 40, 900);
  assert.equal(governor.level, 2);
});
test("uma engasgada ou uma troca de aba não contam", () => {
  const governor = createGovernor(3);
  run(governor, 16.7, 40);
  governor.feed(120);
  governor.feed(4000);
  run(governor, 16.7, 200);
  assert.equal(governor.level, 0);
});
test("pausas muito longas em sequência também derrubam a qualidade", () => {
  const governor = createGovernor(2);
  assert.deepEqual([400, 400, 400, 400].map((ms) => governor.feed(ms)), [false, false, false, true]);
  assert.equal(governor.level, 1);
});
