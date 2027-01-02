import assert from "node:assert/strict";
import { test } from "node:test";
import cities from "./cities.json" with { type: "json" };
import { antipodeOf, lightOf, sunHeight, type City } from "./geo.ts";
import { pitchOf, placeAt, songOf, tunnelOf } from "./trip.ts";

const LIST = cities as City[];
const BRASILIA = { lat: -15.8, lon: -47.9 };

test("o túnel para o lado oposto passa pelo centro, e um túnel curto mal desce", () => {
  const whole = tunnelOf(BRASILIA, antipodeOf(BRASILIA));
  assert.ok(Math.abs(whole.km - 12_742) < 1 && Math.abs(whole.depth - 6371) < 1 && whole.low < 1e-6);
  const short = tunnelOf(BRASILIA, { lat: -23.5, lon: -46.6 });
  assert.ok(short.depth < 20 && short.km < short.over, JSON.stringify(short));
});
test("o nascer do sol, o pôr e a meia-noite caem onde o sol diz", () => {
  for (let day = 0; day < 365; day += 9)
    for (let hour = 0; hour < 24; hour += 5)
      for (const lat of [-50, -20, 0, 33, 50]) {
        const time = Date.UTC(2026, 0, 1 + day, hour);
        for (const moment of ["rise", "set"] as const) {
          const place = placeAt(moment, time, lat)!;
          assert.ok(Math.abs(sunHeight(place, time) - 1) < 0.01);
          // Quem chega ainda vê o sol, mesmo com o relógio um pouco atrás ou cinco minutos depois.
          for (const later of [-10_000, 0, 30_000, 300_000]) assert.equal(lightOf(sunHeight(place, time + later)), "low");
          assert.equal(sunHeight(place, time + 600_000) > sunHeight(place, time), moment === "rise");
        }
        const deep = placeAt("midnight", time, lat)!;
        assert.ok(sunHeight(deep, time) <= sunHeight(deep, time + 3_600_000) && sunHeight(deep, time) <= sunHeight(deep, time - 3_600_000));
      }
  assert.equal(placeAt("rise", Date.UTC(2026, 5, 21), 85), null);
});
test("os dois lados do mundo têm a mesma melodia, uma virada em relação à outra", () => {
  for (const [, , lat, lon] of LIST) {
    const [one, other] = [songOf({ lat, lon }), songOf(antipodeOf({ lat, lon }))];
    assert.equal(one.root, other.root);
    one.line.forEach((step, at) => assert.equal(step === null ? null : 7 - step, other.line[at]));
    assert.ok(one.line.filter((step) => step !== null).length >= 4);
    for (const step of one.line) if (step !== null) assert.ok(pitchOf(one, step) >= 57 && pitchOf(one, step) <= 92, String(pitchOf(one, step)));
  }
});
