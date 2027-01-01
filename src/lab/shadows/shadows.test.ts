import assert from "node:assert/strict";
import { test } from "node:test";
import { BEASTS, createHold, handFor, HOLD, poseOf } from "./hands.ts";

const shaken = (pose: (typeof BEASTS)[number], turn: number, scale: number, noise: number) => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise;
  return handFor(pose).map(({ x, y }) => ({
    x: (x * Math.cos(turn) - y * Math.sin(turn)) * scale + 40 + random() * scale,
    y: (x * Math.sin(turn) + y * Math.cos(turn)) * scale - 12 + random() * scale,
  }));
};

test("cada pose vira o seu bicho, mesmo torta, longe e tremendo", () => {
  for (const pose of BEASTS) for (const turn of [-0.25, 0, 0.2]) for (const scale of [0.1, 90]) assert.equal(poseOf(shaken(pose, turn, scale, 0.02)), pose, `${pose} ${turn} ${scale}`);
});
test("a mão espelhada faz o mesmo bicho", () => {
  for (const pose of BEASTS) assert.equal(poseOf(handFor(pose).map(({ x, y }) => ({ x: -x, y }))), pose);
});
test("a pose precisa firmar, vale uma vez e ignora um engano curto da câmera", () => {
  const hold = createHold();
  const born: string[] = [];
  const run = (pose: Parameters<typeof hold.tick>[0], seconds: number) => {
    for (let spent = 0; spent < seconds; spent += 1 / 60) {
      const beast = hold.tick(pose, 1 / 60);
      if (beast) born.push(beast);
    }
  };
  run("rabbit", HOLD / 2);
  run(null, 0.05);
  assert.ok(hold.part > 0.2);
  run("rabbit", HOLD);
  run("rabbit", 3);
  assert.deepEqual(born, ["rabbit"]);
  run(null, 0.3);
  run("rabbit", HOLD * 1.5);
  assert.deepEqual(born, ["rabbit", "rabbit"]);
});
