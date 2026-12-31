import assert from "node:assert/strict";
import { test } from "node:test";
import { createSlack } from "./clock.ts";
import { createSlip } from "./vitals.ts";
import { ceiling } from "./ceiling.ts";

test("o teto deixa o som normal intacto e nunca passa de 1", () => {
  for (const value of [0, 0.2, -0.5, 0.7]) assert.equal(ceiling(value), value);
  let last = 0;
  for (let value = 0; value < 6; value += 0.01) {
    assert.ok(ceiling(value) >= last && ceiling(value) < 0.98 && Math.abs(ceiling(-value) + ceiling(value)) < 1e-9);
    // Sem quina: a curva nunca dobra de repente.
    assert.ok(ceiling(value) - last < 0.0101);
    last = ceiling(value);
  }
});
test("a folga cresce depois de um atraso e volta aos poucos", () => {
  const slack = createSlack();
  assert.equal(slack(0.04), 0.2);
  assert.ok(slack(0.3) > 0.65);
  assert.ok(slack(0.04) > 0.6);
  for (let turn = 0; turn < 300; turn++) slack(0.04);
  assert.ok(slack(0.04) < 0.25);
  assert.equal(slack(5), 0.9);
});
test("uma falha da placa aparece como degrau, e o pulo normal do relógio não", () => {
  for (const block of [0.005, 0.02, 0.12]) {
    const slip = createSlip();
    let lost = 0;
    let gone = 0;
    for (let turn = 0; turn < 600; turn++) {
      const wall = turn * 0.061;
      if (turn === 300) gone = 0.2;
      // O relógio só anda de bloco em bloco.
      const found = slip.feed(wall, Math.floor((wall - gone) / block) * block, block);
      if (turn < 300) assert.equal(found, 0, `bloco ${block}`);
      lost += found;
    }
    assert.ok(lost > 0.12 && lost < 0.28, `${lost}`);
  }
});
