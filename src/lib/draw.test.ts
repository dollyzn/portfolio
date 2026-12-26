import assert from "node:assert/strict";
import { test } from "node:test";
import { drawGrenade } from "./draw.ts";

test("depois de duas iguais, sai a outra", () => {
  for (const chance of [0, 0.99]) {
    assert.equal(drawGrenade(["smoke", "smoke"], chance), "flash");
    assert.equal(drawGrenade(["smoke", "flash", "flash"], chance), "smoke");
  }
});

test("fora isso é sorte, meio a meio", () => {
  for (const last of [[], ["smoke"], ["flash", "smoke"]]) {
    assert.equal(drawGrenade(last, 0.49), "flash");
    assert.equal(drawGrenade(last, 0.5), "smoke");
  }
  const all: string[] = [];
  for (let turn = 0; turn < 4000; turn++) all.push(drawGrenade(all));
  const flashes = all.filter((kind) => kind === "flash").length / all.length;
  assert.ok(flashes > 0.45 && flashes < 0.55, `flash em ${flashes}`);
  assert.doesNotMatch(all.map((kind) => kind[0]).join(""), /fff|sss/);
});
