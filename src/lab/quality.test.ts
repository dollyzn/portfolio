import assert from "node:assert/strict";
import { test } from "node:test";
import { createGovernor, tooSoon } from "./quality.ts";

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
test("muito lento, desce em poucos quadros, e não depois de dez segundos", () => {
  const governor = createGovernor(3);
  assert.equal(run(governor, 180, 16), 2);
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
/** Quantos quadros por segundo sobram em uma tela de `hertz`. */
const kept = (hertz: number) => {
  let [last, count] = [0, 0];
  for (let at = 1; at <= hertz; at++) {
    const now = (at * 1000) / hertz;
    if (last && tooSoon(now - last)) continue;
    [last, count] = [now, count + 1];
  }
  return count;
};
test("tela rápida não calcula em dobro, e tela comum não perde quadro", () => {
  assert.equal(kept(60), 60);
  assert.equal(kept(90), 90);
  assert.equal(kept(120), 60);
  assert.equal(kept(144), 72);
  assert.equal(kept(160), 80);
});
