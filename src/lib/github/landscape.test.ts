import assert from "node:assert/strict";
import { test } from "node:test";
import { landscapeOf } from "./landscape.ts";

const year = (fill: (day: number) => number) => Array.from({ length: 369 }, (_, day) => fill(day));

test("cada semana é um pico, e semana vazia é mar", () => {
  const { weeks, tops, columns } = landscapeOf(year((day) => (day === 300 ? 40 : day === 10 ? 2 : 0)));
  assert.equal(weeks.length, 53);
  assert.equal(columns, 106);
  assert.equal(weeks[42], 40);
  assert.equal(tops[42], 15);
  assert.ok(tops[1] >= 1 && tops[1] < tops[42]);
  assert.equal(tops[20], 0);
});

test("debaixo do título nenhum pico sobe demais", () => {
  const { tops } = landscapeOf(year(() => 9));
  assert.ok(Math.max(...tops.slice(0, 20)) <= 7);
});

test("um ano sem nada é só mar", () => {
  const { ground, ridges } = landscapeOf(year(() => 0));
  assert.deepEqual([...Object.values(ground), ...ridges].join(""), "");
});

test("o desenho é leve para ir pronto na página", () => {
  const { ground, ridges } = landscapeOf(year((day) => (day * 7919) % 23));
  assert.ok([...Object.values(ground), ...ridges].join("").length < 14_000);
});
