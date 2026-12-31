import assert from "node:assert/strict";
import { test } from "node:test";
import { BEASTS, foldedOf, madeOf, RECIPES } from "./beasts.ts";
import { ENOUGH, know } from "./know.ts";
import { apply, boundsOf, cornersOf, covers, fold, sheet, snap, turn, type Paper } from "./paper.ts";

const area = (paper: Paper, which: "at" | "on") => paper.reduce((sum, layer) => sum + Math.abs(layer[which].reduce((total, { x, y }, at, all) => total + x * all[(at + 1) % all.length].y - y * all[(at + 1) % all.length].x, 0)) / 2, 0);

test("a dobra não perde papel nem estica", () => {
  for (const id of BEASTS) {
    const paper = madeOf(id);
    assert.ok(Math.abs(area(paper, "at") - 2) < 0.01, `${id}: ${area(paper, "at")}`);
    assert.ok(Math.abs(area(paper, "on") - 2) < 0.01);
    for (const { at, on } of paper)
      at.forEach((spot, index) => {
        const [next, here, there] = [at[(index + 1) % at.length], on[index], on[(index + 1) % on.length]];
        assert.ok(Math.abs(Math.hypot(spot.x - next.x, spot.y - next.y) - Math.hypot(here.x - there.x, here.y - there.y)) < 1e-4);
      });
  }
});

test("nada rasga: camadas vizinhas na folha continuam juntas depois de dobrar", () => {
  for (const id of BEASTS) {
    const paper = madeOf(id);
    const seen = new Map<string, { x: number; y: number }>();
    for (const { at, on } of paper)
      on.forEach(({ x, y }, index) => {
        const key = `${x.toFixed(3)},${y.toFixed(3)}`;
        const old = seen.get(key);
        if (old) assert.ok(Math.hypot(old.x - at[index].x, old.y - at[index].y) < 0.01, `${id} em ${key}`);
        seen.set(key, at[index]);
      });
  }
});

test("do canto, sobe só a camada de cima; o que está preso vai junto", () => {
  const half = apply(sheet(), { from: { x: 0, y: -1 }, to: { x: 0, y: 1 } });
  assert.equal(half.length, 2);
  assert.equal(fold(half, { x: 0, y: 1 }, { x: 0, y: 0.4 })!.moved, 1);
  assert.equal(fold(half, { x: 1, y: 0 }, { x: 0.5, y: 0.61 })!.moved, 2);
  assert.equal(fold(half, { x: 3, y: 3 }, { x: 0, y: 0 }), null);
  assert.ok(half[1].print && !half[0].print);
  assert.deepEqual(turn(turn(half)), half);
});

test("o papel procura o canto e o vinco que passa por outro canto", () => {
  const paper = sheet();
  assert.deepEqual(snap(paper, { x: 0, y: -1 }, { x: 0.05, y: 0.96 }, 0.1), { to: { x: 0, y: 1 }, caught: true });
  // A dobra da pipa: a borda deita no meio da folha.
  const kite = snap(paper, { x: 1, y: 0 }, { x: 0.04, y: 0.45 }, 0.1).to;
  assert.ok(Math.abs(kite.x) < 1e-6 && Math.abs(kite.y - (Math.SQRT2 - 1)) < 1e-6);
  assert.equal(snap(paper, { x: 1, y: 0 }, { x: 0.8, y: 0.05 }, 0.05).caught, false);
});

test("cada bicho é reconhecido, mesmo mal dobrado, e nenhum passo do caminho vira outro", () => {
  let seed = 11;
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (const id of BEASTS) {
    const { steps } = RECIPES[id];
    assert.ok(know(foldedOf(id))!.score > 0.95, id);
    let right = 0;
    for (let lap = 0; lap < 16; lap++) {
      // Como uma mão faz: pega o canto mais perto, erra um pouco o destino, e o papel encaixa se puder.
      const seen = know(
        steps.reduce((paper, step) => {
          const from = cornersOf(paper).toSorted((a, b) => Math.hypot(a.x - step.from.x, a.y - step.from.y) - Math.hypot(b.x - step.from.x, b.y - step.from.y))[0];
          return apply(paper, { from, to: snap(paper, from, { x: step.to.x + dice() * 0.1, y: step.to.y + dice() * 0.1 }, 0.09).to });
        }, sheet()),
      );
      if (process.env.VER) console.log(id, seen?.id, seen?.score.toFixed(3));
      if (seen && seen.score > ENOUGH && seen.id === id) right++;
    }
    console.log(id, "torto:", right, "de 16");
    assert.ok(right >= 12, `${id}: ${right} de 16`);
    for (let count = 1; count < steps.length; count++) {
      const seen = know(foldedOf(id, count));
      if (seen && seen.score > 0.74) console.log(id, "passo", count, "parece", seen.id, seen.score.toFixed(3));
      assert.ok(!seen || seen.score <= ENOUGH || seen.id === id, `${id} no passo ${count} virou ${seen?.id} (${seen?.score})`);
    }
  }
});

test("os olhos caem em cima do papel", () => {
  for (const id of BEASTS) for (const eye of [...RECIPES[id].eyes, ...(RECIPES[id].nose ? [RECIPES[id].nose] : [])]) assert.ok(madeOf(id).some(({ at }) => covers(at, eye)), id);
  assert.ok(cornersOf(sheet()).length === 4 && boundsOf(sheet()).width === 2);
});
