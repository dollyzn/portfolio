import assert from "node:assert/strict";
import { test } from "node:test";
import { finishRound, grant, parseProgress, SECRETS, rankOf, START, wasted, type GunId, type RoundResult } from "./progress.ts";

const pistol = (avg: number, misses = 0): RoundResult => ({ gun: "pistol", hits: 20, misses, accuracy: 20 / (20 + misses), avg, best: avg, series: [] });
const spray = (gun: GunId, accuracy: number): RoundResult => ({ gun, hits: 1, misses: 1, accuracy, avg: null, best: 3, series: [] });

test("terminar já libera uma skin, e só uma vez", () => {
  const first = finishRound(START, pistol(900, 5));
  assert.deepEqual(first.won, { guns: [], worlds: [], skins: ["eletrico"] });
  assert.deepEqual(finishRound(first.progress, pistol(900, 5)).won.skins, []);
});

test("não acertar nada não libera nada", () => {
  const nothing: RoundResult = { gun: "sniper", hits: 0, misses: 8, accuracy: 0, avg: null, best: null, series: [] };
  const { won, progress } = finishRound(START, nothing);
  assert.deepEqual(won, { guns: [], worlds: [], skins: [] });
  assert.deepEqual(progress.records, {});
  assert.ok(wasted(nothing));
});

test("a Pastel de Queijo exige rapidez e nenhum erro", () => {
  assert.deepEqual(finishRound(START, pistol(540)).won.skins, ["eletrico", "precisao", "mar", "pastel"]);
  assert.ok(!finishRound(START, pistol(540, 1)).won.skins.includes("pastel"));
  assert.ok(!finishRound(START, pistol(560)).won.skins.includes("pastel"));
});

test("cada arma abre a próxima", () => {
  let progress = finishRound(START, pistol(800, 2)).progress;
  assert.deepEqual(progress.guns, ["pistol", "smg"]);
  progress = finishRound(progress, spray("smg", 0.5)).progress;
  assert.deepEqual(progress.guns, ["pistol", "smg", "rifle"]);
  assert.deepEqual(progress.worlds, ["sala", "mar"]);
  progress = finishRound(progress, spray("rifle", 0.8)).progress;
  assert.deepEqual(progress.guns, ["pistol", "smg", "rifle", "sniper"]);
  assert.ok(progress.open.includes("camuflagem"));
});

test("o recorde só melhora: menos tempo na pistola, mais precisão na submetralhadora", () => {
  const first = finishRound(START, pistol(800));
  assert.equal(first.record, false);
  assert.equal(finishRound(first.progress, pistol(950)).progress.records.pistol, 800);
  assert.equal(finishRound(first.progress, pistol(700)).record, true);
  const tracked = finishRound(first.progress, spray("smg", 0.5)).progress;
  assert.equal(finishRound(tracked, spray("smg", 0.4)).progress.records.smg, 0.5);
  assert.equal(finishRound(tracked, spray("smg", 0.6)).progress.records.smg, 0.6);
});

test("segredo vale uma vez", () => {
  const found = grant(START, SECRETS.bloco);
  assert.deepEqual(found.won.worlds, ["blocos"]);
  assert.deepEqual(grant(found.progress, SECRETS.bloco).won.worlds, []);
});

test("progresso salvo volta igual e lixo volta ao começo", () => {
  const saved = { ...grant(START, { guns: ["smg"], worlds: ["mar"], skins: ["terminal"] }).progress, skin: "terminal" as const, gun: "smg" as const, world: "mar" as const, records: { pistol: 512 } };
  assert.deepEqual(parseProgress(JSON.stringify(saved)), saved);
  for (const raw of [null, "", "{", "[]", "3", '{"skin":"pastel","open":"x","guns":3,"gun":"sniper","world":"mar","records":{"pistol":"a"},"sensitivity":99}']) {
    const progress = parseProgress(raw);
    assert.deepEqual({ ...progress, sensitivity: 1 }, START);
    assert.ok(progress.sensitivity <= 3);
  }
});

test("o progresso da primeira versão não se perde", () => {
  const progress = parseProgress('{"skin":"mar","open":["grafite","mar"],"smg":true,"best":612,"sound":false,"sensitivity":1.4}');
  assert.deepEqual(progress.guns, ["pistol", "smg"]);
  assert.equal(progress.records.pistol, 612);
  assert.equal(progress.skin, "mar");
});

test("a patente sobe com o recorde, para o lado certo em cada arma", () => {
  assert.deepEqual(rankOf("pistol", 1200), { level: 0, id: "recruta", next: 900 });
  assert.deepEqual(rankOf("pistol", 430), { level: 4, id: "lenda", next: null });
  assert.equal(rankOf("smg", 0.1).id, "recruta");
  assert.deepEqual(rankOf("smg", 0.6), { level: 3, id: "elite", next: 0.75 });
});

test("mira e volume fora do lugar voltam para o padrão ou para o limite", () => {
  const { crosshair, soundVolume, musicVolume } = parseProgress(JSON.stringify({ crosshair: { shape: "estrela", color: "verde", size: 99 }, soundVolume: -3, musicVolume: "alto" }));
  assert.deepEqual(crosshair, { shape: "cruz", color: "verde", size: 2 });
  assert.deepEqual([soundVolume, musicVolume], [0, 1]);
});
