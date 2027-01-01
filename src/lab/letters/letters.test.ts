import assert from "node:assert/strict";
import { test } from "node:test";
import { advance, boxOf, cornersOf, touch, type Box, type Room } from "./physics.ts";
import { sampleOf, tidy, traitOf, TRAITS } from "./words.ts";

const room: Room = { left: 0, right: 1000, floor: 600 };
const run = (boxes: Box[], seconds: number, gravity = 2000, frame = 1 / 60) => {
  for (let at = 0; at < seconds; at += frame) advance(boxes, room, gravity, frame);
};
const lowest = (box: Box) => Math.max(...cornersOf(box).map(([, y]) => y));

test("uma letra cai, para em pé no chão e fica quieta", () => {
  const box = boxOf(500, 100, 60, 90);
  run([box], 4);
  assert.ok(Math.abs(lowest(box) - 600) < 2, String(lowest(box)));
  assert.ok(Math.abs(box.angle) < 0.01 && Math.hypot(box.vx, box.vy) < 5 && Math.abs(box.spin) < 0.05);
});
test("torta, ela tomba e deita em um dos lados", () => {
  const box = Object.assign(boxOf(500, 200, 30, 100), { angle: 0.6 });
  run([box], 5);
  assert.ok(Math.abs(Math.abs(Math.sin(box.angle)) - 1) < 0.05, String(box.angle));
});
test("empilhadas, elas não se atravessam e a pilha fica de pé", () => {
  const pile = [500, 340, 180, 20].map((y) => boxOf(500, y, 80, 60));
  run(pile, 5);
  for (let at = 1; at < pile.length; at++) assert.ok(pile[at - 1].y - pile[at].y > 116, String(pile[at - 1].y - pile[at].y));
  assert.ok(pile.every(({ x, vx }) => Math.abs(x - 500) < 6 && Math.abs(vx) < 5));
});
test("no gelo ela não para, e na lixa para logo", () => {
  const [ice, rough] = [0, 0.9].map((grip) => Object.assign(boxOf(200, 540, 60, 60), { grip, vx: 300 }));
  run([ice], 1.5);
  run([rough], 1.5);
  assert.ok(ice.vx > 280 && Math.abs(rough.vx) < 5);
});
test("a mola devolve quase toda a altura, e o chumbo, nenhuma", () => {
  const top = (bounce: number) => {
    const box = Object.assign(boxOf(500, 200, 50, 50), { bounce });
    let [best, down] = [600, false];
    for (let at = 0; at < 1.6; at += 1 / 60) {
      advance([box], room, 2000, 1 / 60);
      if (box.y > 540) down = true;
      if (down) best = Math.min(best, box.y);
    }
    return best;
  };
  assert.ok(top(0.95) < 320, String(top(0.95)));
  assert.ok(top(0) > 530);
});
test("o resultado não depende de a tela ter 60 ou 165 quadros por segundo", () => {
  const [a, b] = [1 / 60, 1 / 165].map((frame) => {
    const box = Object.assign(boxOf(200, 100, 60, 60), { vx: 200, grip: 0.4 });
    run([box], 3, 2000, frame);
    return box.x;
  });
  assert.ok(Math.abs(a - b) < 25, `${a} ${b}`);
});
test("caixas separadas não se tocam", () => {
  assert.equal(touch(boxOf(0, 0, 10, 10), boxOf(21, 0, 10, 10)).length, 0);
  assert.equal(touch(boxOf(0, 0, 10, 10), boxOf(19, 0, 10, 10)).length, 2);
});
test("acento e maiúscula não mudam a palavra, e a desconhecida ganha vida", () => {
  assert.equal(traitOf("Balao"), "balloon");
  assert.equal(traitOf("ÍMÃ"), "magnet");
  assert.equal(traitOf("Lead"), "lead");
  assert.equal(traitOf("paralelepípedo"), "alive");
});
test("toda sugestão, nas duas línguas, faz o que promete", () => {
  for (const trait of TRAITS) for (const pt of [true, false]) assert.equal(traitOf(sampleOf(trait, pt)), trait);
});
test("espaços e sinais somem, e a palavra tem limite", () => {
  assert.equal(tidy(" olá, mundo! 😀"), "olámundo");
  assert.equal(tidy("a".repeat(40)).length, 14);
});
