import assert from "node:assert/strict";
import { test } from "node:test";
import { dareQuery, dayOf, dice, parseDare } from "./challenge.ts";
import { startDrill } from "./drills.ts";

test("o mesmo dia sorteia igual, e outro dia não", () => {
  const roll = (day: string) => Array.from({ length: 50 }, dice(day));
  assert.deepEqual(roll("2026-12-25"), roll("2026-12-25"));
  assert.notDeepEqual(roll("2026-12-25"), roll("2026-12-26"));
  assert.ok(roll("2026-12-25").every((value) => value >= 0 && value < 1));
});

test("os alvos do dia são os mesmos, em qualquer ritmo", () => {
  const spots = (pace: number) => {
    const drill = startDrill("pistol", { now: 0, reach: 2.4, random: dice("2026-12-25") });
    return Array.from({ length: 20 }, (_, at) => {
      const { x, y, z, r } = drill.target;
      drill.shoot((at + 1) * pace, true);
      return [x, y, z, r];
    });
  };
  assert.deepEqual(spots(300), spots(900));
});

test("o link vai e volta, e lixo é ignorado", () => {
  assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  assert.deepEqual(parseDare(dareQuery({ day: "2026-12-25", time: 412.4 })), { day: "2026-12-25", time: 412 });
  assert.deepEqual(parseDare(dareQuery({ day: "2026-12-25", time: null })), { day: "2026-12-25", time: null });
  for (const time of ["-3", "abc", "1e9", "50", "", "412.5"]) assert.deepEqual(parseDare(`?desafio=2026-12-25&tempo=${time}`), { day: "2026-12-25", time: null });
  for (const query of ["", "?desafio=", "?desafio=2026-02-31", "?desafio=ontem&tempo=400", "?tempo=400"]) assert.equal(parseDare(query), null);
});
