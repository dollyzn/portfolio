import assert from "node:assert/strict";
import { test } from "node:test";
import { createBody } from "./body.ts";
import { bonesOf } from "./bones.ts";
import { GAITS, type Gait } from "./kind.ts";
import { call, cheer, createBeast, live, meet, SUNK, type Land, type Meeting } from "./life.ts";

const LAND: Land = { wide: 1.6, field: [-0.7, 0.5], sea: [0.96, 1.22], sky: [0.7, 1.3] };
const chanceOf = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const beast = (id: number, gait: Gait, more = {}) => createBeast({ id, gait, size: 0.4, ratio: 1, face: 1, round: 0.5, ...more }, (id * 0.37) % 1);
const quiet = { onMeet() {}, onStep() {}, onSplash() {}, onLand() {} };

test("cada um vive no seu lugar, sai do canto e não some da tela", () => {
  for (const gait of GAITS) {
    const one = beast(1, gait, gait === "swim" ? { z: 1 } : gait === "fly" ? { y: 0.9 } : {});
    const chance = chanceOf(7);
    let moved = 0;
    for (let step = 0; step < 60 * 60; step++) {
      const from = one.x;
      live([one], 1 / 60, (step / 60) * 1.6, LAND, quiet, { chance });
      moved += Math.abs(one.x - from);
      assert.ok([one.x, one.y, one.z, one.stretch, one.lean].every(Number.isFinite));
      assert.ok(Math.abs(one.x) < LAND.wide + 0.1, `${gait} saiu: ${one.x}`);
      assert.ok(one.y > -SUNK * one.size - 0.05 && one.y < 2, `${gait} na altura ${one.y}`);
    }
    assert.ok(moved > 1, `${gait} quase não andou: ${moved}`);
    if (gait === "swim") assert.ok(one.z > 0.7);
  }
});

test("quem se encontra repara no outro, e o jeito depende de quem são", () => {
  const near = { x: 0.1 };
  const how = (a: Gait, b: Gait, size = 0.4) => meet(beast(1, a), beast(2, b, { ...near, size }), LAND, chanceOf(3));
  assert.equal(how("walk", "walk"), "dance");
  assert.equal(how("walk", "fly"), "greet");
  assert.equal(how("fly", "swim"), "leap");
  assert.equal(how("walk", "hop", 0.8), "chase");
  const met: Meeting[] = [];
  const herd = [beast(1, "walk", { shy: -1 }), beast(2, "walk", { ...near, shy: -1 })];
  for (let step = 0; step < 60; step++) live(herd, 1 / 60, step / 40, LAND, { ...quiet, onMeet: (_, __, one) => void met.push(one) }, { chance: chanceOf(5) });
  assert.deepEqual(met, ["dance"], "uma vez só, e não a cada quadro");
});

test("um chamado junta todo mundo, e o toque faz pular e cair", () => {
  const herd = Array.from({ length: 6 }, (_, at) => beast(at + 1, "walk", { x: at * 0.5 - 1.3 }));
  call(herd, { x: 0.8, z: 0 }, LAND);
  for (let step = 0; step < 60 * 7; step++) live(herd, 1 / 60, step / 40, LAND, quiet, { chance: () => 0.99 });
  // O gesto conta enquanto eles chegam: depois disso, a vida segue.
  assert.ok(herd.filter(({ x }) => x > 0).length >= 4);
  const [one] = herd;
  let [high, fell] = [0, 0];
  cheer(one);
  for (let step = 0; step < 120; step++) {
    live([one], 1 / 60, step / 40, LAND, { ...quiet, onLand: () => void fell++ }, {});
    high = Math.max(high, one.y);
  }
  assert.ok(high > 0.12 && fell === 1 && one.y === 0);
});

test("o corpo mexe as pernas, não rasga, e deitado fica na folha", () => {
  const [w, h] = [60, 60];
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[y * w + x] = Number((((x - 30) / 24) ** 2 + ((y - 20) / 14) ** 2 < 1) || (y >= 28 && y < 56 && [14, 24, 36, 46].some((leg) => Math.abs(x - leg) < 3)));
  const bones = bonesOf(mask, w, h);
  assert.equal(bones.limbs.filter(({ role }) => role === "leg").length, 4);
  const body = createBody(bones, 1, "walk");
  const out = new Float32Array(23 * 23 * 3);
  const still = { beat: 0, pace: 0, risen: 1, stretch: 1, lean: 0, joy: 0 };
  body.pose(out, still);
  const rest = out.slice();
  body.pose(out, { ...still, beat: 0.5, pace: 1 });
  const feet = [...out.keys()].filter((at) => at % 3 === 0 && rest[at + 1] < 0.12);
  assert.ok(feet.some((at) => out[at] - rest[at] > 0.05) && feet.some((at) => out[at] - rest[at] < -0.05), "as pernas vão em contratempo");
  for (let row = 0; row < 22; row++) for (let column = 0; column < 22; column++) {
    const at = (row * 23 + column) * 3;
    // Entre duas pernas o papel é vazio: só conta onde há corpo.
    if (![0, 1].every((next) => mask[Math.min(59, Math.round((row / 22) * 60)) * w + Math.min(59, Math.round(((column + next) / 22) * 60))])) continue;
    assert.ok(Math.hypot(out[at] - out[at + 3], out[at + 1] - out[at + 4], out[at + 2] - out[at + 5]) < 0.2, "sem rasgo");
  }
  body.pose(out, { ...still, risen: 0 });
  for (let at = 0; at < out.length; at += 3) assert.ok(Math.abs(out[at + 1]) < 0.01, "deitado");
});
