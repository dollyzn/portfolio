import assert from "node:assert/strict";
import { test } from "node:test";
import { answer, createMemory, degreeOf, MOODS, moodOf, noteAt, opener, waitOf, type Said } from "./mind.ts";

const dice = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const play = (notes: number[], gap: number, force = 0.6): Said[] => notes.map((note, at) => ({ note, at: at * gap, long: gap * 0.8, force }));
const WORDS = { up: play([62, 64, 65, 69], 0.4), down: play([74, 72, 69, 67, 65], 0.4), quick: play([60, 64, 67, 64, 60, 67], 0.15), slow: play([57, 64, 72], 0.9, 0.3), loud: play([62, 62, 65, 62], 0.35, 0.9) };

test("degrau e nota vão e voltam, em qualquer tom", () => {
  for (let tonic = 0; tonic < 12; tonic++) for (const minor of [true, false]) for (let degree = 20; degree < 60; degree++) assert.equal(degreeOf(noteAt(degree, { tonic, minor }), { tonic, minor }), degree);
});
test("o humor nasce do jeito de tocar", () => {
  assert.deepEqual([WORDS.up, WORDS.down, WORDS.quick, WORDS.slow, WORDS.loud].map(moodOf), ["curious", "tender", "playful", "dreamy", "stubborn"]);
});
test("cada humor responde diferente, sem repetir você e dentro do tom da conversa", () => {
  for (const said of Object.values(WORDS)) {
    const seen = new Set<string>();
    for (const mood of MOODS) {
      const memory = createMemory();
      memory.learn(said);
      const reply = answer(said, mood, memory, dice(9));
      const melody = reply.map(({ note }) => note).join();
      assert.ok(!seen.has(melody), mood);
      seen.add(melody);
      assert.notEqual(melody, said.map(({ note }) => note).join());
      for (const { note, at, long, force } of reply) {
        assert.equal(noteAt(degreeOf(note, memory.key), memory.key), note);
        assert.ok(note >= 36 && note <= 91 && at >= 0 && long > 0 && force > 0.05 && force <= 1);
      }
      assert.ok(reply.length >= 4 && reply.length <= 22);
      assert.ok(reply[reply.length - 1].at < 14);
    }
  }
});
test("ele usa o seu ritmo: curto e longo voltam na mesma ordem", () => {
  const swing = [0, 0.5, 0.7, 1.2, 1.4].map((at, index): Said => ({ note: 60 + index * 2, at, long: 0.15, force: 0.5 }));
  const memory = createMemory();
  memory.learn(swing);
  const reply = answer(swing, "curious", memory, dice(3));
  const gaps = reply.slice(1, 5).map(({ at }, index) => at - reply[index].at);
  assert.ok(gaps[0] > gaps[1] * 2 && gaps[2] > gaps[3] * 2, gaps.join());
});
test("ele aprende: quem só anda de passo em passo ouve passos, quem salta ouve saltos", () => {
  const far = (notes: number[]) => {
    const memory = createMemory();
    for (let turn = 0; turn < 3; turn++) memory.learn(play(notes, 0.3));
    const reply = answer(play(notes, 0.3), "curious", memory, dice(5)).slice(4, -2);
    return reply.slice(1).reduce((sum, { note }, at) => sum + Math.abs(note - reply[at].note), 0) / (reply.length - 1);
  };
  assert.ok(far([60, 62, 64, 65, 67, 69, 71, 72]) < far([60, 67, 62, 69, 64, 71, 65, 72]));
});
test("quem toca devagar tem mais tempo para respirar, e o silêncio vira assunto", () => {
  assert.ok(waitOf(WORDS.quick) < waitOf(WORDS.up) && waitOf(WORDS.up) < waitOf(WORDS.slow));
  assert.equal(opener(createMemory(), dice(4)).length, 3);
});
