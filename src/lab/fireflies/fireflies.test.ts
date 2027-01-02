import assert from "node:assert/strict";
import { test } from "node:test";
import { readMail } from "./mail.ts";
import { CHORDS, hitsOf, TWISTS } from "./song.ts";
import { alignedOf, BAR, driftOf, glowOf, LAYERS, lateOf, orderOf, partsOf, PERIOD, scare, scatter } from "./swarm.ts";

test("espantado, o vaga-lume volta ao passo sozinho, sem passar do ponto", () => {
  for (let luck = 0; luck < 1; luck += 0.05) {
    const fly = scare(1000, 0, luck);
    assert.ok(Math.abs(fly.start) > 1.6 && Math.abs(fly.start) < 2.9);
    let before = Math.abs(driftOf(fly, 1000));
    assert.ok(Math.abs(before - Math.abs(fly.start)) < 1e-9);
    for (let now = 1000; now < 30_000; now += 100) {
      const drift = driftOf(fly, now);
      assert.ok(Math.sign(drift) === Math.sign(fly.start) && Math.abs(drift) <= before + 1e-9);
      before = Math.abs(drift);
    }
    assert.ok(alignedOf(driftOf(fly, 2000)) < 0.05, "já começou no passo");
    assert.equal(alignedOf(driftOf(fly, 1000 + 18_000)), 1, "demorou demais");
    assert.equal(lateOf(driftOf(fly, 1000 + 25_000)), 0);
  }
});

test("fora do tempo o grupo não tem ordem, e em vinte segundos tem toda", () => {
  const flies = [0.05, 0.3, 0.55, 0.8, 0.95].map((luck) => scare(0, 0, luck));
  const orders = [0, 3, 6, 9, 12, 20].map((seconds) => orderOf(flies.map((fly) => driftOf(fly, seconds * 1000))));
  // No começo ela até cai: dois lados opostos se cruzam antes de se juntar.
  assert.ok(Math.min(...orders.slice(0, 2)) < 0.4, `${orders}`);
  orders.slice(2).forEach((order, at, all) => assert.ok(!at || order > all[at - 1], `${orders}`));
  assert.ok(orders[5] > 0.99);
});

test("o brilho é suave: nunca pula, e acende uma vez por segundo", () => {
  let peaks = 0;
  for (let now = 0; now < 10_000; now += 10) {
    const [a, b, c] = [now - 10, now, now + 10].map((at) => glowOf(at, 0.7));
    assert.ok(Math.abs(b - a) < 0.08, `salto de ${b - a}`);
    if (b > a && b >= c && b > 0.5) peaks++;
  }
  assert.equal(peaks, 10);
  // No passo, o pico é em cima do tempo. Fora dele, atrasa junto com o som.
  assert.ok(glowOf(PERIOD * 4, 0) > 0.999);
  assert.ok(glowOf(PERIOD * 4 + lateOf(1.2), 1.2) > 0.999);
});

test("com qualquer número de aparelhos, toda parte é tocada uma vez só", () => {
  for (let count = 1; count <= 6; count++)
    for (const turn of [0, 1, 5, 17]) {
      const all = Array.from({ length: count }, (_, seat) => partsOf(count, seat, turn));
      assert.deepEqual(all.flat().sort(), [...LAYERS].sort());
      assert.ok(all.every((parts) => parts.length), "alguém ficou sem parte");
    }
  // Passar adiante roda as partes: depois de uma volta, todas passaram por mim.
  assert.deepEqual(new Set([0, 1, 2, 3, 4, 5].map((turn) => partsOf(6, 2, turn)[0])).size, 6);
});

test("toda nota cabe no tom, em todos os jeitos", () => {
  const scale = new Set([5, 7, 8, 10, 0, 1, 3]);
  let heard = 0;
  for (let twist = 0; twist < TWISTS; twist++)
    for (const layer of LAYERS) {
      let mine = 0;
      for (let step = 0; step < BAR * 16; step++)
        for (const { voice, note, loud } of hitsOf(layer, step, twist)) {
          mine++;
          assert.ok(loud > 0 && loud <= 1);
          if (voice === "bass" || voice === "blade") assert.ok(scale.has(note! % 12), `${layer} ${note}`);
        }
      assert.ok(mine, `${layer} calada no jeito ${twist}`);
      heard += mine;
    }
  assert.ok(heard > 1000);
  for (const { notes } of CHORDS) for (const note of notes) assert.ok(scale.has(note % 12));
  // Antes do zero da hora comum a música é a mesma.
  assert.deepEqual(hitsOf("bass", -BAR * 16), hitsOf("bass", 0));
});

test("recado torto de outro aparelho não entra", () => {
  const fly = { since: 5, start: 1, twist: 2 };
  assert.deepEqual(readMail({ t: "fly", fly, more: 1 }), { t: "fly", fly });
  assert.deepEqual(readMail({ t: "turn", turn: 3 }), { t: "turn", turn: 3 });
  for (const bad of [null, 3, "fly", {}, { t: "fly" }, { t: "fly", fly: { ...fly, start: 9 } }, { t: "fly", fly: { ...fly, since: NaN } }, { t: "fly", fly: { ...fly, twist: 0.5 } }, { t: "spark", at: "1" }, { t: "turn", turn: -1 }, { t: "turn", turn: 1e9 }]) assert.equal(readMail(bad), null);
});

test("o susto de todos tira a roda do passo, com qualquer sorte e de dois a seis", () => {
  const lucks = [0, 0.25, 0.5, 0.75, 0.999];
  for (let count = 2; count <= 6; count++)
    for (const first of lucks)
      for (const rest of lucks) {
        const flies = Array.from({ length: count }, (_, seat) => scatter(0, 0, seat, seat ? rest : first));
        assert.ok(orderOf(flies.map((fly) => driftOf(fly, 0))) < 0.9, `${count} aparelhos, ${first} e ${rest}`);
      }
});
