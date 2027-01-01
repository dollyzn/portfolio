import assert from "node:assert/strict";
import { test } from "node:test";
import { shapeOf } from "./clay.ts";
import { apart, areaOf, breakUp, FOOT, NONE, RIM, tile, type Fracture } from "./fracture.ts";
import { clear, spread } from "./table.ts";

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

test("os cacos se espalham sem cobrir título, botões nem o vaso, em telas de todo tamanho", () => {
  for (const [width, height, size] of [[320, 568, 26], [390, 844, 40], [844, 390, 26], [800, 1100, 62], [1024, 768, 62], [1440, 900, 78]] as const)
    for (let seed = 0; seed < 12; seed++) {
      const walls = [
        { left: 16, top: height - 150, right: Math.min(360, width * 0.5), bottom: height - 16 },
        { left: width - Math.min(300, width * 0.48), top: height - 120, right: width - 16, bottom: height - 16 },
        { left: width / 2 - size * 1.1, top: height * 0.2, right: width / 2 + size * 1.1, bottom: height * 0.2 + size * 1.4 },
      ];
      const area = { left: 8, top: 60, right: width - 8, bottom: height - 10 };
      const noise = (at: number) => Math.abs(Math.sin(at * 12.9898 + seed * 78.233) * 43758.5453) % 1;
      // Como na cena: se não cabe, a câmera se afasta e todos encolhem juntos.
      let afar = 1;
      const reach = (at: number) => [(size * (0.7 + noise(at) * 0.5)) / afar, (size * (0.6 + noise(at + 50) * 0.4)) / afar] as const;
      const from = Array.from({ length: width < 800 ? 9 : 11 }, (_, at) => ({ x: width * noise(at + 90), y: height * noise(at + 130) }));
      let { spots, fits } = spread(from, reach, walls, area);
      for (; !fits && afar < 2.2; { spots, fits } = spread(from, reach, walls, area)) afar *= 1.07;
      assert.ok(fits && clear(spots, reach, walls, area), `${width}x${height}, ${seed}`);
    }
});
test("quando não cabe, a mesa avisa em vez de empilhar calada", () => {
  const from = Array.from({ length: 9 }, () => ({ x: 100, y: 100 }));
  assert.equal(spread(from, () => [90, 90], [], { left: 0, top: 0, right: 300, bottom: 300 }).fits, false);
});
