import assert from "node:assert/strict";
import { test } from "node:test";
import { CHORDS, LOOP, notesAt, snapTo, VOICINGS } from "./groove.ts";
import { createReading, NOTES, noteOf, vowelOf, type Raw } from "./read.ts";

const calm: Raw = { jaw: 0.03, smile: 0.05, pucker: 0.1, up: 0.1, down: 0.05, left: 0.1, right: 0.1, roll: 0 };
const learned = (rest: Partial<Raw> = {}) => {
  const reading = createReading();
  let at = 0;
  const see = (raw: Partial<Raw>) => reading.see({ ...calm, ...rest, ...raw }, (at += 40));
  for (let turn = 0; turn < 12; turn++) see({});
  return see;
};

test("o normal de cada um é silêncio: sobrancelha alta ou cabeça torta não tocam sozinhas", () => {
  for (const rest of [{}, { up: 0.5 }, { down: 0.5 }, { roll: 0.2 }, { jaw: 0.1 }, { smile: 0.3 }]) {
    const pose = learned(rest)({})!;
    for (const value of [pose.mouth, pose.brow, pose.tilt, pose.wide]) assert.ok(Math.abs(value) < 0.05, JSON.stringify({ rest, pose }));
  }
});
test("cada careta mexe no que é dela", () => {
  const see = learned();
  assert.ok(see({ jaw: 0.55 })!.mouth > 0.95);
  assert.ok(see({ up: 0.6 })!.brow > 0.9);
  assert.ok(see({ down: 0.5 })!.brow < -0.9);
  assert.ok(see({ roll: 0.4 })!.tilt > 0.9 && see({ roll: -0.4 })!.tilt < -0.9);
  assert.ok(see({ smile: 0.7 })!.wide > 0.8 && see({ pucker: 0.95 })!.wide < -0.8);
});
test("na divisa entre duas notas, a voz não treme", () => {
  let note = 3;
  const heard = new Set<number>();
  for (let turn = 0; turn < 40; turn++) heard.add((note = noteOf(1 / 6 + (turn % 2 ? 0.03 : -0.03), note)));
  assert.ok(heard.size <= 2);
  assert.equal(noteOf(1, 3), NOTES.length - 1);
  assert.equal(noteOf(-1, 3), 0);
  assert.equal(noteOf(0, 6), 3);
});
test("a boca abre o filtro, e o sorriso e o bico trocam a vogal", () => {
  assert.ok(vowelOf({ mouth: 1, wide: 0 }).cut > vowelOf({ mouth: 0, wide: 0 }).cut * 10);
  assert.ok(vowelOf({ mouth: 0.3, wide: 1 }).second > vowelOf({ mouth: 0.3, wide: -1 }).second + 900);
});
test("a nota entra na próxima semicolcheia, ou já, se passou por um triz", () => {
  const at = (step: number) => step * 0.125;
  assert.equal(snapTo(1.05, at, 8.4), 1.125);
  assert.equal(snapTo(1.02, at, 8.16), 1.02);
  assert.equal(snapTo(1.125, at, 9), 1.125);
});
test("as partes entram uma a uma, e toda nota da voz cabe nos acordes ou na escala", () => {
  assert.ok(Array.from({ length: LOOP }, (_, step) => notesAt(step, 0)).flat().every(({ sound }) => sound === "kick"));
  const all = Array.from({ length: LOOP }, (_, step) => notesAt(step, 9)).flat();
  for (const { name } of CHORDS) assert.ok(all.some(({ sound }) => sound === name) && VOICINGS[name].length === 4);
  assert.ok(NOTES.every((note) => [4, 7, 9, 11, 2].includes(note % 12)));
});
