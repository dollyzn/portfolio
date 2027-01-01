import assert from "node:assert/strict";
import { test } from "node:test";
import { faceLine, facePieces, nobody } from "./face.ts";
import { LOOKS, strokesOf } from "./strokes.ts";
import { even, lengthOf, threadOf } from "./thread.ts";
import { blur, weigh } from "./weigh.ts";

const [width, height] = [160, 200];
/** Um rosto de brinquedo: uma cabeça clara em fundo escuro, com cabelo e dois olhos. */
const light = Float32Array.from({ length: width * height }, (_, at) => {
  const [x, y] = [at % width, Math.floor(at / width)];
  if (Math.hypot(x - 60, y - 90) < 6 || Math.hypot(x - 100, y - 90) < 6) return 0.1;
  if (Math.hypot(x - 80, (y - 100) * 0.8) < 48) return y < 68 ? 0.15 + 0.08 * Math.sin(x) : 0.85;
  return 0.05;
});
const mask = light.map((_, at) => (Math.hypot((at % width) - 80, (Math.floor(at / width) - 100) * 0.8) < 50 ? 1 : 0));

test("o fundo fica em branco, e o cabelo e os olhos pedem tinta", () => {
  const weights = weigh({ width, height, light, mask });
  const at = (x: number, y: number) => weights[y * width + x];
  assert.equal(at(12, 20), 0);
  assert.ok(at(80, 55) > 0.4);
  assert.ok(at(60, 90) > at(80, 110) * 3);
  const flat = blur(new Float32Array(100).fill(0.5), 10, 10, 2);
  assert.ok(flat.every((value) => Math.abs(value - 0.5) < 1e-5));
});

test("é uma linha só: passa por todos os traços e nunca salta", () => {
  const weights = weigh({ width, height, light, mask });
  let before = 0;
  for (const look of ["free", "sketch", "full"] as const) {
    const strokes = strokesOf({ weights, light, width, height }, LOOKS[look]);
    assert.ok(strokes.length > 5);
    const line = threadOf(strokes, width, height, 0);
    for (let at = 2; at < line.length; at += 2) assert.ok(Math.hypot(line[at] - line[at - 2], line[at + 1] - line[at - 1]) < 1.6);
    // O meio de cada traço tem a linha por perto.
    for (const stroke of strokes) {
      const middle = (stroke.length >> 2) * 2;
      let near = Infinity;
      for (let at = 0; at < line.length; at += 2) near = Math.min(near, Math.hypot(line[at] - stroke[middle], line[at + 1] - stroke[middle + 1]));
      assert.ok(near < 3, String(near));
    }
    assert.ok(lengthOf(line) > before, "mais detalhe, mais linha");
    before = lengthOf(line);
  }
  assert.equal(threadOf([], 10, 10).length, 0);
});

test("os passos ficam iguais", () => {
  const line = even([0, 0, 10, 0, 10, 10], 1);
  assert.equal(line.length / 2, 21);
});

test("o rosto de ninguém pisca, vira e não tem buracos", () => {
  const put = (options: Parameters<typeof nobody>[0]) => {
    const at = nobody(options);
    return (index: number) => ({ x: 150 + at(index).x * 9, y: 190 + at(index).y * 9 });
  };
  const front = put({ yaw: 0, pitch: 0 });
  const shut = put({ yaw: 0, pitch: 0, shut: 1 });
  assert.ok(front(145).y - front(159).y > 6);
  assert.ok(Math.abs(shut(145).y - shut(159).y) < 1.5);
  assert.ok(put({ yaw: 0.5, pitch: 0 })(4).x > front(4).x + 10);
  assert.equal(facePieces(front).length - facePieces(shut).length, 2, "olho fechado não tem pupila");
  for (const curls of [0, 1]) for (const value of faceLine(front, { curls })) assert.ok(Number.isFinite(value));
});
