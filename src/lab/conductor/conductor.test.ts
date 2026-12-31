import assert from "node:assert/strict";
import { test } from "node:test";
import { createBaton, createGuide, createSway, forceAt, groupAt, mixOf, spanOf, zoneOf } from "./baton.ts";
import { blocksAt } from "./blocks.ts";
import { chordAt, CHORD, crownAt, END, GROUPS, notesAt, paceAt, ROUND, swellAt } from "./score.ts";

/** Uma mão de 21 pontos com o pulso em `x, y`. Aberta, a ponta dos dedos fica longe da base. */
const hand = (x: number, y: number, open = true) => Array.from({ length: 21 }, (_, at) => (at === 0 ? { x, y: y + 0.05 } : { x: x + (at % 4) * 0.004, y: y - (at % 4 === 1 ? 0.1 : open ? 0.2 : 0.06) }));

test("todas as notas pertencem à escala ou ao acorde da vez", () => {
  const scale = new Set([2, 4, 6, 7, 9, 11, 1]);
  for (let step = 0; step <= END; step++) for (const { pitch, voice } of [...notesAt(step), ...crownAt(step)]) if (voice !== "crash") assert.ok(scale.has(pitch % 12), `${pitch} em ${step}`);
  assert.equal(chordAt(ROUND + CHORD).bass, 45);
});
test("em toda volta, cada naipe tem o que tocar, e a peça cresce até acabar", () => {
  const count = (round: number) => {
    const found = GROUPS.map(() => 0);
    for (let step = round * ROUND; step < (round + 1) * ROUND; step++) for (const { group } of notesAt(step)) found[group]++;
    return found;
  };
  for (let round = 0; round < 7; round++) assert.ok(count(round).every((notes) => notes >= 8), `volta ${round}`);
  const sum = (round: number) => count(round).reduce((a, b) => a + b);
  assert.ok(sum(5) > sum(0) * 2);
  assert.ok(swellAt(0) < swellAt(ROUND * 3) && swellAt(END) === 1);
  assert.ok(notesAt(END).length > 12 && notesAt(END + 1).length === 0 && paceAt(END - 1) < 0.7);
});
test("a altura cobre três zonas largas, sem exigir as bordas", () => {
  assert.equal(forceAt(0.85), 0);
  assert.equal(forceAt(0.2), 1);
  assert.deepEqual([0.7, 0.51, 0.3].map((y) => zoneOf(forceAt(y))), [0, 1, 2]);
  for (let y = 0; y < 1; y += 0.01) assert.ok(forceAt(y) >= forceAt(y + 0.01));
});
test("o lado destaca um naipe e nunca cala os outros", () => {
  for (const [at] of GROUPS.entries()) {
    const mix = mixOf((at + 0.5) / 4);
    assert.equal(mix.indexOf(Math.max(...mix)), at);
    assert.ok(Math.min(...mix) > 0.4);
    assert.equal(groupAt((at + 0.5) / 4), at);
  }
});
test("com uma mão, a altura manda dos dois lados da tela", () => {
  for (const x of [0.15, 0.45, 0.55, 0.85]) {
    const baton = createBaton();
    const at = (y: number, from: number) => {
      for (let step = 0; step < 30; step++) {
        baton.see([hand(x, y)], from + step * 33);
        baton.tick(0.033);
      }
      return baton.lead.force;
    };
    assert.ok(at(0.35, 1000) - at(0.9, 2000) > 0.6, `x ${x}`);
  }
});
test("a mão que rege não troca quando a outra entra ou quando elas se cruzam", () => {
  const baton = createBaton();
  baton.see([hand(0.3, 0.4)], 1000);
  baton.see([hand(0.8, 0.5), hand(0.31, 0.4)], 1033);
  baton.tick(0.2);
  assert.ok(Math.abs(baton.lead.hands[0].x - 0.69) < 0.03);
  assert.equal(baton.lead.hands.length, 2);
});
test("fechar segura, abrir solta, e uma leitura torta não conta", () => {
  assert.ok(spanOf(hand(0.5, 0.5)) > 1.5 && spanOf(hand(0.5, 0.5, false)) < 1.22);
  const baton = createBaton();
  const see = (open: boolean, at: number) => baton.see([hand(0.5, 0.5, open)], at);
  see(true, 1000);
  see(false, 1033);
  assert.equal(baton.lead.held, false);
  see(false, 1066);
  assert.equal(baton.lead.held, true);
  see(true, 1100);
  see(true, 1133);
  assert.equal(baton.lead.held, false);
});
test("a mão que some mantém o estado e depois volta aos poucos", () => {
  const baton = createBaton();
  for (let step = 0; step < 20; step++) {
    baton.see([hand(0.2, 0.35)], 1000 + step * 33);
    baton.tick(0.033);
  }
  const before = baton.lead.force;
  for (let step = 0; step < 12; step++) baton.see([], 1700 + step * 33);
  baton.tick(0.5);
  assert.equal(baton.lead.force, before);
  baton.tick(1);
  for (let step = 0; step < 60; step++) baton.tick(0.033);
  assert.ok(baton.lead.force < before && baton.lead.force > 0.42);
  for (let step = 0; step < 600; step++) baton.tick(0.033);
  assert.equal(baton.lead.aim, null);
});
test("qualquer balanço mexe só um pouco no andamento, e ele volta ao normal", () => {
  for (const hz of [0.4, 0.9, 1.45, 2.3, 4]) {
    const sway = createSway();
    let pace = 1;
    for (let at = 0; at < 8000; at += 33) {
      sway.feed(0.5 + Math.sin((at / 1000) * hz * Math.PI * 2) * 0.1, at);
      pace = sway.rest(0.033);
      assert.ok(pace >= 0.9 && pace <= 1.1, `${hz} deu ${pace}`);
    }
    for (let step = 0; step < 600; step++) pace = sway.rest(0.033);
    assert.ok(Math.abs(pace - 1) < 0.01);
  }
});
test("a entrada passa quando o gesto é feito, ou sozinha em menos de 15 segundos", () => {
  const guide = createGuide();
  const lead = { force: 0.4, aim: 0.5, pace: 1, held: false, hands: [] };
  let spent = 0;
  while (guide.tick(lead, 0.1)) spent += 0.1;
  assert.ok(spent < 14 && spent > 10);
  const quick = createGuide();
  const hands = [{ x: 0.5, y: 0.5, closed: false }];
  assert.equal(quick.tick({ ...lead, hands, force: 0.1 }, 0.1), "raise");
  quick.tick({ ...lead, hands, force: 0.9 }, 0.1);
  assert.equal(quick.tick({ ...lead, hands }, 1.4), "aside");
  quick.skip();
  assert.equal(quick.tick(lead, 0.1), null);
});
test("os trechos prontos cobrem todas as notas, sem juntar naipes diferentes", () => {
  const keys = new Map<string, string>();
  for (let step = 0; step <= END; step++) {
    const notes = [...notesAt(step), ...crownAt(step)];
    const blocks = blocksAt(step, true);
    assert.equal(blocks.reduce((sum, block) => sum + block.notes.length, 0), notes.length);
    for (const { key, group, voice, notes: own } of blocks) {
      assert.ok(own.every((note) => note.group === group && note.voice === voice));
      const pitches = own.map(({ pitch }) => pitch).sort().join();
      assert.equal(keys.get(key) ?? pitches, pitches);
      keys.set(key, pitches);
    }
  }
  // Cabe na memória de um celular e soa com poucas vozes ao mesmo tempo.
  assert.ok(keys.size < 260, `${keys.size}`);
});
