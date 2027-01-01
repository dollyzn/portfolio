import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BEASTS, handFor, handsFor, RARE, shapeHand, SOLO, type Beast, type Deep, type Spot } from "./hands.ts";
import { areaOf, createMorph, trace } from "./outline.ts";
import { choose, createHold, duoScores, fitOf, readHand, soloScores } from "./poses.ts";
import { createTracker, nearOf } from "./steady.ts";
import { HOME, landed, lifted, throwOf } from "./candle.ts";
import { TUNING } from "./tuning.ts";

const seeded = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const shaken = (hand: readonly Spot[], turn: number, scale: number, noise: number) => {
  const random = seeded();
  const jolt = () => (random() - 0.5) * 2 * noise * scale;
  return hand.map(({ x, y }) => ({ x: (x * Math.cos(turn) - y * Math.sin(turn)) * scale + 40 + jolt(), y: (x * Math.sin(turn) + y * Math.cos(turn)) * scale - 12 + jolt() }));
};
const poseOf = (hand: readonly Spot[], world?: readonly Deep[]) => choose(soloScores(readHand(hand, world))).beast;

test("cada pose vira o seu bicho, mesmo torta, longe e tremendo", () => {
  for (const pose of SOLO) for (const turn of [-0.25, 0, 0.2]) for (const scale of [0.1, 90]) assert.equal(poseOf(shaken(handFor(pose), turn, scale, 0.02)), pose, `${pose} ${turn} ${scale}`);
});
test("a mão espelhada faz o mesmo bicho", () => {
  for (const pose of SOLO) assert.equal(poseOf(handFor(pose).map(({ x, y }) => ({ x: -x, y }))), pose);
});

type Real = { want: Beast | null; kind: string; p: number[]; w: number[] };
const { hands: real } = JSON.parse(readFileSync(new URL("./real-hands.json", import.meta.url), "utf8")) as { hands: Real[] };
const spots = (flat: number[]) => Array.from({ length: 21 }, (_, at) => ({ x: flat[at * 2], y: flat[at * 2 + 1] }));
const deep = (flat: number[]) => Array.from({ length: 21 }, (_, at) => ({ x: flat[at * 3], y: flat[at * 3 + 1], z: flat[at * 3 + 2] }));
test("mãos de gente de verdade: acerta quase todas e quase nunca troca de bicho", () => {
  let [right, wrong] = [0, 0];
  const missed: string[] = [];
  for (const { want, kind, p, w } of real) {
    const got = poseOf(spots(p), deep(w));
    if (got === want) right++;
    else {
      missed.push(`${kind}: ${got}`);
      if (got) wrong++;
    }
  }
  assert.ok(real.length > 90);
  assert.ok(right / real.length > 0.95, `${right} de ${real.length}: ${missed.join(", ")}`);
  assert.ok(wrong / real.length < 0.03, missed.join(", "));
});
test("as mesmas mãos, menores, espelhadas e com a câmera tremendo", () => {
  const random = seeded(3);
  let right = 0;
  const sure = real.filter(({ want }) => want);
  for (const { want, p, w } of sure) {
    const hand = spots(p).map(({ x, y }) => ({ x: -x * 0.4 + (random() - 0.5) * 3, y: y * 0.4 + (random() - 0.5) * 3 }));
    if (poseOf(hand, deep(w).map((spot) => ({ ...spot, x: -spot.x }))) === want) right++;
  }
  assert.ok(right / sure.length > 0.92, `${right} de ${sure.length}`);
});

test("os bichos de duas mãos saem de mãos reais lado a lado, e não de mãos longe uma da outra", () => {
  const of = (kind: string) => real.find((one) => one.kind === kind)!;
  const placed = ({ p }: Real, x: number, mirror = false) => {
    const hand = spots(p);
    const reading = readHand(hand);
    return readHand(hand.map((spot) => ({ x: (((spot.x - reading.heart.x) * (mirror ? -1 : 1)) / reading.palm) + x, y: (spot.y - reading.heart.y) / reading.palm })));
  };
  const duo = (a: Real, b: Real, gap = 2.1) => choose(duoScores(placed(a, 0, true), placed(b, gap))).beast;
  assert.equal(duo(of("palm"), of("stop")), "owl");
  assert.equal(duo(of("peace"), of("peace")), "crab");
  assert.equal(duo(of("fist"), of("peace")), "snail");
  assert.equal(duo(of("palm"), of("palm"), 9), null);
});
test("as poses que o teatro ensina são as que ele reconhece", () => {
  for (const beast of BEASTS) {
    const hands = handsFor(beast).map((hand) => readHand(hand));
    assert.equal(choose(hands.length > 1 ? duoScores(hands[0], hands[1]) : soloScores(hands[0])).beast, beast, beast);
  }
});
test("o raro só nasce das duas mãos de costas uma para a outra", () => {
  const [left, right] = handsFor(RARE).map((hand) => readHand(hand));
  assert.equal(choose(duoScores(left, right)).beast, RARE);
  const [up] = handsFor("owl").map((hand) => readHand(hand));
  assert.notEqual(choose(duoScores(up, right)).beast, RARE);
});
test("o contorno responde dedo por dedo", () => {
  const half = readHand(shapeHand({ up: [1, 0.1, 0, 0] }));
  const [index, middle, ring] = fitOf(half, "rabbit");
  assert.ok(index > 0.9 && middle < 0.4 && ring > 0.8);
});

const seconds = (hold: ReturnType<typeof createHold>, pose: Beast | null, long: number, score = 0.9) => {
  const told: string[] = [];
  for (let spent = 0; spent < long; spent += 1 / 60) {
    const { born, freed } = hold.tick(pose, pose ? { [pose]: score } : {}, 1 / 60);
    if (born) told.push(`+${born}`);
    if (freed) told.push(`-${freed}`);
  }
  return told;
};
test("a pose precisa firmar, e um engano curto da câmera não muda nada", () => {
  const hold = createHold();
  assert.deepEqual(seconds(hold, "rabbit", TUNING.pose.hold * 0.6), []);
  assert.deepEqual(seconds(hold, null, 0.08), []);
  assert.ok(hold.part > 0.4);
  assert.deepEqual(seconds(hold, "rabbit", TUNING.pose.hold), ["+rabbit"]);
  assert.deepEqual(seconds(hold, "ox", 0.12), []);
  assert.deepEqual(seconds(hold, "rabbit", 3), []);
  assert.equal(hold.kept, "rabbit");
});
test("quem já é o bicho pode abrir e fechar os dedos sem deixar de ser", () => {
  const hold = createHold();
  seconds(hold, "rabbit", 1);
  for (let spent = 0; spent < 2; spent += 1 / 60) assert.deepEqual(hold.tick(null, { rabbit: 0.4 }, 1 / 60), {});
  const told = [];
  for (let spent = 0; spent < 1; spent += 1 / 60) told.push(hold.tick(null, { rabbit: 0.05 }, 1 / 60).freed);
  assert.deepEqual(told.filter(Boolean), ["rabbit"]);
});

test("mão parada não treme, e mão rápida não fica para trás", () => {
  const random = seeded(11);
  const tracker = createTracker();
  const still = handFor("bird");
  const raw: number[] = [];
  const calm: number[] = [];
  for (let at = 0; at < 90; at++) {
    const points = still.map(({ x, y }) => ({ x: x * 0.2 + 0.5 + (random() - 0.5) * 0.006, y: y * 0.2 + 0.4 + (random() - 0.5) * 0.006 }));
    tracker.see([{ points }], at / 30);
    if (at <= 30) continue;
    raw.push(points[8].x);
    calm.push(tracker.hands[0].heart.x + tracker.hands[0].shape[8].x * tracker.hands[0].palm);
  }
  const swing = (list: number[]) => list.slice(1).reduce((sum, value, at) => sum + Math.abs(value - list[at]), 0) / list.length;
  assert.ok(swing(calm) < swing(raw) * 0.4, `${swing(calm)} de ${swing(raw)}`);
  for (let at = 0; at < 12; at++) tracker.see([{ points: still.map(({ x, y }) => ({ x: x * 0.2 + 0.5 + at * 0.03, y: y * 0.2 + 0.4 })) }], 3 + at / 30);
  assert.ok(Math.abs(tracker.hands[0].heart.x - (0.5 + 11 * 0.03)) < 0.035);
});
test("duas mãos que se cruzam continuam sendo as mesmas, e a que some não leva a outra", () => {
  const tracker = createTracker();
  const at = (x: number, pose: "bird" | "turtle") => ({ points: handFor(pose).map((spot) => ({ x: spot.x * 0.1 + x, y: spot.y * 0.1 + 0.4 })) });
  let now = 0;
  const first = () => tracker.hands.map(({ id }) => id);
  tracker.see([at(0.2, "bird"), at(0.8, "turtle")], now);
  const [bird, turtle] = first();
  for (let step = 1; step <= 20; step++) tracker.see(step % 2 ? [at(0.8 - step * 0.02, "turtle"), at(0.2 + step * 0.02, "bird")] : [at(0.2 + step * 0.02, "bird"), at(0.8 - step * 0.02, "turtle")], (now += 1 / 30));
  assert.ok(tracker.hands.find(({ id }) => id === bird)!.reading.up[1] > 0.8);
  assert.ok(tracker.hands.find(({ id }) => id === turtle)!.reading.up[1] < 0.3);
  for (let step = 0; step < 20; step++) {
    tracker.see([at(0.6, "bird")], (now += 1 / 30));
    tracker.sweep(now);
  }
  assert.deepEqual(first(), [bird]);
});
test("perto da luz a sombra cresce e amacia; longe, encolhe e firma", () => {
  assert.ok(nearOf(0.3) > nearOf(0.15));
  const [close, away] = [0.8, 0.2].map((depth) => throwOf(HOME, depth, { height: 900, strength: 1 }));
  assert.ok(close.blur > away.blur * 3);
});
test("a luz de lado deita a sombra para o outro lado, e os pés ficam no lugar", () => {
  const thrown = throwOf({ x: 0.8, y: 0, near: 0.5 }, 0.4, { height: 900, strength: 1 });
  assert.ok(landed(thrown, 500, 300, 700).x < 440);
  assert.equal(Math.round(landed(thrown, 500, 700, 700).y), 700);
  const back = lifted(thrown, ...(Object.values(landed(thrown, 420, 260, 700)) as [number, number]), 700);
  assert.ok(Math.hypot(back.x - 420, back.y - 260) < 1e-6);
});

const disc = (cx: number, cy: number, r: number) => (x: number, y: number) => (Math.hypot(x - cx, y - cy) < r ? 255 : 0);
test("o contorno dá uma volta só em torno da mancha maior", () => {
  const loop = trace((x, y) => Math.max(disc(40, 40, 20)(x, y), disc(85, 15, 6)(x, y)), 100, 80);
  assert.ok(Math.abs(Math.abs(areaOf(loop)) - Math.PI * 400) < 60);
  for (const { x, y } of loop) assert.ok(Math.abs(Math.hypot(x - 40, y - 40) - 20) < 2);
});
test("a passagem começa exatamente na mão e termina exatamente no bicho", () => {
  const [from, to] = [trace(disc(30, 50, 14), 100, 100), trace(disc(66, 40, 26), 100, 100)];
  const morph = createMorph(from, to, [{ from: { x: 30, y: 64 }, to: { x: 66, y: 66 } }, { from: { x: 30, y: 36 }, to: { x: 66, y: 14 } }]);
  for (const { x, y } of morph.at(0)) assert.ok(Math.abs(Math.hypot(x - 30, y - 50) - 14) < 2);
  for (const { x, y } of morph.at(1)) assert.ok(Math.abs(Math.hypot(x - 66, y - 40) - 26) < 2);
  // No meio do caminho continua sendo uma mancha só, sem dobras pelo avesso.
  assert.ok(Math.abs(areaOf(morph.at(0.5))) > 500);
});
