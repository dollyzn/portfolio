import assert from "node:assert/strict";
import { test } from "node:test";
import { finishRound, parseProgress, START, summarize, unlock } from "./progress.ts";

const round = (time: number, misses = 0) => summarize(Array.from({ length: 20 }, () => time), misses);

test("resume a rodada", () => {
  const result = summarize([400, 600], 2);
  assert.deepEqual(result, { avg: 500, best: 400, accuracy: 0.5, misses: 2 });
});

test("terminar já libera uma skin, e só uma vez", () => {
  const first = finishRound(START, round(900, 5));
  assert.deepEqual(first.won, ["eletrico"]);
  assert.equal(first.progress.smg, false);
  assert.deepEqual(finishRound(first.progress, round(900, 5)).won, []);
});

test("a Pastel de Queijo exige rapidez e nenhum erro", () => {
  assert.deepEqual(finishRound(START, round(540)).won, ["eletrico", "precisao", "mar", "pastel"]);
  assert.ok(!finishRound(START, round(540, 1)).won.includes("pastel"));
  assert.ok(!finishRound(START, round(560)).won.includes("pastel"));
});

test("90% de precisão libera a submetralhadora e o recorde só melhora", () => {
  const { progress } = finishRound(START, round(800, 2));
  assert.equal(progress.smg, true);
  const worse = finishRound(progress, round(950, 9)).progress;
  assert.equal(worse.smg, true);
  assert.equal(worse.best, 800);
});

test("progresso salvo volta igual e lixo volta ao começo", () => {
  const saved = { ...unlock(START, "terminal"), skin: "terminal" as const, best: 512 };
  assert.deepEqual(parseProgress(JSON.stringify(saved)), saved);
  for (const raw of [null, "", "{", "[]", "3", '{"skin":"pastel","open":"x","sensitivity":99}']) {
    const progress = parseProgress(raw);
    assert.equal(progress.skin, "grafite");
    assert.deepEqual(progress.open, ["grafite"]);
    assert.ok(progress.sensitivity <= 3);
  }
});
