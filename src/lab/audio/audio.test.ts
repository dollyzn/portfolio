import assert from "node:assert/strict";
import { test } from "node:test";
import { createSlack } from "./clock.ts";
import { createSlip } from "./vitals.ts";
import { ceiling } from "./ceiling.ts";
import { REEL, strokeOf } from "./strings.ts";
import { createGrid } from "./transport.ts";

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
test("a régua do compasso não acumula atraso, balança só os ímpares e muda de andamento sem pulo", () => {
  const grid = createGrid(10, 120, 0.2);
  assert.ok(Math.abs(grid.at(1600) - 210) < 1e-9);
  assert.ok(Math.abs(grid.at(1) - (10 + 0.125 * 1.2)) < 1e-9);
  const before = grid.at(64);
  grid.turn(64, 60);
  assert.ok(Math.abs(grid.at(64) - before) < 1e-9);
  assert.ok(Math.abs(grid.at(66) - before - 0.5) < 1e-9);
  assert.ok(Math.abs(grid.stepAt(grid.at(72)) - 72) < 1e-9);
});
test("o piano responde à força e nenhuma nota estica a gravação mais que três semitons", () => {
  let last = 0;
  for (let force = 0.05; force <= 1; force += 0.05) {
    const { volume, bright } = strokeOf(60, force);
    assert.ok(volume > last && bright > 900);
    last = volume;
  }
  assert.ok(strokeOf(60, 1).volume / strokeOf(60, 0.2).volume > 5);
  for (let note = 33; note <= 96; note++) assert.ok(Math.abs(Math.log2(strokeOf(note, 0.5).rate) * 12) < 3.2, String(note));
  for (const [note, layer, from, long] of REEL) assert.ok(from > 0 && long > 2 && [0, 1].includes(layer) && note);
  REEL.slice(1).forEach(([, , from], at) => assert.ok(from >= REEL[at][2] + REEL[at][3] + 0.09));
});
