import assert from "node:assert/strict";
import { test } from "node:test";
import { blend, contrast, INKS, inkOn, skyAt, under, VEIL } from "./sky.ts";
import { AIRS, clockAt, coarse, kindOf, KINDS, readReport, toClock, toSky } from "./weather.ts";

const answer = (current: object = {}, daily: object = {}) => ({
  utc_offset_seconds: -10800,
  current: { temperature_2m: 28.7, weather_code: 55, cloud_cover: 77, wind_speed_10m: 12.3, ...current },
  daily: { sunrise: ["2026-12-30T05:42"], sunset: ["2026-12-30T18:45"], ...daily },
});

test("lê a resposta do serviço de clima, e não quebra se ela mudar", () => {
  const report = readReport(answer())!;
  assert.equal(report.temperature, 29);
  assert.equal(report.kind, "rain");
  assert.equal(report.air.rain, 0.4);
  assert.ok(Math.abs(report.sunrise - 5.7) < 0.001 && report.sunset === 18.75);
  assert.equal(readReport(null), null);
  assert.equal(readReport({ error: true }), null);
  assert.equal(readReport(answer({ weather_code: "55" })), null);
});

test("cada código cai no tempo certo", () => {
  assert.deepEqual([0, 1, 2, 3, 45, 61, 73, 82, 86, 95, 99].map(kindOf), ["clear", "clear", "partly", "cloudy", "fog", "rain", "snow", "rain", "snow", "storm", "storm"]);
});

test("sem nascer ou pôr do sol, vale um dia comum", () => {
  const { sunrise, sunset } = readReport(answer({}, { sunrise: ["2026-06-21T00:00"], sunset: ["2026-06-21T00:00"] }))!;
  assert.deepEqual([sunrise, sunset], [6, 18]);
});

test("o sol do céu nasce e se põe na hora do lugar", () => {
  const day = { sunrise: 5.7, sunset: 18.75 };
  assert.ok(Math.abs(toSky(5.7, day) - 6) < 1e-9 && Math.abs(toSky(18.75, day) - 18) < 1e-9);
  for (let clock = 0; clock < 24; clock += 0.25) assert.ok(Math.abs(toClock(toSky(clock, day), day) - clock) < 1e-6, `${clock}`);
  assert.equal(clockAt(Date.UTC(2026, 11, 30, 17, 30), -10800), 14.5);
  assert.equal(clockAt(Date.UTC(2026, 11, 30, 1, 0), -10800), 22);
});

test("a posição perde a precisão antes de sair", () => {
  assert.equal(coarse(-15.79423), -15.8);
});

test("o texto dá para ler em qualquer hora, com qualquer tempo", () => {
  for (const kind of KINDS) for (let hour = 0; hour < 24; hour += 1 / 12) {
    const sky = under(skyAt(hour), AIRS[kind]);
    const ink = inkOn(sky);
    const ratio = contrast(INKS[ink], blend(blend(sky.top, sky.middle, 0.5), INKS[ink === "light" ? "dark" : "light"], VEIL));
    assert.ok(ratio >= 4.5, `${kind} ${hour.toFixed(2)}: ${ratio.toFixed(2)}`);
  }
});
