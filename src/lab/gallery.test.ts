import assert from "node:assert/strict";
import { test } from "node:test";
import { EXPERIMENTS } from "./experiments.ts";
import { spansOf } from "./rows.ts";
import { surpriseOf } from "./surprise.ts";
import { readTrail, usedOf } from "./trail.ts";

test("nenhuma fileira da galeria fica com buraco, com qualquer filtro", () => {
  for (let count = 1; count <= EXPERIMENTS.length; count++) {
    const spans = spansOf(count);
    assert.equal(spans.length, count);
    let row = 0;
    for (const span of spans) {
      row += span;
      assert.ok(row <= 12, `${count}: ${spans}`);
      if (row === 12) row = 0;
    }
    assert.equal(row, 0, `${count}: ${spans}`);
  }
});
test("a surpresa é nova e serve no aparelho", () => {
  const computer = { senses: ["none", "location"], deep: false } as const;
  const drawn = new Set<string>();
  for (let luck = 0; luck < 1; luck += 0.02) {
    const id = surpriseOf({ letters: 1 }, computer, () => luck);
    const one = EXPERIMENTS.find((some) => some.id === id)!;
    assert.ok(id !== "letters" && !("deep" in one) && (one.sense === "none" || one.sense === "location"), id);
    drawn.add(id);
  }
  // Todos os que servem têm a sua vez.
  assert.deepEqual([...drawn].sort(), ["booth", "duet", "fireflies", "fold", "quiet", "reply", "sky", "vinyl"]);
});
test("vizinhos na galeria pedem coisas diferentes", () => {
  EXPERIMENTS.forEach(({ id, sense }, at) => assert.notEqual(sense, EXPERIMENTS[(at + 1) % EXPERIMENTS.length].sense, id));
});
test("sem nada novo que sirva por inteiro, vem um que funciona sem o sensor; sem nada novo, qualquer um", () => {
  const only = { senses: ["none", "location"], deep: false } as const;
  const next = EXPERIMENTS.find(({ id }) => id === surpriseOf({ letters: 1, sky: 2, booth: 1, fold: 1, reply: 2, duet: 1, quiet: 1, fireflies: 1, vinyl: 1 }, only, () => 0))!;
  assert.ok(!["letters", "sky", "booth", "fold", "reply", "duet", "quiet", "fireflies", "vinyl"].includes(next.id) && !("deep" in next));
  const all = Object.fromEntries(EXPERIMENTS.map(({ id }) => [id, 2]));
  const again = surpriseOf(all, only);
  assert.ok(EXPERIMENTS.some(({ id }) => id === again));
});
test("o que está guardado e não faz sentido é ignorado", () => {
  assert.deepEqual(readTrail("{"), {});
  assert.deepEqual(readTrail("[3]"), {});
  assert.deepEqual(readTrail('{"letters":2,"window":1,"sky":9,"outro":2}'), { letters: 2, window: 1 });
  assert.deepEqual(usedOf({ letters: 2, window: 1 }), ["letters"]);
});
