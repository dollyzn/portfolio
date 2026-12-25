import assert from "node:assert/strict";
import { test } from "node:test";
import { CROSSINGS, DOOR, HEAD, MAG_SIZE, MAGS, SMG_SECONDS, startDrill } from "./drills.ts";

/** Sorteio previsível. */
const seeded = (n: number) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
const options = (now = 0) => ({ now, reach: 4.8, random: seeded(5) });

test("pistola: 20 alvos, com o tempo de cada um", () => {
  const drill = startDrill("pistol", options(1000));
  for (let hit = 1; hit <= 20; hit++) drill.shoot(1000 + hit * 500, true);
  assert.ok(drill.done);
  assert.deepEqual(drill.result(), { gun: "pistol", hits: 20, misses: 0, accuracy: 1, avg: 500, best: 500, series: Array(20).fill(500) });
});

test("submetralhadora: vale o tempo no alvo, não importa a taxa de quadros", () => {
  for (const step of [7, 16, 50]) {
    const drill = startDrill("smg", options());
    // Metade do tempo no alvo; mirar sem atirar não conta.
    for (let now = 0; !drill.done; now += step) {
      drill.step(now, now % 10_000 < 7500, now % 10_000 < 5000);
      assert.ok(Math.abs(drill.target.x) <= 4.8 && drill.target.y >= 1.3 && drill.target.y <= 3.3);
    }
    const { accuracy, best } = drill.result();
    assert.ok(Math.abs(accuracy - 0.5) < 0.01, `${step} ms: ${accuracy}`);
    assert.ok(Math.abs(best! - SMG_SECONDS / 4) < 0.1);
    const { series } = drill.result();
    assert.equal(series.length, SMG_SECONDS);
    assert.ok(series[2]! > 0.9 && series[8] === 0);
  }
});

test("rifle: três pentes, e bala guardada conta como erro", () => {
  const drill = startDrill("rifle", options());
  let now = 0;
  let shots = 0;
  while (!drill.done) {
    drill.step(now, false, true);
    // Só o primeiro pente inteiro; nos outros, um tiro e mais nada.
    if (drill.ready(now) && (shots < MAG_SIZE || drill.left === MAG_SIZE)) {
      drill.shoot(now, true);
      shots++;
    }
    now += 100;
    assert.ok(now < 30_000, "a rodada tem que acabar sozinha");
  }
  assert.equal(shots, MAG_SIZE + MAGS - 1);
  assert.equal(drill.result().accuracy, shots / (MAGS * MAG_SIZE));
  assert.equal(drill.result().best, MAG_SIZE);
  // A primeira bala entrou nos três pentes; as outras, só em um.
  assert.ok(Math.abs(drill.result().series[0]! - 1) < 1e-9 && Math.abs(drill.result().series[5]! - 1 / MAGS) < 1e-9);
});

test("sniper: o tempo conta de quando o alvo aparece no vão", () => {
  const drill = startDrill("sniper", options());
  const edge = (DOOR.half * DOOR.behind) / DOOR.z;
  let now = 0;
  let seen: number | null = null;
  while (!drill.done) {
    drill.step(now, false, false);
    const { x, r, visible } = drill.target;
    if (visible && Math.abs(x) < edge + r) seen ??= now;
    else seen = null;
    if (seen !== null && now - seen >= 200 && drill.ready(now)) {
      drill.shoot(now, true);
      seen = null;
    }
    now += 1;
    assert.ok(now < 60_000);
  }
  const { hits, avg, misses } = drill.result();
  assert.equal(hits, CROSSINGS);
  assert.equal(misses, 0);
  assert.ok(Math.abs(avg! - 200) < 3, String(avg));
});

test("sniper: quem não atira perde todos e a rodada acaba", () => {
  const drill = startDrill("sniper", options());
  for (let now = 0; !drill.done && now < 60_000; now += 16) drill.step(now, false, false);
  assert.ok(drill.done);
  assert.deepEqual(drill.result(), { gun: "sniper", hits: 0, misses: CROSSINGS, accuracy: 0, avg: null, best: null, series: Array(CROSSINGS).fill(null) });
});

test("robôs: a cabeça fica na mesma altura, dentro da pista, e às vezes para", () => {
  for (const gun of ["pistol", "smg", "sniper"] as const) {
    const drill = startDrill(gun, { ...options(), bots: true });
    let still = 0;
    let last = drill.target.x;
    for (let now = 0; now < 15_000 && !drill.done; now += 16) {
      drill.step(now, false, false);
      const { x, y, r } = drill.target;
      assert.ok(y === HEAD.y && r === HEAD.r, gun);
      if (gun !== "sniper") assert.ok(Math.abs(x) <= 4.8);
      if (x === last) still++;
      last = x;
    }
    if (gun === "pistol") assert.ok(still > 100 && still < 800, String(still));
  }
});
