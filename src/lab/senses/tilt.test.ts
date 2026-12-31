import assert from "node:assert/strict";
import { test } from "node:test";
import { gravityOf, onScreen } from "./tilt.ts";

const near = (actual: { x: number; y: number }, x: number, y: number) => {
  assert.ok(Math.abs(actual.x - x) < 1e-9 && Math.abs(actual.y - y) < 1e-9, JSON.stringify(actual));
};

test("em pé, a gravidade puxa para a borda de baixo", () => near(gravityOf(90, 0, 0), 0, 1));
test("deitado na mesa, não puxa para lado nenhum", () => near(gravityOf(0, 0, 0), 0, 0));
test("inclinado para a direita, puxa para a direita", () => near(gravityOf(0, 90, 0), 1, 0));
test("com a tela deitada, embaixo continua sendo embaixo", () => {
  // Girado para a esquerda: a borda esquerda do aparelho fica embaixo.
  near(gravityOf(0, 90, 90), 0, -1);
  near(gravityOf(0, -90, 90), 0, 1);
  near(gravityOf(0, 90, 270), 0, 1);
});
test("a força lida pelo acelerômetro cai no mesmo eixo que a dos ângulos", () => {
  // Em pé, o Android mede +9,8 no eixo que aponta para cima: o contrário do peso.
  for (const [beta, gamma, turn] of [[90, 0, 0], [0, 40, 0], [0, -90, 90], [30, 60, 270], [-50, 20, 180]]) {
    const rad = Math.PI / 180;
    const up = { x: -Math.cos(beta * rad) * Math.sin(gamma * rad), y: Math.sin(beta * rad) };
    const weight = gravityOf(beta, gamma, turn);
    const read = onScreen(up.x, up.y, turn);
    near(read, -weight.x, -weight.y);
  }
});
