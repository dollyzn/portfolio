import assert from "node:assert/strict";
import { test } from "node:test";
import { createFluid, type Fluid } from "./fluid.ts";

const G = 3;
const make = () => createFluid({ width: 1.6, rows: 24, fill: 0.4 });
const run = (fluid: Fluid, seconds: number, gx: number, gy: number) => {
  for (let at = 0; at < seconds * 60; at++) fluid.step(1 / 60, gx, gy, null);
};
const middle = ({ place, count }: Fluid) => {
  let [x, y] = [0, 0];
  for (let at = 0; at < count; at++) [x, y] = [x + place[at * 2], y + place[at * 2 + 1]];
  return { x: x / count, y: y / count };
};
const assertInside = ({ place, count, width }: Fluid) => {
  for (let at = 0; at < count; at++) {
    const [x, y] = [place[at * 2], place[at * 2 + 1]];
    assert.ok(x >= 0 && x <= width && y >= 0 && y <= 1.0001, `${x} ${y}`);
  }
};

test("cai, assenta no fundo e ocupa a parte combinada", () => {
  const fluid = make();
  run(fluid, 5, 0, G);
  assertInside(fluid);
  const { x, y } = middle(fluid);
  assert.ok(Math.abs(x - 0.8) < 0.08, `x ${x}`);
  // Com 40% cheio e parado, o meio do líquido fica a 80% da altura.
  assert.ok(Math.abs(y - 0.8) < 0.05, `y ${y}`);
  assert.ok(fluid.energy() < 0.26, `energia ${fluid.energy()}`);
});
test("inclinado para a direita, escorre para a direita", () => {
  const fluid = make();
  run(fluid, 3, 0, G);
  const before = middle(fluid).x;
  run(fluid, 1.5, G * 0.8, G * 0.6);
  assertInside(fluid);
  assert.ok(middle(fluid).x > before + 0.15);
});
test("de cabeça para baixo, vai para o teto", () => {
  const fluid = make();
  run(fluid, 3, 0, G);
  run(fluid, 3, 0, -G);
  assertInside(fluid);
  assert.ok(middle(fluid).y < 0.35);
});
test("um tranco agita, e nada escapa", () => {
  const fluid = make();
  run(fluid, 3, 0, G);
  const calm = fluid.energy();
  fluid.jolt(3, () => 0.7);
  assert.ok(fluid.energy() > calm + 0.8);
  run(fluid, 1, 0, G);
  assertInside(fluid);
});
test("a mão no meio abre caminho", () => {
  const fluid = make();
  run(fluid, 3, 0, G);
  for (let at = 0; at < 60; at++) fluid.step(1 / 60, 0, G, { x: 0.8, y: 0.85, dx: 0, dy: 0, radius: 0.1 });
  let inside = 0;
  for (let at = 0; at < fluid.count; at++) if (Math.hypot(fluid.place[at * 2] - 0.8, fluid.place[at * 2 + 1] - 0.85) < 0.07) inside++;
  assert.ok(inside < fluid.count * 0.004, String(inside));
});
