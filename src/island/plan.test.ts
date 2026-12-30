import assert from "node:assert/strict";
import { test } from "node:test";
import { marksOf, planIsland, spiral, type Block } from "./plan.ts";

const START = "2025-12-28";
const counts = Array.from({ length: 368 }, (_, day) => (day % 5 === 0 || day > 330 ? 1 + ((day * 7) % 23) : 0));
counts[362] = 63;

test("a espiral termina em hoje, no centro, e não repete lugar", () => {
  const cells = spiral(368);
  assert.deepEqual(cells.at(-1), [0, 0]);
  assert.equal(new Set(cells.map(String)).size, 368);
  for (let day = 1; day < cells.length; day++) assert.equal(Math.abs(cells[day][0] - cells[day - 1][0]) + Math.abs(cells[day][1] - cells[day - 1][1]), 1);
});

test("os marcos com data ficam em ordem, e os dos números ocupam o lugar de quem sai", () => {
  assert.deepEqual(marksOf(START, counts).map(({ id }) => id), ["chatwoot", "site", "recibo", "menu", "busiest"]);
  const later = marksOf("2026-09-10", counts).map(({ id }) => id);
  assert.equal(later.length, 5);
  assert.ok(["recibo", "menu", "busiest", "streak"].every((id) => later.includes(id as never)) && !later.includes("site"));
  assert.deepEqual(marksOf("2027-01-10", counts.map(() => 0)), []);
});

test("cada dia com código vira terra, e dia vazio continua mar", () => {
  const { tops } = planIsland(counts, []);
  counts.forEach((count, day) => assert.equal(tops[day] > 0, count > 0));
});

test("sem nenhum marco com data, os números dão conta sozinhos, em qualquer dia", () => {
  for (let shift = 0; shift < 400; shift++) {
    const start = new Date(Date.UTC(2029, 0, 1 + shift)).toISOString().slice(0, 10);
    // O ano anda uma casa por dia, como de verdade.
    const year = counts.map((_, day) => counts[(day + shift) % counts.length]);
    const marks = marksOf(start, year);
    assert.equal(marks.length, 5, start);
    assert.equal(new Set(marks.map(({ work }) => work)).size, 5);
    assert.ok(marks.every(({ day }) => year[day] > 0));
    assert.ok(planIsland(year, marks).sites.every(({ work }) => work !== "flag"), start);
  }
});

test("ano parado tem menos construções, e nunca quebra", () => {
  const quiet = counts.map(() => 0);
  quiet[200] = 2;
  assert.deepEqual(marksOf("2029-01-01", quiet).map(({ id }) => id), ["busiest"]);
  quiet[40] = 1;
  assert.deepEqual(marksOf("2029-01-01", quiet).map(({ id }) => id), ["first", "busiest"]);
  planIsland(quiet, marksOf("2029-01-01", quiet));
});

const base = ({ y, h }: Block) => y - h / 2;

test("só fica de fora, ou some no fim, o bloco cercado por todos os lados", () => {
  const { blocks } = planIsland(counts, []);
  const seen = new Map(blocks.map((block) => [`${block.x},${block.y},${block.z}`, block]));
  assert.ok(blocks.some(({ buried }) => buried));
  for (const { x, y, z, buried } of blocks) {
    if (!buried) continue;
    assert.ok(blocks.some((other) => other.x === x && other.z === z && other.y > y));
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(blocks.some((other) => other.x === x + i && other.z === z + j && other.y >= y));
  }
  assert.equal(seen.size >= counts.filter(Boolean).length * 9, true);
});

test("em qualquer dia do ano, nada flutua, nada se encosta e o chão chega antes", () => {
  for (let shift = 0; shift < 368; shift += 1) {
    const start = new Date(Date.parse(START) + shift * 86_400_000).toISOString().slice(0, 10);
    const marks = marksOf(start, counts);
    const { sites, blocks } = planIsland(counts, marks);
    assert.equal(sites.length, marks.length);
    for (const site of sites) {
      assert.ok(site.y >= 3);
      const under = blocks.find(({ x, y, z }) => x === site.x && z === site.z && y === site.y);
      assert.ok(under && under.day <= site.day);
      for (const other of sites) {
        if (other === site || site.work === "flag" || other.work === "flag") continue;
        assert.ok(Math.max(Math.abs(site.x - other.x), Math.abs(site.z - other.z)) > 3, `${start}: ${site.work} e ${other.work}`);
      }
    }
    assert.ok(blocks.every((block) => base(block) >= -2.5));
  }
});
