import assert from "node:assert/strict";
import { test } from "node:test";
import { createFlight, LONG, nudged, RATE, smoothed, tuned } from "./flight.ts";

const fly = (flight: ReturnType<typeof createFlight>, note: (time: number) => number | null, seconds: number, free?: { low: number; high: number }) => {
  for (let time = 0; time < seconds; time += 1 / 60) {
    const heard = note(time);
    flight.feed(heard === null ? null : { note: heard, loud: 0.6 }, 1 / 60, free);
  }
};

test("o pássaro só anda com som, e um respiro curto não o para", () => {
  const flight = createFlight();
  fly(flight, () => null, 3);
  assert.equal(flight.state, "waiting");
  fly(flight, () => 80, 1);
  fly(flight, () => null, 0.3);
  assert.equal(flight.state, "flying");
  fly(flight, () => null, 5);
  assert.equal(flight.state, "resting");
  assert.ok(flight.part * LONG < 1.6);
  fly(flight, () => 84, LONG);
  assert.equal(flight.state, "over");
  assert.equal(flight.points.length, LONG * RATE);
});
test("a nota mais aguda fica mais alta, e uma voz grave usa a mesma tela que um assobio", () => {
  for (const base of [48, 90]) {
    const flight = createFlight();
    fly(flight, (time) => base + Math.sin(time * 2) * 9, 6);
    const low = flight.heightOf(base - 9);
    const high = flight.heightOf(base + 9);
    assert.ok(low >= 0 && low < 0.2 && high > 0.8 && high <= 1, `${base} ${low} ${high}`);
  }
});
test("uma leitura errada no meio não faz o pássaro saltar", () => {
  const flight = createFlight();
  fly(flight, () => 80, 1);
  flight.feed({ note: 56, loud: 0.5 }, 1 / 60);
  fly(flight, () => 80, 0.2);
  assert.ok(Math.min(...flight.points.map(({ note }) => note)) > 79.9);
});
test("com o cursor, toda nota cai na escala; com a voz, só é ajustada", () => {
  for (let note = 58; note < 90; note += 0.37) assert.ok([0, 2, 4, 7, 9].includes(((tuned(note) % 12) + 12) % 12) && Math.abs(tuned(note) - note) <= 1.6);
  assert.ok(Math.abs(nudged(70.4) - 70.12) < 1e-9);
});
test("alisar mantém o tamanho e a altura de uma linha reta", () => assert.deepEqual(smoothed([2, 2, 2, 2], 2), [2, 2, 2, 2]));
