import assert from "node:assert/strict";
import { test } from "node:test";
import { awake, contains, covers, createShoal, invite, leaderOf, liliesIn, nextGoal, pack, swim, unpack, viewOf, type Peer, type Rect } from "./pond.ts";

const left: Rect = { x: 0, y: 0, width: 600, height: 700 };
const right: Rect = { x: 900, y: 100, width: 500, height: 500 };
function dice(seed = 7) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
const peer = (id: string, born: number, seen = 0): Peer => ({ id, born, seen, rect: left });

test("manda no lago a janela mais antiga, e o nome desempata", () => {
  assert.equal(leaderOf([peer("b", 2), peer("c", 1), peer("a", 2)])?.id, "c");
  assert.equal(leaderOf([peer("b", 2), peer("a", 2)])?.id, "a");
  assert.equal(leaderOf([]), null);
});

test("uma janela em silêncio deixa de contar", () => {
  assert.deepEqual(awake([peer("a", 1, 0), peer("b", 2, 4000)], 5000).map(({ id }) => id), ["b"]);
});

test("desconta as barras do navegador, e um clique mede de verdade", () => {
  const browser = { screenX: 100, screenY: 50, outerWidth: 816, outerHeight: 708, innerWidth: 800, innerHeight: 600 };
  assert.deepEqual(viewOf(browser), { x: 108, y: 150, width: 800, height: 600 });
  assert.deepEqual(viewOf(browser, { x: 0, y: 87 }), { x: 100, y: 137, width: 800, height: 600 });
});

test("avisa quando uma janela tampa a outra", () => {
  assert.equal(covers(left, right), false);
  assert.equal(covers(left, { x: 200, y: 200, width: 300, height: 300 }), true);
});

test("o destino fica sempre dentro de alguma janela", () => {
  const random = dice();
  for (let at = 0; at < 300; at++) {
    const goal = nextGoal({ x: 300, y: 300 }, [left, right], random);
    assert.ok(contains(left, goal) || contains(right, goal));
  }
});

test("os peixes passam de uma janela para a outra e não se perdem", () => {
  const random = dice(3);
  const shoal = createShoal([left], random);
  let crossed = 0;
  let lost = 0;
  const steps = 60 * 90;
  for (let step = 0; step < steps; step++) {
    swim(shoal, [left, right], [], 1 / 60, random);
    crossed = Math.max(crossed, shoal.filter((fish) => contains(right, fish)).length);
    lost += shoal.filter((fish) => !contains(left, fish, 30) && !contains(right, fish, 30)).length;
  }
  assert.ok(crossed >= 3, `só ${crossed} atravessaram`);
  assert.ok(lost / steps / shoal.length < 0.3, `tempo demais fora: ${lost / steps / shoal.length}`);
});

test("os convidados chegam logo à janela nova", () => {
  const random = dice(5);
  const shoal = createShoal([left], random);
  invite(shoal, right, 4, random);
  for (let step = 0; step < 60 * 5; step++) swim(shoal, [left, right], [], 1 / 60, random);
  assert.ok(shoal.some((fish) => contains(right, fish)));
});

test("a comida é encontrada e acaba", () => {
  const random = dice(9);
  const shoal = createShoal([left], random);
  const food = [{ x: 300, y: 350 }, { x: 320, y: 340 }];
  for (let step = 0; step < 60 * 12 && food.length; step++) swim(shoal, [left], food, 1 / 60, random);
  assert.equal(food.length, 0);
});

test("o cardume atravessa inteiro para outra janela e as folhas não mudam de lugar", () => {
  const shoal = createShoal([left], dice());
  assert.deepEqual(unpack(pack(shoal)), shoal);
  const wide = liliesIn({ x: 0, y: 0, width: 1500, height: 900 });
  assert.ok(wide.length > 3);
  for (const lily of liliesIn({ x: 400, y: 200, width: 300, height: 300 })) assert.ok(wide.some(({ x, y }) => x === lily.x && y === lily.y));
});
