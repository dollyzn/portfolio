import assert from "node:assert/strict";
import { test } from "node:test";
import { createSteady, eyeFrom } from "./eye.ts";

/** Dois olhos com o meio em (x, y) e a distância `gap` entre eles. */
const head = (x: number, y: number, gap: number) => eyeFrom({ x: x - gap / 2, y }, { x: x + gap / 2, y }, 0.75);

test("no meio da imagem, a cabeça está de frente", () => {
  assert.ok(Math.abs(head(0.5, 0.5, 0.1).x) < 1e-9);
});
test("a câmera vê espelhado: à esquerda na imagem é a direita da pessoa", () => {
  assert.ok(head(0.3, 0.5, 0.1).x > 0.5);
  assert.ok(head(0.7, 0.5, 0.1).x < -0.5);
});
test("mais alto na imagem é mais alto na cena, e perto afasta mais os olhos", () => {
  assert.ok(head(0.5, 0.3, 0.1).y > head(0.5, 0.6, 0.1).y);
  assert.ok(head(0.5, 0.5, 0.16).z < head(0.5, 0.5, 0.09).z);
});
test("a uns 55 cm, a distância sai perto disso", () => {
  const { z } = head(0.5, 0.5, 0.1);
  assert.ok(z * 9.5 > 45 && z * 9.5 < 65, String(z * 9.5));
});
test("a posição nunca sai do cenário", () => {
  const { x, y, z } = head(0.01, 0.99, 0.011);
  assert.ok(Math.abs(x) <= 3.4 && Math.abs(y) <= 2.2 && z <= 9);
});
test("o filtro acalma o tremor e acompanha o movimento", () => {
  const still = createSteady();
  const shaken = Array.from({ length: 90 }, (_, at) => still(at % 2 ? 0.02 : -0.02, 1 / 30)).slice(-10);
  assert.ok(Math.max(...shaken.map(Math.abs)) < 0.01);
  const moving = createSteady();
  let last = moving(0, 1 / 30);
  for (let at = 1; at <= 15; at++) last = moving(at / 10, 1 / 30);
  assert.ok(last > 1.2, String(last));
});
