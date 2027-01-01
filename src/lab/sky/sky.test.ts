import assert from "node:assert/strict";
import { test } from "node:test";
import { facingOf, onScreen } from "../senses/facing.ts";
import { apart, bodiesAt, phaseOf, precession, skyOf, vectorOf, type BodyId } from "./heavens.ts";
import { CITIES, cityOf, offsetOf } from "./cities.ts";
import { lightOfStar } from "./light.ts";
import { declination } from "./north.ts";

const at = (when: string) => Date.parse(when);
const bodies = (when: string, place?: { lat: number; lon: number }) => Object.fromEntries(bodiesAt(at(when), place).map((one) => [one.id, one])) as Record<BodyId, ReturnType<typeof bodiesAt>[number]>;
const altitude = (v: readonly number[]) => (Math.asin(v[2]) * 180) / Math.PI;

test("no equinócio o sol cruza o equador do céu", () => {
  const { sun } = bodies("2025-03-20T09:01:00Z");
  assert.ok(apart(sun.at, vectorOf(0, 0)) < 0.03);
});
test("no eclipse de 8 de abril de 2024 a lua cobre o sol em Mazatlán, e não em Brasília", () => {
  const there = bodies("2024-04-08T18:09:00Z", { lat: 23.2, lon: -106.4 });
  assert.ok(apart(there.sun.at, there.moon.at) < 0.12, String(apart(there.sun.at, there.moon.at)));
  const here = bodies("2024-04-08T18:09:00Z", { lat: -15.8, lon: -47.9 });
  assert.ok(apart(here.sun.at, here.moon.at) > 0.6);
});
test("na lua cheia de 14 de março de 2025 ela está do outro lado do sol", () => {
  const { lit, gap } = phaseOf(bodiesAt(at("2025-03-14T06:55:00Z")));
  assert.ok(lit > 0.995 && gap > 178, String(gap));
  assert.equal(phaseOf(bodiesAt(at("2025-03-07T12:00:00Z"))).growing, true);
  assert.equal(phaseOf(bodiesAt(at("2025-03-22T12:00:00Z"))).growing, false);
});
test("os planetas batem com encontros conhecidos", () => {
  const close = bodies("2020-12-21T18:20:00Z");
  assert.ok(apart(close.jupiter.at, close.saturn.at) < 0.2, String(apart(close.jupiter.at, close.saturn.at)));
  const venus = bodies("2012-06-06T01:30:00Z");
  assert.ok(apart(venus.sun.at, venus.venus.at) < 0.3);
  const mercury = bodies("2019-11-11T15:20:00Z");
  assert.ok(apart(mercury.sun.at, mercury.mercury.at) < 0.1);
  const mars = bodies("2025-01-16T02:30:00Z");
  assert.ok(apart(mars.sun.at, mars.mars.at) > 174);
});
test("a Estrela Polar fica na altura da latitude, e o Cruzeiro do Sul não aparece em Londres", () => {
  const time = at("2026-12-31T22:00:00Z");
  const today = precession(time);
  const polaris = today(vectorOf(37.95, 89.264));
  assert.ok(Math.abs(altitude(skyOf({ lat: 51.5, lon: 0 }, time)(polaris)) - 51.5) < 0.8);
  for (let hour = 0; hour < 24; hour++) assert.ok(altitude(skyOf({ lat: 51.5, lon: 0 }, time + hour * 3_600_000)(vectorOf(186.65, -63.1))) < 0);
});
test("ao meio-dia solar de Brasília o sol está perto do ponto mais alto, ao norte em junho e ao sul em dezembro", () => {
  for (const [when, north] of [["2026-06-21T15:13:00Z", true], ["2026-12-21T15:10:00Z", false]] as const) {
    const spot = skyOf({ lat: -15.8, lon: -47.9 }, at(when))(bodies(when).sun.at);
    assert.ok(altitude(spot) > (north ? 50 : 81), when);
    assert.equal(spot[1] > 0, north);
  }
});
test("a bússola erra para oeste no Brasil e para leste na Califórnia, como nos mapas", () => {
  for (const [lat, lon, wanted] of [[-15.8, -47.9, -22], [-23.5, -46.6, -22], [51.5, 0, 1], [37.8, -122.4, 13], [-33.9, 151.2, 12.8]]) {
    const found = declination(lat, lon, 2026);
    assert.ok(Math.abs(found - wanted) < 2, `${lat},${lon}: ${found}`);
  }
});
test("celular em pé apontado para o norte olha para o horizonte norte", () => {
  const { out, up } = facingOf(0, 90, 0);
  assert.ok(-out[1] > 0.999 && Math.abs(out[2]) < 1e-9 && up[2] > 0.999);
});
test("a cidade de abertura vem do relógio do aparelho", () => {
  const now = at("2026-12-31T12:00:00Z");
  assert.equal(CITIES[cityOf("Europe/Lisbon", now)][0], "Lisboa");
  assert.equal(CITIES[cityOf("Asia/Seoul", now)][0], "Tóquio");
  assert.equal(offsetOf("Asia/Kolkata", now), 330);
});
test("a luz de Sírius saiu há oito anos e meio, e a de Rigel, em torno de 1170", () => {
  assert.equal(lightOfStar(0, 2026)?.left, 2017);
  assert.equal(lightOfStar(6, 2026)?.left, 1170);
  assert.equal(lightOfStar(19, 2026), null);
});
test("com o celular de lado, o alto da tela continua para cima", () => {
  // Virado para a esquerda: a borda direita do aparelho fica no alto.
  const lying = onScreen(facingOf(0, 0, -90), 90);
  assert.ok(lying.up[2] > 0.999 && Math.abs(lying.right[2]) < 1e-9);
});
