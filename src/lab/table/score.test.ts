import assert from "node:assert/strict";
import { test } from "node:test";
import { CHORDS, chordAt, cutOf, pairs, PARTS, play, styleOf, talk } from "./score.ts";

const SCALE = new Set([0, 2, 3, 5, 7, 8, 10]);
const steps = Array.from({ length: 64 }, (_, step) => step);

test("tudo o que se toca está no tom e toda parte toca em qualquer lugar da mesa", () => {
  for (const part of PARTS)
    for (let style = 0; style < 4; style++) {
      const hits = steps.flatMap((step) => play(part, style, step));
      assert.ok(hits.length > 1, `${part} ${style}`);
      for (const { sound, note, loud } of hits) {
        assert.ok(loud > 0 && loud <= 1);
        if (note !== undefined && sound !== "stab" && sound !== "pad") assert.ok(SCALE.has(note % 12), `${part} ${style} ${note}`);
      }
    }
  for (const { root, notes } of CHORDS) for (const note of [root, ...notes]) assert.ok(SCALE.has(note % 12));
});

test("mover da esquerda para a direita enche a frase", () => {
  const busy = (part: (typeof PARTS)[number], x: number) => steps.flatMap((step) => play(part, styleOf(x), step)).length;
  for (const part of ["bass", "piano", "hat", "organ"] as const) assert.ok(busy(part, 0.9) > busy(part, -0.9), part);
  assert.deepEqual([-1, -0.1, 0.1, 1].map(styleOf), [0, 1, 2, 3]);
});

test("dois juntos conversam: um fala, o outro responde, e os dois continuam no tom", () => {
  for (const one of PARTS)
    for (const two of PARTS) {
      if (one === two) continue;
      const said = steps.map((step) => talk({ part: one, x: 0, far: 0 }, { part: two, x: 0, far: 0 }, step));
      assert.ok(said.some((now) => now.one.length) && said.some((now) => now.two.length), `${one} ${two}`);
      if (one !== "kick" && two !== "kick") assert.ok(said.every((now) => !now.one.length || !now.two.length), `${one} ${two} ao mesmo tempo`);
      for (const now of said) for (const { note, sound } of [...now.one, ...now.two]) if (note !== undefined && sound !== "stab" && sound !== "pad") assert.ok(SCALE.has(note % 12));
    }
  // O bumbo não para para ninguém.
  const beat = steps.filter((step) => talk({ part: "piano", x: 0, far: 0 }, { part: "kick", x: -1, far: 0 }, step).two.length);
  assert.deepEqual(beat.slice(0, 4), [0, 4, 8, 12]);
});

test("cada um conversa só com o mais próximo", () => {
  const places = [0, 10, 24, 200];
  assert.deepEqual(pairs(4, (a, b) => Math.abs(places[a] - places[b]), () => 30), [[0, 1]]);
  assert.deepEqual(pairs(4, () => 100, () => 30), []);
});

test("girar abre e fecha o filtro sem pulo no meio", () => {
  assert.ok(cutOf(-2) < 400 && cutOf(0) > 4000 && cutOf(2) > 10_000);
  assert.ok(Math.abs(cutOf(0.01) - cutOf(-0.01)) < 120);
  assert.equal(chordAt(64), 0);
});
