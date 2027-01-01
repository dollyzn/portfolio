import assert from "node:assert/strict";
import { test } from "node:test";
import { shapeOf } from "./clay.ts";
import { apart, areaOf, breakUp, FOOT, NONE, RIM, tile, type Fracture } from "./fracture.ts";

const COUNT = 11;
const made = (seed: number, count = COUNT) => {
  const clay = shapeOf(seed);
  return { clay, broken: breakUp(clay, [clay.around * 0.3, clay.belly], count, seed * 31 + 7) };
};
const SEEDS = Array.from({ length: 30 }, (_, at) => at);
const print = ({ shards }: Fracture) => shards.map(({ middle }) => middle.map((one) => one.toFixed(2)).join()).join("|");

test("os cacos e o pé cobrem o vaso inteiro, sem buraco e sem sobra", () => {
  for (const seed of SEEDS) {
    const { clay, broken } = made(seed);
    assert.equal(broken.shards.length, COUNT);
    const whole = [...broken.shards, broken.foot].reduce((sum, { line }) => sum + areaOf(line), 0);
    assert.ok(Math.abs(whole / (clay.around * clay.tall) - 1) < 0.004, `vaso ${seed}: ${whole / (clay.around * clay.tall)}`);
  }
});

test("nenhum caco é pequeno demais para o dedo", () => {
  for (const seed of SEEDS) {
    const { clay, broken } = made(seed);
    const fair = (clay.around * (clay.tall - clay.foot)) / COUNT;
    for (const { line } of broken.shards) assert.ok(areaOf(line) > fair * 0.3, `vaso ${seed}: ${areaOf(line) / fair}`);
  }
});

test("perto da batida os cacos são menores", () => {
  let [near, far] = [0, 0];
  for (const seed of SEEDS) {
    const { clay, broken } = made(seed);
    const sorted = [...broken.shards].sort((a, b) => apart(a.middle, [clay.around * 0.3, clay.belly], clay.around) - apart(b.middle, [clay.around * 0.3, clay.belly], clay.around));
    near += areaOf(sorted[0].line) + areaOf(sorted[1].line);
    far += areaOf(sorted[COUNT - 1].line) + areaOf(sorted[COUNT - 2].line);
  }
  assert.ok(near < far * 0.85, `${near / far}`);
});

test("cada vaso se parte de um jeito, e o mesmo número repete o mesmo jeito", () => {
  assert.equal(new Set(SEEDS.map((seed) => print(made(seed).broken))).size, SEEDS.length);
  assert.equal(print(made(4).broken), print(made(4).broken));
});

test("toda emenda tem dois lados, e do pé se chega a qualquer caco", () => {
  for (const seed of SEEDS) {
    const { clay, broken } = made(seed);
    broken.shards.forEach(({ sides }, at) => {
      for (const side of new Set(sides)) {
        assert.notEqual(side, NONE);
        if (side >= 0) assert.ok(broken.shards[side].sides.includes(at));
      }
    });
    const reached = new Set([FOOT]);
    for (let turn = 0; turn < COUNT; turn++) for (const { a, b } of broken.seams) if (reached.has(a) || reached.has(b)) reached.add(a).add(b);
    assert.equal(reached.size, COUNT + 1);
    // O contorno de um lado passa pelos mesmos pontos do outro.
    for (const { a, b, line } of broken.seams) {
      if (b < 0) continue;
      const middle = line[line.length >> 1];
      const away = (which: number) => Math.min(...broken.shards[which].line.map((point) => apart(point, middle, clay.around)));
      assert.ok(Math.max(away(a), away(b)) < 0.04);
    }
  }
});

test("a boca continua lisa, e os ladrilhos somam a área do caco", () => {
  const { clay, broken } = made(2);
  for (const shard of broken.shards) {
    shard.sides.forEach((side, at) => side === RIM && assert.ok(Math.abs(shard.line[at][1] - clay.tall) < 1e-6));
    const sum = tile(shard, [0.09, 0.08]).reduce((all, line) => all + areaOf(line), 0);
    assert.ok(Math.abs(sum / areaOf(shard.line) - 1) < 0.002);
  }
});
