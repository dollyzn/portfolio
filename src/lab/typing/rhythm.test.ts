import assert from "node:assert/strict";
import { test } from "node:test";
import { KEYS, mouldOf, rhythmOf, scarsOf, seedOf } from "./rhythm.ts";

const repeat = (gaps: number[], times: number) => Array.from({ length: times }, () => gaps).flat();

test("ritmo de relógio vira arco, e ritmo quebrado vira verticilo", () => {
  assert.equal(rhythmOf(repeat([150, 155, 148], 10)).pattern, "arch");
  assert.equal(rhythmOf(repeat([80, 300, 130, 420], 8)).pattern, "whorl");
});

test("na presilha, quem acelera abre para um lado e quem freia para o outro", () => {
  const steps = Array.from({ length: 30 }, (_, at) => 220 - at * 4);
  assert.equal(rhythmOf(steps).pattern, "loopLeft");
  assert.equal(rhythmOf([...steps].reverse()).pattern, "loopRight");
});

test("a pausa vira cicatriz e não mexe na velocidade", () => {
  const gaps = [...repeat([150], 10), 2000, ...repeat([150], 10)];
  const { pace, pauses } = rhythmOf(gaps);
  assert.deepEqual([pace, pauses], [150, 1]);
  assert.equal(scarsOf(gaps).length, 1);
  assert.ok(scarsOf([3500])[0].long > scarsOf([1000])[0].long);
  assert.equal(scarsOf(repeat([1500], 20)).length, 5);
});

test("quem digita rápido tem linhas mais finas", () => {
  assert.ok(mouldOf(rhythmOf(repeat([100], 9))).gap < mouldOf(rhythmOf(repeat([400], 9))).gap);
});

test("o par que não é usado se anula, sem ser o mesmo objeto", () => {
  const { cores, deltas } = mouldOf(rhythmOf(repeat([150], 9)));
  assert.deepEqual(cores[1], deltas[1]);
  assert.notEqual(cores[1], deltas[1]);
});

test("o mesmo ritmo dá sempre o mesmo desenho, e um intervalo diferente muda", () => {
  assert.deepEqual(seedOf(7, 180), seedOf(7, 180));
  assert.notDeepEqual(seedOf(7, 180), seedOf(7, 210));
});

test("todas as gotas caem dentro do dedo, até depois de uma hora parado", () => {
  for (let at = 0; at < KEYS; at++) for (const gap of [0, 90, 700, 3_600_000]) assert.ok(Math.hypot(seedOf(at, gap).x / 0.78, seedOf(at, gap).y) < 0.95);
});

test("sem nenhuma tecla, ou só com pausas, nada quebra", () => {
  for (const gaps of [[], [5000]]) assert.equal(Object.values(mouldOf(rhythmOf(gaps)).cores[0]).some(Number.isNaN), false);
});
