import assert from "node:assert/strict";
import { test } from "node:test";
import { blend, contrast, gloomOf, INKS, inkOn, isMoonlit, moonPhase, skyAt, sunAt, under, VEIL } from "./sky.ts";
import { AIRS, KINDS } from "./weather.ts";

const HOURS = Array.from({ length: 24 * 12 }, (_, step) => step / 12);

test("o céu muda aos poucos, sem salto nem na virada do dia", () => {
  const [first, last] = [skyAt(0), skyAt(23.9999)];
  assert.ok(first.top === last.top && first.low === last.low && Math.abs(first.power - last.power) < 0.001);
  for (const hour of HOURS) {
    const now = skyAt(hour);
    const soon = skyAt((hour + 1 / 60) % 24);
    assert.ok(Math.abs(now.power - soon.power) < 0.1 && Math.abs(now.lamps - soon.lamps) < 0.05, `${hour}`);
  }
});

test("a luz troca do sol para a lua quando está apagada", () => {
  for (const hour of [5.4, 18.6]) assert.equal(skyAt(hour).power, 0);
  assert.ok(isMoonlit(2) && isMoonlit(22) && !isMoonlit(12));
  assert.ok(sunAt(12)[1] > 0.45 && sunAt(0)[1] < -0.45 && Math.abs(sunAt(6)[1]) < 0.001);
});

test("o texto dá para ler em qualquer hora e com qualquer tempo", () => {
  for (const hour of HOURS) for (const kind of KINDS) {
    const sky = under(skyAt(hour), AIRS[kind]);
    const ink = inkOn(sky);
    const back = blend(blend(sky.top, sky.middle, 0.5), INKS[ink === "light" ? "dark" : "light"], VEIL);
    const ratio = contrast(INKS[ink], back);
    assert.ok(ratio >= 4.5, `${kind}, ${hour}: ${ratio.toFixed(2)}`);
  }
});

test("tempo limpo não muda o céu, e tempestade escurece e acende as luzes", () => {
  assert.equal(gloomOf(AIRS.clear), 0);
  assert.deepEqual(under(skyAt(12), AIRS.clear), skyAt(12));
  const storm = under(skyAt(12), AIRS.storm);
  assert.ok(storm.power < skyAt(12).power * 0.3 && storm.lamps > 0.5 && under(skyAt(0), AIRS.storm).stars < 0.05);
});

test("a fase da lua bate com o calendário", () => {
  // Cheia em 24 de dezembro de 2026, 1h28 UTC; nova em 7 de janeiro de 2027, 20h24 UTC.
  assert.ok(Math.abs(moonPhase(new Date("2026-12-24T01:28:00Z")) - 0.5) < 0.03);
  const fresh = moonPhase(new Date("2027-01-07T20:24:00Z"));
  assert.ok(Math.min(fresh, 1 - fresh) < 0.03);
});
