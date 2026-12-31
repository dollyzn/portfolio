import assert from "node:assert/strict";
import { test } from "node:test";
import { createBeat, dynamicName, FASTEST, partOf, sidesOf, SLOWEST, tempoAt, tempoName, volumeAt } from "./baton.ts";
import { bassAt, liftAt, melodyAt, placeOn, ROUND } from "./score.ts";

test("a frase começa subindo de si a fá sustenido", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((step) => melodyAt(step)?.pitch), [47, 49, 50, 52, 54]);
  assert.deepEqual(melodyAt(6), { pitch: 54, length: 2 });
  assert.equal(melodyAt(7), null);
  assert.equal(melodyAt(ROUND)?.pitch, 47);
});
test("na pauta, cada letra ocupa um lugar, e o mi sustenido fica no lugar do mi", () => {
  assert.deepEqual([47, 49, 50, 52, 54].map(placeOn), [-4, -3, -2, -1, 0]);
  assert.equal(placeOn(53), placeOn(52));
});
test("o baixo marca os tempos, e a melodia sobe a cada volta", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(bassAt), [35, null, 42, null, 35]);
  assert.deepEqual([0, ROUND, ROUND * 2, ROUND * 9].map(liftAt), [0, 12, 24, 24]);
});
test("andamento e volume têm nome", () => {
  assert.equal(tempoName(SLOWEST), "Largo");
  assert.equal(tempoName(FASTEST), "Prestissimo");
  assert.equal(dynamicName(0), "pp");
  assert.equal(dynamicName(1), "ff");
  assert.ok(Math.abs(partOf(tempoAt(0.37)) - 0.37) < 1e-9);
  assert.equal(volumeAt(0.05), 1);
  assert.equal(volumeAt(0.95), 0);
});

/** Uma mão que sobe e desce `bpm` vezes por minuto, vista a 30 quadros por segundo. */
const wave = (bpm: number, reach: number, seconds = 5) => {
  const beat = createBeat();
  const heard: number[] = [];
  for (let at = 0; at < seconds * 1000; at += 33) {
    const bpmNow = beat(0.5 + Math.sin((at / 60_000) * bpm * Math.PI * 2) * reach + Math.sin(at) * 0.004, at + 5000);
    if (bpmNow) heard.push(bpmNow);
  }
  return heard;
};
test("reger no ritmo dá o andamento", () => {
  for (const bpm of [60, 100, 150, 200]) {
    const last = wave(bpm, 0.12).at(-1)!;
    assert.ok(Math.abs(last - bpm) / bpm < 0.1, `${bpm} virou ${last}`);
  }
});
test("mão parada que treme não muda nada", () => assert.deepEqual(wave(120, 0.012), []));

test("a mão da direita rege, já com a imagem espelhada", () => {
  const { volume, tempo } = sidesOf([{ x: 0.2, y: 0.4 }, { x: 0.8, y: 0.6 }]);
  assert.equal(tempo?.y, 0.4);
  assert.equal(volume?.y, 0.6);
  assert.deepEqual(Object.keys(sidesOf([{ x: 0.9, y: 0.5 }])), ["volume"]);
  assert.deepEqual(sidesOf([]), {});
});
