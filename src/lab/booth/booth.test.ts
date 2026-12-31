import assert from "node:assert/strict";
import { test } from "node:test";
import { headOf } from "../audio/tape.ts";
import { CHORDS, cutsOf, dropAfter, FULL_RISE, hitsOf, LAYERS, LOOP, nextTake, rollAt, TAKES, type Take } from "./mix.ts";

const FA_MENOR = [5, 7, 8, 10, 0, 1, 3];
test("todo som cai na régua, dentro da volta, e toda nota é de fá menor", () => {
  for (const layer of LAYERS) for (const take of TAKES[layer])
    for (const { step, long, loud, note, sound } of take) {
      assert.ok(Number.isInteger(step) && step >= 0 && step < LOOP && long > 0 && loud > 0 && loud <= 1, `${layer} ${sound} ${step}`);
      if (note !== undefined && layer !== "chords") assert.ok(FA_MENOR.includes(note % 12), `${sound} ${note}`);
    }
  for (const { root, notes } of CHORDS) for (const note of [root, ...notes]) assert.ok(FA_MENOR.includes(note % 12));
});
test("nenhuma combinação deixa duas notas brigando no tempo forte", () => {
  // Semitom entre o detalhe e o acorde só é aceito se a própria nota já está no acorde.
  for (const take of TAKES.detail) for (const { step, note } of take) {
    if (step % 4 || note === undefined) continue;
    const { notes } = CHORDS[Math.floor(step / 16)];
    const own = notes.some((one) => (one - note) % 12 === 0);
    assert.ok(own || !notes.some((one) => (((note - one) % 12) + 12) % 12 === 1), `${step} ${note}`);
  }
});
test("as três versões de cada camada são diferentes, e o toque dá a volta", () => {
  for (const layer of LAYERS) assert.equal(new Set(TAKES[layer].map((take) => JSON.stringify(take))).size, 3);
  let take: Take = 0;
  const seen = Array.from({ length: 4 }, () => (take = nextTake(take)));
  assert.deepEqual(seen, [1, 2, 3, 0]);
  assert.deepEqual(hitsOf("beat", 0), []);
});
test("o filtro no meio não tira nada, e cada ponta tira só um lado", () => {
  assert.ok(cutsOf(0).low >= 16000 && cutsOf(0).high <= 20);
  assert.ok(cutsOf(-1).low < 200 && cutsOf(-1).high <= 20);
  assert.ok(cutsOf(1).high > 2300 && cutsOf(1).low >= 16000);
});
test("a virada cai no começo de um compasso, com um tempo de silêncio antes", () => {
  for (let step = 0; step < 64; step++) {
    const drop = dropAfter(step);
    assert.ok(drop % 16 === 0 && drop - step >= 4 && drop - step < 20);
  }
  assert.deepEqual([0, 40, 90, FULL_RISE * 2].map((held) => rollAt(held).every), [4, 2, 1, 1]);
});
test("o arquivo gravado diz o tamanho certo", () => {
  const view = new DataView(headOf(400, 48000));
  assert.deepEqual([view.getUint32(4, true), view.getUint32(24, true), view.getUint32(28, true), view.getUint32(40, true)], [436, 48000, 192000, 400]);
});
