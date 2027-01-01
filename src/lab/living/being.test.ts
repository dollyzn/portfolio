import assert from "node:assert/strict";
import { test } from "node:test";
import { RATE } from "../cans/voice.ts";
import { createBeing, type Around } from "./being.ts";
import { babble, borrow, lipsOf, pitchOf, stretch } from "./voice.ts";

const calm: Around = { finger: null, speaker: null, mates: [], hearing: null, speed: [0, 0], still: false };
const live = (being: ReturnType<typeof createBeing>, seconds: number, around: Partial<Around> = {}, each?: () => void) => {
  for (let at = 0; at < seconds * 60; at++) {
    being.step(1 / 60, { ...calm, ...around });
    each?.();
  }
};
const hum = (hz: number, seconds: number, loud = 0.3) => Float32Array.from({ length: RATE * seconds }, (_, at) => Math.sin((at / RATE) * 2 * Math.PI * hz) * loud);
/** A nota mais forte, pelo tempo entre as subidas da onda. */
const noteOf = (data: Float32Array) => {
  const part = data.subarray(data.length * 0.3, data.length * 0.7);
  let turns = 0;
  for (let at = 1; at < part.length; at++) if (part[at - 1] <= 0 && part[at] > 0) turns++;
  return (turns * RATE) / part.length;
};

test("esticar muda o tempo e não muda a nota", () => {
  for (const by of [0.6, 1, 1.7]) {
    const out = stretch(hum(220, 1), by);
    assert.ok(Math.abs(out.length / RATE - by) < 0.01);
    assert.ok(Math.abs(noteOf(out) - 220) < 8, `${by}: ${noteOf(out)}`);
  }
});

test("coisa pequena fala fino, coisa grande fala grosso, e a fala dura quase o mesmo", () => {
  const voice = hum(200, 1.2);
  const [small, big] = [borrow(voice, 0)!, borrow(voice, 1)!];
  assert.ok(Math.abs(noteOf(small) - 200 * pitchOf(0)) < 14, `${noteOf(small)}`);
  assert.ok(Math.abs(noteOf(big) - 200 * pitchOf(1)) < 14, `${noteOf(big)}`);
  for (const one of [small, big]) assert.ok(one.length / RATE > 0.95 && one.length / RATE < 1.6, `${one.length / RATE}`);
  assert.equal(borrow(new Float32Array(RATE), 0.5), null);
});

test("a boca abre na fala e fecha na pausa", () => {
  const data = new Float32Array(RATE * 1.5);
  data.set(hum(200, 0.5), 0);
  data.set(hum(200, 0.5), RATE);
  const { open } = lipsOf(data);
  assert.ok(open[12] > 0.8 && open[40] < 0.05 && open[62] > 0.8);
});

test("toda voz própria sai limpa, curta e sem estourar", () => {
  for (const mood of ["hello", "laugh", "chat", "ouch", "dizzy", "yawn", "bye"] as const)
    for (const size of [0, 0.5, 1]) {
      const data = babble(mood, 31 + size * 7, size);
      const peak = data.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
      assert.ok(data.every(Number.isFinite) && peak > 0.3 && peak <= 0.86, `${mood} ${peak}`);
      assert.ok(data.length / RATE < 2.2 && data.length / RATE > 0.2, `${mood} ${data.length / RATE}`);
    }
});

test("ele olha em volta, pisca, e olha para o dedo", () => {
  const being = createBeing(5, 0);
  const seen = new Set<string>();
  let blinks = 0;
  let open = false;
  live(being, 20, {}, () => {
    seen.add(being.face.gaze.map((value) => value.toFixed(0)).join());
    if (being.face.lid > 0.7) open = true;
    else if (open && being.face.lid < 0.2) [blinks, open] = [blinks + 1, false];
  });
  assert.ok(seen.size >= 3, `${[...seen]}`);
  assert.ok(blinks >= 4 && blinks < 20, `${blinks}`);
  live(being, 0.6, { finger: [6, 0] });
  assert.ok(being.face.gaze[0] > 0.7 && Math.abs(being.face.gaze[1]) < 0.1);
});

test("sacudir deixa tonto, e andar devagar com a câmera não", () => {
  const being = createBeing(9, 0);
  live(being, 6, { speed: [2.5, 0] });
  assert.equal(being.dizzy, false);
  live(being, 2, { speed: [22, 0] });
  assert.equal(being.dizzy, true);
  live(being, 4);
  assert.equal(being.dizzy, false);
});

test("a boca segue a fala e fica quieta depois", () => {
  const being = createBeing(3, 0);
  live(being, 1);
  being.say(lipsOf(hum(200, 0.6)));
  let most = 0;
  live(being, 0.5, {}, () => (most = Math.max(most, being.face.open)));
  assert.ok(most > 0.7 && being.talking);
  live(being, 0.6);
  assert.ok(!being.talking && being.face.open < 0.05);
});

test("com menos movimento, o objeto não balança nem estica", () => {
  const being = createBeing(4, 0);
  live(being, 3, { still: true, speed: [8, 0] }, () => assert.ok(being.face.lean === 0 && Math.abs(being.face.squash) < 0.03 && being.face.grow === 1));
});
