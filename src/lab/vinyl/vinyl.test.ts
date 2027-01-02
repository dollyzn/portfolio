import assert from "node:assert/strict";
import { test } from "node:test";
import { cellsOf, CHORDS, DRUMS, gridOf, INKS, notesOf, RINGS, SLEEVES, STEPS, TUNES, type Dot, type Stroke } from "./press.ts";

const at = (step: number, far: number): Dot => ({ turn: step / STEPS, far });
const loop = (far: number): Dot[] => Array.from({ length: 65 }, (_, one) => ({ turn: one / 64, far }));
const A_MINOR = new Set([9, 11, 0, 2, 4, 5, 7]);

test("um ponto é uma nota, na hora e na altura dele", () => {
  for (const step of [0, 5, 31]) {
    const [only, ...more] = notesOf([{ ink: "piano", dots: [at(step, 0.5)] }]);
    assert.equal(more.length, 0);
    assert.deepEqual([only.step, only.note, only.loud, only.late], [step, TUNES.piano[6], 1, 0]);
  }
});

test("mais longe do centro, mais aguda", () => {
  for (const ink of ["piano", "bass"] as const) {
    const heights = Array.from({ length: RINGS }, (_, ring) => notesOf([{ ink, dots: [at(0, (ring + 0.5) / RINGS)] }])[0].note);
    heights.forEach((note, ring) => assert.ok(!ring || note > heights[ring - 1], `${ink}: ${heights}`));
  }
});

test("um anel inteiro vira balanço, e não metralhadora", () => {
  const steps = (ink: Stroke["ink"], far: number) => notesOf([{ ink, dots: loop(far) }]).map(({ step }) => step);
  assert.deepEqual(steps("drums", 0.05), [0, 4, 8, 12, 16, 20, 24, 28]);
  assert.deepEqual(steps("drums", 0.4), [4, 12, 20, 28]);
  for (const ink of ["piano", "bass", "chords"] as const) {
    const count = steps(ink, 0.5).length;
    assert.ok(count >= 4 && count <= 12, `${ink}: ${count}`);
  }
});

test("um traço que sobe toca cada anel novo, e um atravessado vira arpejo", () => {
  const rise = notesOf([{ ink: "piano", dots: [at(0, 0.02), at(11, 0.98)] }]);
  assert.ok(rise.length >= 10);
  rise.forEach((one, index) => assert.ok(!index || one.note >= rise[index - 1].note));
  const across = notesOf([{ ink: "piano", dots: [at(4, 0.02), at(4, 0.98)] }]);
  assert.equal(across.length, 5);
  assert.ok(across.every(({ step }) => step === 4) && across[4].late > across[0].late);
  assert.equal(notesOf([{ ink: "bass", dots: [at(4, 0.02), at(4, 0.98)] }]).length, 1, "o baixo fala uma nota por vez");
});

test("cruzar o começo do giro não desenha o disco inteiro para trás", () => {
  const cells = cellsOf([at(30, 0.5), { turn: 1.06, far: 0.5 }]);
  assert.deepEqual(cells.map(([step]) => step).sort((a, b) => a - b), [0, 1, 2, 30, 31]);
});

test("a borracha cala o que apaga, e só isso", () => {
  const strokes: Stroke[] = [{ ink: "piano", dots: [at(2, 0.5)] }, { ink: "drums", dots: [at(2, 0.52)] }, { ink: "piano", dots: [at(20, 0.5)] }, { ink: "wipe", dots: [at(2, 0.5)] }];
  assert.deepEqual(notesOf(strokes).map(({ step }) => step), [20]);
  // O que se desenha depois da borracha vale.
  assert.equal(notesOf([...strokes, { ink: "bass", dots: [at(2, 0.5)] }]).length, 2);
  assert.ok(INKS.every((ink) => gridOf([])[ink].every((cell) => !cell)));
});

test("qualquer rabisco soa no tom, e nunca alto demais", () => {
  let seed = 99;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let time = 0; time < 200; time++) {
    const strokes = Array.from({ length: 12 }, (): Stroke => ({ ink: INKS[Math.floor(random() * 4)], dots: Array.from({ length: 20 }, () => ({ turn: random() * 4 - 2, far: random() * 1.4 - 0.2 })) }));
    const perStep = new Map<number, number>();
    for (const { step, ink, note, loud, long } of notesOf(strokes)) {
      assert.ok(step >= 0 && step < STEPS && loud > 0 && loud <= 1 && long <= 8);
      const heard = ink === "chords" ? CHORDS[note] : ink === "drums" ? [] : [note];
      for (const one of heard) assert.ok(A_MINOR.has(one % 12), `${ink} ${one}`);
      if (ink === "drums") assert.ok(DRUMS[note]);
      perStep.set(step, (perStep.get(step) ?? 0) + 1);
    }
    for (const count of perStep.values()) assert.ok(count <= 10);
  }
});

test("os discos prontos têm as quatro tintas e um bumbo na pista", () => {
  for (const sleeve of SLEEVES) {
    const notes = notesOf(sleeve);
    assert.deepEqual(new Set(notes.map(({ ink }) => ink)).size, 4);
    assert.ok(notes.filter(({ ink, note }) => ink === "drums" && DRUMS[note] === "kick").length >= 8);
    assert.ok(notes.length > 30 && notes.length < 150, `${notes.length}`);
  }
});
