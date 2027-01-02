import assert from "node:assert/strict";
import { test } from "node:test";
import { createWalk, ENDS, paceOf, SCARES, type End, type Pace } from "./path.ts";

const rolls = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Joga uma história inteira com um jeito de piscar. */
function play(version: "fright" | "calm", how: (at: number, tell: string) => Pace, roll = rolls(7), known: readonly string[] = []) {
  const walk = createWalk(version, roll, known);
  const beats = [walk.beat];
  const tells: string[] = [walk.beat.tell];
  for (let at = 0; at < 40; at++) {
    const { end } = walk.blink(how(at, walk.beat.tell));
    if (end && SCARES.includes(end)) return { end, beats, tells, steps: walk.steps };
    beats.push(walk.beat);
    tells.push(walk.beat.tell);
    if (end) return { end, beats, tells, steps: walk.steps };
  }
  throw new Error("A história não acabou.");
}

test("o ritmo de piscar vira um de quatro jeitos", () => {
  assert.equal(paceOf(1.5, 1.5), "quick");
  assert.equal(paceOf(3.5, 2), "even");
  assert.equal(paceOf(7, 2), "held");
  assert.equal(paceOf(0.7, 4), "twice");
  // Piscar sem parar é pressa, e não uma fila de cumprimentos.
  assert.equal(paceOf(0.7, 0.7), "quick");
});
test("cada jeito leva a um fim diferente", () => {
  const ends = new Set<End>();
  for (let seed = 1; seed < 400; seed++) {
    const roll = rolls(seed * 7919);
    assert.equal(play("fright", () => "quick", roll).end, "open");
    ends.add(play("fright", () => "even", roll).end);
    // Encarar de longe e com calma traz o dia, ou mostra que ele nunca foi embora.
    ends.add(play("fright", (at) => (at > 2 ? "held" : "even"), roll).end);
    assert.equal(play("fright", (_, tell) => (["closer", "beside", "window", "corner", "behind", "wave", "knock"].includes(tell) ? "twice" : "even"), roll).end === "return", false);
    ends.add(play("fright", (_, tell) => (["closer", "beside", "window", "corner", "behind", "wave", "knock"].includes(tell) ? "twice" : "even"), roll).end);
  }
  assert.deepEqual([...ends].toSorted(), ["open", "return", "straw", "tea"]);
  assert.equal(play("calm", () => "even").end, "guest");
  assert.equal(play("calm", () => "quick").end, "year");
  assert.equal(play("calm", () => "held").end, "dawn");
  assert.equal(play("calm", (at) => (at === 3 ? "twice" : "even")).end, "visit");
});
test("toda piscada muda a cena, ele aparece antes do susto e a história nem é curta nem se arrasta", () => {
  const all: Pace[] = ["quick", "even", "held", "twice"];
  for (let seed = 1; seed < 1500; seed++) {
    const roll = rolls(seed * 104729);
    for (const version of ["fright", "calm"] as const) {
      const { end, beats, steps } = play(version, () => all[Math.floor(roll() * 4)], roll);
      assert.ok((ENDS[version] as readonly End[]).includes(end));
      for (let at = 1; at < beats.length; at++) assert.notDeepEqual(beats[at], beats[at - 1], JSON.stringify(beats[at]));
      assert.ok(steps <= 15, String(steps));
      if (!SCARES.includes(end)) continue;
      assert.ok(steps >= 3, String(steps));
      assert.ok(beats.some((beat) => "other" in beat && beat.other !== undefined) || end === "return", String(end));
    }
  }
});
test("quem joga igual duas vezes não vê a mesma história", () => {
  let same = 0;
  for (let seed = 1; seed < 300; seed++) {
    const roll = rolls(seed * 31337);
    const first = play("fright", () => "even", roll);
    if (play("fright", () => "even", roll, first.tells).tells.join() === first.tells.join()) same++;
  }
  assert.ok(same < 15, String(same));
});
