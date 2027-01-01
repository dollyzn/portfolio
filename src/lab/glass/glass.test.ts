import assert from "node:assert/strict";
import { test } from "node:test";
import { boxOf, linesOf, LONGEST, pack, ROOM, sizeOf, thin, unpack, type Note } from "./note.ts";

const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const wave = (points: number, y = 0) => Array.from({ length: points }, (_, at) => ({ x: -400 + (800 * at) / points, y: y + Math.round(Math.sin(at / 9) * 60) }));

test("o bilhete chega como saiu, com acento, emoji e desenho", () => {
  const note: Note = { text: "Não esquece o pão 🥖", strokes: [wave(40), [{ x: 10, y: -20 }], wave(25, 300)] };
  const back = unpack(pack(note))!;
  assert.equal(back.text, note.text);
  assert.equal(back.strokes.length, 3);
  back.strokes.forEach((stroke, at) => stroke.forEach((point, index) => assert.ok(Math.hypot(point.x - note.strokes[at][index].x, point.y - note.strokes[at][index].y) <= 1.5)));
  assert.match(pack(note), /^[\w-]+$/);
});
test("um bilhete cheio ainda cabe em um link que qualquer conversa aceita", () => {
  const note: Note = { text: "x".repeat(LONGEST), strokes: [] };
  while (sizeOf(note) < ROOM - 120) note.strokes.push(thin(wave(200, note.strokes.length * 40)));
  assert.ok(pack(note).length < 1900);
  assert.ok(unpack(pack(note)));
});
test("afinar o traço tira pontos e não muda o desenho", () => {
  const stroke = wave(300);
  const slim = thin(stroke);
  assert.ok(slim.length < stroke.length / 3);
  assert.deepEqual([slim[0], slim.at(-1)], [stroke[0], stroke.at(-1)]);
});
test("lixo, cortes e mentiras viram vazio, sem travar", () => {
  for (const bad of ["", "####", "a b", "A".repeat(5000), "AQ", "AQAA", "Ag", "////"]) assert.equal(unpack(bad), null, bad.slice(0, 9));
  const whole = pack({ text: "oi", strokes: [wave(30)] });
  for (let cut = 1; cut < whole.length; cut++) assert.equal(unpack(whole.slice(0, cut)), null);
  const random = dice(9);
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  for (let turn = 0; turn < 4000; turn++) {
    const text = "AQ" + Array.from({ length: 1 + Math.floor(random() * 300) }, () => letters[Math.floor(random() * 64)]).join("");
    const note = unpack(text);
    if (note) assert.ok(note.text.length <= LONGEST * 2 && note.strokes.flat().every(({ x, y }) => Math.abs(x) <= 5000 && Math.abs(y) <= 5000));
  }
});
test("o texto não traz letra invisível nem troca de direção, e palavra sem fim é cortada", () => {
  const back = unpack(pack({ text: "abc\u202Edef\u0000\n\u200Bg  h", strokes: [] }))!;
  assert.equal(back.text, "abc def g h");
  const { lines } = linesOf("a".repeat(80));
  assert.ok(lines.length > 1 && lines.every((line) => line.length <= 20));
});
test("a caixa envolve o texto e o desenho", () => {
  const box = boxOf({ text: "oi", strokes: [[{ x: -500, y: 300 }, { x: 700, y: 420 }]] });
  assert.ok(box.width === 1200 && box.y - box.height / 2 < -150 && box.y + box.height / 2 === 420);
});
