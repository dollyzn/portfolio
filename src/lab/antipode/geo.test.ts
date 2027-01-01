import assert from "node:assert/strict";
import { test } from "node:test";
import { antipodeOf, kmBetween, lightOf, nearestTo, placeOf, seaOffset, sunAt, sunHeight, vectorOf, type City } from "./geo.ts";

const BRASILIA = { lat: -15.8, lon: -47.9 };
const MANILA: City = ["Manila", "Manila", 14.6, 121];
const LONDON: City = ["Londres", "London", 51.5, -0.1];
const near = (actual: number, expected: number, slack: number) => assert.ok(Math.abs(actual - expected) <= slack, `${actual} longe de ${expected}`);

test("o outro lado de Brasília fica no mar das Filipinas", () => {
  const other = antipodeOf(BRASILIA);
  near(other.lat, 15.8, 1e-9);
  near(other.lon, 132.1, 1e-9);
  assert.equal(nearestTo(other, [LONDON, MANILA]).city, MANILA);
});
test("o outro lado do outro lado é aqui, a meia volta de distância", () => {
  const back = antipodeOf(antipodeOf(BRASILIA));
  near(back.lon, BRASILIA.lon, 1e-9);
  near(kmBetween(BRASILIA, antipodeOf(BRASILIA)), Math.PI * 6371, 1);
  assert.deepEqual(antipodeOf({ lat: 0, lon: 180 }), { lat: 0, lon: 0 });
});
test("ir para o vetor e voltar não muda o lugar", () => {
  for (const place of [BRASILIA, { lat: 60, lon: 170 }, { lat: -89, lon: -10 }]) {
    const back = placeOf(vectorOf(place));
    near(back.lat, place.lat, 1e-9);
    near(back.lon, place.lon, 1e-9);
  }
});
test("de Brasília a Londres são uns 8.800 km", () => near(kmBetween(BRASILIA, { lat: 51.5, lon: -0.1 }), 8780, 60));

test("o Sol fica a pino onde deve", () => {
  near(sunAt(Date.UTC(2026, 5, 21, 12)).lat, 23.4, 0.2);
  near(sunAt(Date.UTC(2026, 11, 21, 12)).lat, -23.4, 0.2);
  near(sunAt(Date.UTC(2026, 2, 20, 15)).lat, 0, 0.6);
  // Meio-dia em Greenwich, com os 14 minutos de atraso de fevereiro.
  near(sunAt(Date.UTC(2026, 1, 11, 12)).lon, 3.55, 0.3);
});
test("dia aqui é noite do outro lado", () => {
  const noon = Date.UTC(2026, 9, 1, 15);
  assert.equal(lightOf(sunHeight(BRASILIA, noon)), "day");
  assert.equal(lightOf(sunHeight(antipodeOf(BRASILIA), noon)), "night");
  near(sunHeight(BRASILIA, noon), -sunHeight(antipodeOf(BRASILIA), noon), 1e-6);
});
test("o fuso do mar muda a cada 15 graus", () => {
  assert.equal(seaOffset(132.1), 9 * 3600);
  assert.equal(seaOffset(-47.9), -3 * 3600);
  assert.equal(seaOffset(3), 0);
});
