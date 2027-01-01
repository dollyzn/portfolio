import assert from "node:assert/strict";
import { test } from "node:test";
import { facingOf } from "../senses/facing.ts";
import { aimOf, centreOn, nudge, wallOf } from "./aim.ts";
import { createMuseum, FINDS, GRAPES, HOME, WORKS, type Beam, type Happening } from "./museum.ts";

const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const AWAY: Beam = { x: -2000, y: 0, on: true };

test("deitado na mão, o celular aponta com o topo; em pé, com as costas", () => {
  const flat = centreOn(facingOf(0, 10, 0));
  assert.equal(flat.nose, "top");
  assert.equal(centreOn(facingOf(0, 85, 0)).nose, "back");
  // Virar o pulso para a direita leva a luz para a direita, e levantar leva para cima.
  const right = aimOf(facingOf(340, 10, 0), flat);
  assert.ok(right.yaw > 15 && Math.abs(right.pitch) < 2);
  assert.ok(aimOf(facingOf(0, 30, 0), flat).pitch > 15);
  const wall = wallOf(right, { x: 1500, y: 430 });
  assert.ok(wall.x > 2000 && Math.abs(wall.y - 430) < 50);
});

test("passar do norte não joga a luz para o outro lado", () => {
  const centre = centreOn(facingOf(2, 10, 0));
  assert.ok(Math.abs(aimOf(facingOf(358, 10, 0), centre).yaw) < 6);
});

test("sem sensor, o dedo leva a luz junto", () => {
  const aim = nudge({ yaw: 0, pitch: 0 }, 100, -50);
  assert.ok(aim.yaw > 0 && aim.pitch > 0);
});

const run = (museum: ReturnType<typeof createMuseum>, seconds: number, beam: Beam | (() => Beam)) => {
  const all: Happening[] = [];
  for (let time = 0; time < seconds; time += 0.02) all.push(...museum.step(0.02, typeof beam === "function" ? beam() : beam));
  return all;
};

test("o pássaro só se mexe fora da luz", () => {
  const museum = createMuseum({ random: dice(5) });
  const on = (): Beam => ({ x: museum.bird.x, y: museum.bird.y - 45, on: true });
  run(museum, 1, on);
  const { x, y, pose } = museum.bird;
  run(museum, 20, { x, y: y - 45, on: true });
  assert.deepEqual([museum.bird.x, museum.bird.y, museum.bird.pose], [x, y, pose]);
  assert.ok(museum.found.has("bird"));
  const moves = run(museum, 12, AWAY);
  assert.ok(moves.some(({ what }) => what === "hop"));
  assert.notDeepEqual([museum.bird.x, museum.bird.y], [x, y]);
});

test("as uvas somem só no escuro, e nunca todas", () => {
  const museum = createMuseum({ random: dice(9) });
  run(museum, 20, { ...WORKS.grapes, on: true });
  assert.equal(museum.grapes, GRAPES);
  run(museum, 5, AWAY);
  assert.ok(museum.grapes < GRAPES);
  run(museum, 2, { ...WORKS.grapes, on: true });
  assert.ok(museum.found.has("grapes"));
  run(museum, 120, AWAY);
  assert.equal(museum.grapes, 1);
});

test("dá para achar tudo, e no fim o pássaro vira quadro", () => {
  const museum = createMuseum({ random: dice(21) });
  const near = (x: number, y: number): Beam => ({ x, y, on: true });
  run(museum, 3, near(WORKS.sparks.x, WORKS.sparks.y));
  run(museum, 3, near(WORKS.moons.x + 150, WORKS.moons.y + 250));
  run(museum, 2, near(WORKS.sea.x + 20, WORKS.sea.y + 220));
  for (let time = 0; time < 30 && !museum.bird.home; time++) {
    run(museum, 1, () => near(museum.bird.x, museum.bird.y - 45));
    run(museum, 8, AWAY);
  }
  assert.deepEqual([museum.bird.x, museum.bird.y], [HOME.x, HOME.y]);
  run(museum, 1, near(HOME.x, HOME.y - 45));
  run(museum, 1, near(WORKS.grapes.x, WORKS.grapes.y));
  assert.deepEqual([...museum.found].sort(), [...FINDS].sort());
});
