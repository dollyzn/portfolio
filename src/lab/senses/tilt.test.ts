import assert from "node:assert/strict";
import { test } from "node:test";
import { gravityOf } from "./tilt.ts";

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
