import assert from "node:assert/strict";
import { test } from "node:test";
import { BEASTS, CALM, createVisit, inkAt, SHY } from "./visit.ts";

const wait = (visit: ReturnType<typeof createVisit>, seconds: number) => {
  const came: string[] = [];
  for (let at = 0; at < Math.round(seconds * 20); at++) came.push(...visit.step(0.05));
  return came;
};

test("cada bicho tem a sua vez, e a onça é a última, aos dois minutos", () => {
  const visit = createVisit();
  assert.deepEqual(wait(visit, 119), BEASTS.slice(0, -1));
  assert.deepEqual(wait(visit, 2), ["jaguar"]);
  assert.equal(SHY.jaguar, 120);
  assert.equal(visit.next, null);
  BEASTS.slice(1).forEach((id, at) => assert.ok(SHY[id] > SHY[BEASTS[at]]));
});
test("um movimento espanta todo mundo e a paciência recomeça", () => {
  const visit = createVisit();
  wait(visit, 30);
  const there = visit.here.map(({ id }) => id);
  assert.equal(there.length, 5);
  assert.deepEqual(visit.scare(), there);
  assert.equal(visit.patience, 0);
  // O segundo susto seguido não acha ninguém.
  assert.deepEqual(visit.scare(), []);
  wait(visit, 1);
  assert.equal(visit.here.length, 0);
  assert.ok(visit.best > 29);
  assert.deepEqual(wait(visit, CALM + 1), ["butterflies"]);
});
test("quem chega vai de 0 a 1 e fica", () => {
  const visit = createVisit();
  wait(visit, 12);
  for (const { part, away } of visit.here) assert.ok(part > 0 && part <= 1 && !away);
  assert.equal(visit.here[0].part, 1);
});
test("as tintas entram uma depois da outra e nunca passam do papel", () => {
  for (const name of ["leaf", "water", "sun", "night"] as const) assert.deepEqual([inkAt(name, 0), inkAt(name, 500)], [0, 1]);
  assert.ok(inkAt("leaf", 15) > inkAt("water", 15) && inkAt("sun", 60) > inkAt("night", 60));
});
