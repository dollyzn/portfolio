import assert from "node:assert/strict";
import { test } from "node:test";
import { finishRound, grant, grantAll, parseProgress, SECRETS, rankOf, knifeSteps, skinOf, SKIN_IDS, sortSkins, START, wasted, type GunId, type RoundResult } from "./progress.ts";

const pistol = (avg: number, misses = 0): RoundResult => ({ gun: "pistol", hits: 20, misses, accuracy: 20 / (20 + misses), avg, best: avg, series: [] });
const spray = (gun: GunId, accuracy: number): RoundResult => ({ gun, hits: 1, misses: 1, accuracy, avg: null, best: 3, series: [] });

test("terminar já libera uma skin, e só uma vez", () => {
  const first = finishRound(START, pistol(900, 5));
  assert.deepEqual(first.won, { guns: [], worlds: [], skins: ["eletrico"], knife: false });
  assert.deepEqual(finishRound(first.progress, pistol(900, 5)).won.skins, []);
});

test("não acertar nada não libera nada", () => {
  const nothing: RoundResult = { gun: "sniper", hits: 0, misses: 8, accuracy: 0, avg: null, best: null, series: [] };
  const { won, progress } = finishRound(START, nothing);
  assert.deepEqual(won, { guns: [], worlds: [], skins: [], knife: false });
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
  assert.deepEqual(progress.worlds, ["sala", "mar", "pista"]);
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

test("o histórico guarda as últimas 20, e só o que foi medido", () => {
  let progress = START;
  for (let round = 1; round <= 25; round++) progress = finishRound(progress, pistol(1000 - round)).progress;
  assert.equal(progress.history.pistol?.length, 20);
  assert.equal(progress.history.pistol?.at(-1), 975);
  const nothing: RoundResult = { gun: "sniper", hits: 0, misses: 8, accuracy: 0, avg: null, best: null, series: [] };
  assert.deepEqual(finishRound(progress, nothing).progress.history, progress.history);
  assert.deepEqual(parseProgress('{"history":{"pistol":[500,"x",null,-1],"smg":"x","bazuca":[1]},"daily":{"day":3}}'), { ...START, history: { pistol: [500] } });
});

test("o desafio do dia guarda o melhor tempo, e recomeça no dia seguinte", () => {
  const play = (from: typeof START, avg: number, day?: string) => finishRound(from, { ...pistol(avg), day }).progress;
  const first = play(START, 600, "2026-12-25");
  assert.deepEqual(first.daily, { day: "2026-12-25", time: 600 });
  assert.equal(play(first, 700, "2026-12-25").daily?.time, 600);
  assert.equal(play(first, 500).daily?.time, 600);
  assert.deepEqual(play(first, 700, "2026-12-26").daily, { day: "2026-12-26", time: 700 });
});

test("segredo vale uma vez", () => {
  const found = grant(START, SECRETS.bloco);
  assert.deepEqual(found.won.worlds, ["blocos"]);
  assert.deepEqual(grant(found.progress, SECRETS.bloco).won.worlds, []);
});

test("progresso salvo volta igual e lixo volta ao começo", () => {
  const saved = { ...grant(START, { guns: ["smg"], worlds: ["mar"], skins: ["terminal"] }).progress, skin: "terminal" as const, gun: "smg" as const, world: "mar" as const, records: { pistol: 512 }, history: { pistol: [700, 512], smg: [0.4] }, daily: { day: "2026-12-25", time: 512 } };
  assert.deepEqual(parseProgress(JSON.stringify(saved)), saved);
  for (const raw of [null, "", "{", "[]", "3", '{"skin":"pastel","open":"x","guns":3,"gun":"sniper","world":"mar","records":{"pistol":"a"},"sensitivity":99}']) {
    const progress = parseProgress(raw);
    assert.deepEqual({ ...progress, sensitivity: 1 }, START);
    assert.ok(progress.sensitivity <= 8);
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

test("a vibração vem ligada, e quem desligou continua sem", () => {
  assert.equal(parseProgress("{}").vibration, true);
  assert.equal(parseProgress(JSON.stringify({ vibration: false })).vibration, false);
});

test("a faca só sai com Elite nas quatro armas, e fica para sempre", () => {
  const almost = { ...START, records: { smg: 0.6, rifle: 0.65, sniper: 450 } };
  assert.equal(knifeSteps(almost.records), 3);
  assert.equal(finishRound(almost, pistol(560)).won.knife, false);
  const last = finishRound(almost, pistol(550));
  assert.equal(last.won.knife, true);
  assert.equal(last.progress.knife, true);
  // Uma rodada ruim depois não tira, nem anuncia de novo.
  const after = finishRound(last.progress, pistol(2000, 9));
  assert.equal(after.won.knife, false);
  assert.equal(after.progress.knife, true);
  assert.equal(parseProgress(JSON.stringify(after.progress)).knife, true);
  assert.equal(parseProgress('{"knife":"sim"}').knife, false);
});

test("as suas vêm antes, da mais rara ou da mais nova, e as que faltam da mais fácil", () => {
  let progress = finishRound(START, pistol(540)).progress;
  progress = grant(progress, SECRETS.organismo).progress;
  progress = grant(progress, SECRETS.criatura).progress;
  const byRarity = sortSkins(SKIN_IDS, { ...progress, sort: "raridade" });
  assert.deepEqual(byRarity.owned, ["diamante", "organismo", "pastel", "precisao", "mar", "grafite", "eletrico"]);
  assert.equal(byRarity.missing[0], "neon");
  assert.equal(byRarity.owned.length + byRarity.missing.length, SKIN_IDS.length);
  assert.deepEqual(sortSkins(SKIN_IDS, { ...progress, sort: "novas" }).owned.slice(0, 2), ["diamante", "organismo"]);
  // A ordem de chegada continua a mesma depois de guardar e ler.
  assert.deepEqual(parseProgress(JSON.stringify(progress)).open, progress.open);
});

test("cada arma guarda a skin dela, e a que não tem usa a de sempre", () => {
  const progress = parseProgress('{"skin":"mar","open":["mar","neon"],"outfit":{"smg":"neon","knife":"pastel","bazuca":"mar"}}');
  assert.deepEqual(progress.outfit, { smg: "neon" });
  assert.equal(skinOf(progress, "smg"), "neon");
  assert.equal(skinOf(progress, "knife"), "mar");
});

test("o que acabou de chegar fica marcado como novo até alguém ver", () => {
  const { progress } = finishRound(START, pistol(900, 5));
  assert.deepEqual(progress.fresh, ["eletrico"]);
  assert.deepEqual(finishRound(progress, pistol(900, 5)).progress.fresh, ["eletrico"]);
  assert.deepEqual(parseProgress(JSON.stringify(progress)).fresh, ["eletrico"]);
});

test("a trapaça libera tudo, sem mexer nos recordes", () => {
  const before = finishRound(START, pistol(800)).progress;
  const after = grantAll(before);
  assert.deepEqual([after.guns.length, after.worlds.length, after.open.length, after.knife], [4, 6, SKIN_IDS.length, true]);
  assert.deepEqual(after.records, before.records);
  assert.deepEqual(parseProgress(JSON.stringify(after)), after);
});
