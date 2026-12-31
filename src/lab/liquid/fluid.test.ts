import assert from "node:assert/strict";
import { test } from "node:test";
import { createFluid, LIQUIDS, NATURES, type Fluid, type LiquidId } from "./fluid.ts";

const FILL = 0.4;
const make = (id: LiquidId = "water") => createFluid({ width: 1.6, rows: 32, fill: FILL, nature: NATURES[id] });
const run = (fluid: Fluid, seconds: number, gx: number, gy: number, each?: () => void) => {
  for (let at = 0; at < seconds * 60; at++) {
    fluid.step(1 / 60, gx, gy, null);
    each?.();
  }
};
const middle = ({ place, count }: Fluid) => {
  let [x, y] = [0, 0];
  for (let at = 0; at < count; at++) [x, y] = [x + place[at * 2], y + place[at * 2 + 1]];
  return { x: x / count, y: y / count };
};
/** Parte do recipiente que o líquido cobre. */
const covered = ({ crowd }: Fluid) => crowd.reduce((sum, full) => sum + Math.min(1, full), 0) / crowd.length;
/** O quanto a altura da superfície varia de uma ponta à outra. */
const slant = ({ crowd, cols, rows }: Fluid) => {
  const tall = Array.from({ length: cols }, (_, i) => Array.from({ length: rows }, (__, j) => Math.min(1, crowd[i + j * cols])).reduce((sum, full) => sum + full, 0) / rows);
  return Math.max(...tall) - Math.min(...tall);
};
const assertInside = ({ place, count, width }: Fluid) => {
  for (let at = 0; at < count; at++) {
    const [x, y] = [place[at * 2], place[at * 2 + 1]];
    assert.ok(x >= 0 && x <= width && y >= 0 && y <= 1, `${x} ${y}`);
  }
};

for (const id of LIQUIDS)
  test(`${id}: o volume não muda, nem caindo nem virado, e nada escapa`, () => {
    const fluid = make(id);
    const seen: number[] = [];
    const watch = () => seen.push(covered(fluid));
    run(fluid, 2, 0, 1, watch);
    run(fluid, 1.5, 0.8, 0.6, watch);
    run(fluid, 1.5, 0, -1, watch);
    assertInside(fluid);
    assert.ok(Math.min(...seen) > FILL * 0.9 && Math.max(...seen) < FILL * 1.05, `${Math.min(...seen)} a ${Math.max(...seen)}`);
  });

test("a água bate na borda, volta mais fraca e acaba lisa", () => {
  const fluid = make();
  run(fluid, 3, 0.4, 0.9);
  const path: number[] = [];
  run(fluid, 7, 0, 1, () => path.push(middle(fluid).x - 0.8));
  const turns = path.filter((x, at) => at > 0 && at < path.length - 1 && (x - path[at - 1]) * (path[at + 1] - x) < 0 && Math.abs(x) > 0.004);
  assert.ok(turns.length >= 4, `voltas ${turns.length}`);
  assert.ok(Math.abs(turns.at(-1)!) < Math.abs(turns[0]) * 0.6, turns.join(" "));
  run(fluid, 10, 0, 1);
  assert.ok(slant(fluid) < 0.035, `ondulação ${slant(fluid)}`);
  assert.ok(fluid.energy() < 0.06, `energia ${fluid.energy()}`);
});
test("o mel escorre devagar e não balança", () => {
  const [water, honey] = [make("water"), make("honey")];
  for (const fluid of [water, honey]) {
    run(fluid, 6, 0, 1);
    run(fluid, 0.6, 0, -1);
  }
  assert.ok(middle(honey).y > middle(water).y + 0.1, `${middle(honey).y} ${middle(water).y}`);
  run(honey, 6, 0, 1);
  run(honey, 3, 0.4, 0.9);
  const path: number[] = [];
  run(honey, 5, 0, 1, () => path.push(middle(honey).x - 0.8));
  assert.ok(Math.min(...path) > -0.02, String(Math.min(...path)));
});
test("inclinado para a direita, escorre para a direita; de cabeça para baixo, vai para o teto", () => {
  const fluid = make();
  run(fluid, 3, 0, 1);
  run(fluid, 1.5, 0.8, 0.6);
  assert.ok(middle(fluid).x > 0.95);
  run(fluid, 2.5, 0, -1);
  assert.ok(middle(fluid).y < 0.35);
});
test("a mão empurra, e parada não faz nada", () => {
  const [calm, pushed] = [make(), make()];
  for (const fluid of [calm, pushed]) run(fluid, 8, 0, 1);
  for (let at = 0; at < 20; at++) {
    calm.step(1 / 60, 0, 1, { x: 0.8, y: 0.8, dx: 0, dy: 0, radius: 0.1 });
    pushed.step(1 / 60, 0, 1, { x: 0.8, y: 0.8, dx: 2, dy: 0, radius: 0.1 });
  }
  assert.ok(pushed.energy() > calm.energy() * 2, `${pushed.energy()} ${calm.energy()}`);
});
test("em outra grade, o líquido continua onde estava", () => {
  const fluid = make();
  run(fluid, 1.5, 0.8, 0.6);
  const small = createFluid({ width: 0.5, rows: 24, fill: FILL, nature: NATURES.water });
  small.follow(fluid);
  assertInside(small);
  assert.ok(Math.abs(middle(small).x / small.width - middle(fluid).x / fluid.width) < 0.02);
  assert.ok(Math.abs(middle(small).y - middle(fluid).y) < 0.02);
});
