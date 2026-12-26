import assert from "node:assert/strict";
import { test } from "node:test";
import { createCheat, fingerprint } from "./cheat.ts";

const code = { print: fingerprint("pastel"), size: 6 };
const type = (text: string, gap: number) => {
  const cheat = createCheat(code);
  return [...text].map((letter, index) => cheat(letter, index * gap));
};

test("o código vale na última letra, em maiúscula ou minúscula, mesmo depois de outras teclas", () => {
  assert.deepEqual(type("pastel", 100), [false, false, false, false, false, true]);
  assert.equal(type("xxPASTEL", 100).at(-1), true);
});

test("errar uma letra, ou demorar, não vale", () => {
  assert.ok(!type("pasxtel", 100).includes(true));
  assert.ok(!type("pastel", 1001).includes(true));
});
