import assert from "node:assert/strict";
import { test } from "node:test";
import { fromGame, readNumber, toGame } from "./sens.ts";

const near = (value: number | null, goal: number) => assert.ok(value !== null && Math.abs(value - goal) < 0.0005, `${value} em vez de ${goal}`);

test("0,4 no Valorant é 1,273 no CS2, e a volta dá o mesmo número", () => {
  const ours = fromGame("valorant", 0.4)!;
  near(toGame("cs2", ours), 1.273);
  near(toGame("valorant", ours), 0.4);
});

test("uma volta inteira pede as mesmas contagens do mouse que no jogo", () => {
  // No CS2 com sens 1, são 360 / 0,022 contagens.
  near(((360 / 0.022) * fromGame("cs2", 1)! * 0.0011 * 180) / Math.PI, 360);
});

test("o que não faz sentido é recusado", () => {
  for (const value of [0, 1000]) assert.equal(fromGame("cs2", value), null);
  for (const text of ["", ",", "abc", "1,2,3", "-1", "1e3"]) assert.equal(readNumber(text), null);
  for (const [text, value] of [["0,4", 0.4], [" 1.27 ", 1.27], [".5", 0.5], ["2.", 2]] as const) assert.equal(readNumber(text), value);
});
