import assert from "node:assert/strict";
import { test } from "node:test";
import { facingOf, spinOf } from "../senses/facing.ts";
import { createHints } from "./hints.ts";
import { createLock, distance, forceAt, NOTCHES, PINS } from "./lock.ts";
import { createMood, IDLE_HAND, OPENINGS, openingAfter, type Mood } from "./mood.ts";
import { createPicker, DOOR, VOICES } from "./voices.ts";

/** Uma marca de cada vez, com um respiro entre elas, como em uma tecla. */
const go = (lock: ReturnType<typeof createLock>, by: number, pause = 1 / 20) =>
  Array.from({ length: Math.abs(by) }, () => {
    const clicks = lock.turn(Math.sign(by));
    lock.tick(pause);
    return clicks;
  }).flat();

test("cada marca dá um clique, e o mais fundo é o do número certo", () => {
  const lock = createLock(() => 0.5);
  const clicks = go(lock, NOTCHES);
  assert.equal(clicks.length, NOTCHES);
  const deepest = clicks.reduce((best, one) => (one.force > best.force ? one : best));
  assert.equal(deepest.notch, lock.code[0]);
  assert.ok(forceAt(lock.code[0] + 1, lock.code[0]) > forceAt(lock.code[0] + 6, lock.code[0]));
});
test("girando para trás, os cliques vêm na ordem inversa", () => {
  const lock = createLock(() => 0.5);
  go(lock, 5);
  assert.deepEqual(go(lock, -3).map(({ notch }) => notch), [4, 3, 2]);
});
test("passar pelo número não basta: é preciso parar nele", () => {
  const lock = createLock(() => 0.31);
  go(lock, lock.code[0]);
  assert.equal(lock.tick(0.2), false);
  go(lock, 1);
  assert.equal(lock.tick(2), false);
  go(lock, -1);
  assert.equal(lock.tick(0.5), true);
  // Ficar parado não derruba o próximo, mesmo que o número fosse vizinho.
  assert.equal(lock.tick(5), false);
});
test("a mão que treme em cima do número também abre", () => {
  const lock = createLock(() => 0.31);
  go(lock, lock.code[0]);
  let fell = false;
  for (let at = 0; at < 60; at++) {
    lock.turn(at % 2 ? 0.2 : -0.2);
    fell ||= lock.tick(1 / 60);
  }
  assert.ok(fell);
});
test("depressa demais, os cliques não contam nada", () => {
  const lock = createLock(() => 0.31);
  assert.ok(go(lock, lock.code[0], 1 / 120).slice(-3).every(({ force }) => force < 0.2));
});
test("todo segredo se abre, com os números longe uns dos outros", () => {
  let seed = 3;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let round = 0; round < 200; round++) {
    const lock = createLock(random);
    for (let pin = 0; pin < PINS; pin++) {
      for (let other = 0; other < pin; other++) assert.ok(distance(lock.code[pin], lock.code[other]) >= 11);
      const way = lock.code[pin] - (((Math.round(lock.position) % NOTCHES) + NOTCHES) % NOTCHES);
      go(lock, way);
      assert.ok(lock.tick(1));
    }
    assert.ok(lock.open);
    assert.deepEqual(lock.turn(4), []);
  }
});
test("girar o aparelho mede igual deitado na mesa e em pé na mão", () => {
  assert.ok(Math.abs(spinOf(facingOf(80, 0, 0), facingOf(60, 0, 0)) - 20) < 1e-6);
  // Em pé, girar no plano da tela mexe em beta e gamma juntos.
  const standing = facingOf(0, 90, 0);
  assert.ok(Math.abs(standing.up[2] - 1) < 1e-9);
  const leaned = { right: [Math.cos(0.3), 0, -Math.sin(0.3)], up: [Math.sin(0.3), 0, Math.cos(0.3)], out: standing.out } as const;
  assert.ok(Math.abs(spinOf(standing, leaned) - (0.3 * 180) / Math.PI) < 1e-6);
});

/** Sorteio com semente, para o gato ser sempre o mesmo no teste. */
const dice = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const live = (mood: Mood, seconds: number, hand = IDLE_HAND) => {
  const words: string[] = [];
  const tales = new Set<string>();
  for (let at = 0; at < seconds; at += 1 / 60) {
    mood.tick(1 / 60, hand);
    words.push(...mood.words());
    if (mood.tale) tales.add(mood.tale);
  }
  return { words, tales };
};
const STROKE = { stroking: true, tease: 0 };

test("a reação ao abrir muda sempre, e as quatro aparecem", () => {
  const random = dice(7);
  let last: string | null = null;
  const seen = new Set<string>();
  for (let round = 0; round < 60; round++) {
    const next: string = openingAfter(last, random);
    assert.notEqual(next, last);
    seen.add((last = next));
  }
  assert.equal(seen.size, OPENINGS.length);
});
test("quem sai se espreguiçando ou espiando acaba sentado à vista", () => {
  for (const opening of ["stretch", "peek"] as const) {
    const mood = createMood(opening, dice(3));
    live(mood, 5.5);
    assert.equal(mood.act, "sit", opening);
  }
});
test("carinho faz ronronar; demais, ele avisa, dá uma patada e vira de costas", () => {
  for (let seed = 1; seed < 12; seed++) {
    const mood = createMood("stretch", dice(seed));
    live(mood, 3);
    live(mood, 1.6, STROKE);
    assert.ok(mood.purring, `gato ${seed}`);
    const { words, tales } = live(mood, 12, STROKE);
    const order = [...tales];
    assert.ok(order.indexOf("warns") >= 0 && order.indexOf("warns") < order.indexOf("swats"), order.join());
    assert.ok(words.includes("hiss"));
  }
});
test("emburrado, insistir demora mais do que deixar em paz", () => {
  const back = (pats: boolean) => {
    const mood = createMood("refuse", dice(5));
    let time = 0;
    while (mood.act === "back" && time < 40) {
      mood.tick(1 / 60);
      time += 1 / 60;
      if (pats && time < 12 && Math.round(time * 60) % 60 === 0) mood.pat();
    }
    return time;
  };
  assert.ok(back(false) < 7);
  assert.ok(back(true) > 14);
});
test("sem ninguém por perto, a preguiça ganha e ele dorme", () => {
  const mood = createMood("stretch", dice(9));
  live(mood, 60);
  assert.equal(mood.act, "asleep");
  for (let pat = 0; pat < 4; pat++) mood.pat();
  assert.notEqual(mood.act, "asleep");
});
test("cursor agitado vira caça", () => {
  const mood = createMood("stretch", dice(4));
  live(mood, 3);
  assert.ok(live(mood, 4, { stroking: false, tease: 1 }).tales.has("hunts"));
});
test("nenhum miado repete os três anteriores", () => {
  const pick = createPicker(dice(11));
  const takes = Array.from({ length: 200 }, () => pick(VOICES.ask.takes));
  takes.forEach((take, at) => assert.ok(!takes.slice(Math.max(0, at - 3), at).includes(take)));
});
test("lá dentro só se ouve algo na pausa entre os cliques, e cada pino traz um som novo", () => {
  const hints = createHints(dice(2));
  for (let at = 0; at < 8; at += 0.1) {
    hints.clicked();
    assert.equal(hints.tick(0.1, 0), null);
  }
  const heard = (pins: number) => {
    const all = new Set<string>();
    for (let at = 0; at < 120; at += 0.1) all.add(hints.tick(0.1, pins) ?? "");
    return all;
  };
  assert.deepEqual([heard(0).has("rumble"), heard(1).has("rumble"), heard(1).has("call"), heard(2).has("call")], [false, true, false, true]);
  assert.ok(DOOR[0].cut < DOOR[1].cut && DOOR[1].cut < DOOR[2].cut);
});
