import assert from "node:assert/strict";
import { test } from "node:test";
import { keyOf } from "../audio/key.ts";
import { chordsOf, DROP, fitOf, houseOf, KEYS, kindNotes, laneOf, plainNotes, sceneAt, turnAt, TURN, type Tap } from "./song.ts";

const play = (notes: number[], gaps: number[], late: number[] = []): Tap[] => {
  let at = 0;
  return notes.map((note, index) => {
    const tap = { note, at: at + (late[index] ?? 0), long: gaps[index % gaps.length] * 0.8, force: 0.6 };
    at += gaps[index % gaps.length];
    return tap;
  });
};
/** Mão humana: cada nota erra um pouco. */
const LATE = [0, 0.018, -0.022, 0.01, 0.025, -0.012, 0.006, -0.02];
const PHRASES = {
  calm: play([69, 72, 76, 74], [0.98], LATE),
  jumpy: play([62, 65, 69, 67, 65, 69, 72, 69], [0.36, 0.13, 0.25], LATE),
  bright: play([60, 64, 67, 72, 71, 67], [0.5, 0.5, 0.25], LATE),
  busy: play([64, 67, 71, 72, 71, 67, 64, 62, 64, 67, 71, 74], [0.125], LATE),
};

test("o tom sai das notas: maior, menor e em qualquer altura", () => {
  const major = play([60, 62, 64, 65, 67, 69, 71, 72], [0.25]);
  const minor = play([69, 71, 72, 74, 76, 72, 69], [0.25]);
  for (let shift = 0; shift < 12; shift++) {
    const move = (taps: Tap[]) => taps.map((tap) => ({ ...tap, note: tap.note + shift }));
    assert.deepEqual(keyOf(move(major)), { tonic: shift, minor: false });
    assert.deepEqual(keyOf(move(minor)), { tonic: (9 + shift) % 12, minor: true });
  }
});
test("a frase cai na régua sem mudar de desenho", () => {
  const steps = houseOf(PHRASES.calm).line.map(({ step }) => step);
  const gaps = steps.slice(1).map((step, at) => step - steps[at]);
  assert.equal(new Set(gaps).size, 1, gaps.join());
  for (const taps of Object.values(PHRASES)) {
    const { bpm, stretch } = fitOf(taps);
    assert.ok(bpm >= 118 && bpm <= 126 && stretch > 0.74 && stretch < 1.36);
    const { line } = houseOf(taps);
    assert.deepEqual(line.slice(0, taps.length).map(({ note }) => note), taps.map(({ note }) => note));
  }
});
test("frases diferentes viram músicas diferentes", () => {
  const songs = Object.values(PHRASES).map((taps) => houseOf(taps));
  const looks = songs.map(({ tonic, minor, chords, bass, comp }) => JSON.stringify([tonic, minor, chords.map(({ name }) => name), bass, comp]));
  assert.equal(new Set(looks).size, looks.length);
  assert.ok(new Set(songs.map(({ bass }) => bass)).size > 1);
});
test("todo acorde concorda com a frase, e o último pede para voltar", () => {
  for (const taps of Object.values(PHRASES)) {
    const { chords, line, bars } = houseOf(taps);
    assert.equal(chords.length, 4);
    assert.notEqual(chords[3].root, chords[0].root);
    chords.forEach(({ notes, root }, bar) => {
      assert.ok(notes.every((note) => note >= 50 && note <= 84), notes.join());
      const sung = line.filter(({ step }) => Math.floor(step / 16) === bar % bars);
      const agree = sung.filter(({ note }) => notes.some((one) => (one - note) % 12 === 0));
      assert.ok(!sung.length || agree.length * 3 >= sung.length, `${bar} ${root}`);
    });
  }
});
test("com ajuda, qualquer sequência de faixas combina com qualquer acorde", () => {
  for (const tonic of KEYS) {
    const lanes = kindNotes(tonic, 15);
    assert.ok(lanes.every((note, at) => !at || note > lanes[at - 1]));
    const line = lanes.slice(0, 8).map((note, at) => ({ note, step: at * 8, long: 4, force: 0.6 }));
    for (const { notes } of chordsOf(line, 4, tonic, true, true)) for (const note of lanes) assert.ok(!notes.some((one) => (((note - one) % 12) + 12) % 12 === 1 && !notes.some((same) => (same - note) % 12 === 0)));
  }
  assert.deepEqual(plainNotes(8), [60, 62, 64, 65, 67, 69, 71, 72]);
  assert.equal(laneOf(84, plainNotes(8)), 7);
  assert.equal(laneOf(36, plainNotes(8)), 0);
});
test("a pista chega aos poucos: cada compasso abre mais, e a volta nunca cala por inteiro", () => {
  let open = -1;
  for (let bar = 0; bar < DROP; bar++) {
    assert.ok(sceneAt(bar).open >= open);
    open = sceneAt(bar).open;
    assert.ok(turnAt(bar + 0.5) >= turnAt(bar));
  }
  assert.ok(!sceneAt(DROP - 1).kick && sceneAt(DROP).kick);
  for (let bar = DROP; bar < DROP + TURN * 2; bar++) {
    const { kick, bass, pad, comp } = sceneAt(bar);
    assert.ok(kick || bass || pad + comp > 0.5);
  }
});
