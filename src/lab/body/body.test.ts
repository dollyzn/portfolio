import assert from "node:assert/strict";
import { test } from "node:test";
import { CHORDS, dropAfter, LOOP, notesAt, rollAt, SCALE, strikeNote } from "./groove.ts";
import { createMoves, createPeak } from "./moves.ts";
import { dance, dress, FLOOR, JOINTS, reach, readBody, type Body } from "./pose.ts";

const FRAME = 1000 / 30;
/** Uma pessoa de 33 pontos, de frente, com as mãos onde se pedir. */
function person({ hands = 0.6, sway = 0, legs = true }: { hands?: number; sway?: number; legs?: boolean }) {
  const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.2, seen: 1 }));
  const put = (index: number, x: number, y: number, seen = 1) => void (points[index] = { x, y, seen });
  put(11, 0.58 + sway, 0.35);
  put(12, 0.42 + sway, 0.35);
  put(13, 0.62 + sway, (0.35 + hands) / 2);
  put(14, 0.38 + sway, (0.35 + hands) / 2);
  put(15, 0.63 + sway, hands);
  put(16, 0.37 + sway, hands);
  for (const [at, y] of [[23, 0.65], [25, 0.85], [27, 1.02]] as const) {
    put(at, 0.54 + sway, y, legs ? 1 : 0.1);
    put(at + 1, 0.46 + sway, y, legs ? 1 : 0.1);
  }
  return points;
}

test("a leitura espelha, mede em troncos e larga o que a câmera não viu", () => {
  const whole = readBody(person({}), 4 / 3)!;
  assert.ok(whole.body.shoulderL!.x < whole.body.shoulderR!.x, "a esquerda da pessoa fica na esquerda da tela");
  assert.ok(Math.abs(whole.body.shoulderL!.y + 1) < 0.02);
  const cut = readBody(person({ legs: false }), 4 / 3)!;
  assert.equal(cut.body.kneeL, undefined);
  assert.ok(Math.abs(cut.body.shoulderL!.y + 1) < 0.02);
  assert.equal(readBody([], 1), null);
  const full = dress(cut.body, dance({ beat: 0.3, energy: 0.5, up: 0 }));
  for (const joint of JOINTS) assert.ok(Number.isFinite(full[joint].x) && Number.isFinite(full[joint].y));
});

test("parado fica só o clima; dançando entram as camadas; parar as tira aos poucos", () => {
  const moves = createMoves();
  let at = 1000;
  const run = (seconds: number, pose: (time: number) => ReturnType<typeof person>) => {
    let strikes = 0;
    for (const end = at + seconds * 1000; at < end; at += FRAME) strikes += moves.see(readBody(pose(at / 1000), 4 / 3)!.body, at).length;
    return strikes;
  };
  // Tremor de câmera: um terço de ponto de imagem para cada lado.
  let seed = 7;
  const jitter = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.004;
  run(3, () => person({}).map((point) => ({ ...point, x: point.x + jitter(), y: point.y + jitter() })));
  assert.equal(moves.level, 0);
  const strikes = run(4, (time) => person({ hands: 0.5 + 0.16 * Math.sin(time * 9), sway: 0.05 * Math.sin(time * 6) }));
  assert.ok(moves.level >= 3, `dançando: ${moves.level} ${moves.energy}`);
  assert.ok(strikes >= 4, `golpes: ${strikes}`);
  run(1, () => person({}));
  assert.ok(moves.level >= 1, "uma pausa curta não derruba tudo");
  run(6, () => person({}));
  assert.equal(moves.level, 0);
});

test("braços no alto só valem quando ficam, e baixam com folga", () => {
  const moves = createMoves();
  let at = 0;
  const hold = (hands: number, seconds: number) => {
    for (const end = at + seconds * 1000; at < end; at += FRAME) moves.see(readBody(person({ hands }), 4 / 3)!.body, at);
  };
  hold(0.6, 0.5);
  hold(0.02, 0.1);
  assert.equal(moves.raised, false);
  hold(0.02, 0.5);
  assert.equal(moves.raised, true);
  hold(0.25, 0.5);
  assert.equal(moves.raised, true, "na altura do rosto ainda está no alto");
  hold(0.6, 0.5);
  assert.equal(moves.raised, false);
  moves.hold(true);
  assert.equal(moves.raised, true);
});

test("um golpe soa uma vez, na freada", () => {
  const peak = createPeak(3);
  const heard = [0.5, 2, 5, 7, 6, 2, 0.4, 0.2, 0.2].map((speed) => peak(speed, 1 / 30));
  assert.equal(heard.filter(Boolean).length, 1);
  assert.ok(heard[5] > 0);
});

test("a dançarina não sai do chão nem estica os membros", () => {
  const far = (body: Body, a: keyof Body, b: keyof Body) => Math.hypot(body[a].x - body[b].x, body[a].y - body[b].y);
  for (let beat = 0; beat < 4; beat += 0.13)
    for (const energy of [0, 0.5, 1])
      for (const hand of [null, { x: 3, y: -3 }, { x: -0.2, y: 0.3 }]) {
        const body = dance({ beat, energy, up: beat % 1, hand });
        assert.ok(Math.abs(far(body, "shoulderL", "elbowL") - 0.6) < 0.01);
        assert.ok(Math.abs(far(body, "kneeR", "ankleR") - 0.97) < 0.01);
        assert.ok(body.ankleL.y < FLOOR + 0.03);
        assert.ok(body.kneeL.y > body.hipL.y);
      }
  const { joint, end } = reach({ x: 0, y: 0 }, { x: 9, y: 0 }, [1, 1], 1);
  assert.ok(end.x < 2 && Math.abs(joint.y) < 0.1);
});

test("cada nível soma sons, e tudo fica no tom", () => {
  const sounds = [0, 1, 2, 3, 4].map((level) => new Set(Array.from({ length: LOOP }, (_, step) => notesAt(step, level)).flat().map(({ sound }) => sound)));
  assert.deepEqual([...sounds[0]], ["drop"]);
  assert.ok(!sounds[1].has("kick") && sounds[2].has("kick") && !sounds[2].has("log") && sounds[3].has("log") && sounds[4].has("call"));
  const key = [2, 4, 5, 7, 9, 10, 0];
  for (const { note } of Array.from({ length: LOOP }, (_, step) => notesAt(step, 4)).flat()) if (note !== undefined) assert.ok(key.includes(note % 12), String(note));
  for (const { notes } of CHORDS) for (const note of notes) assert.ok(key.includes(note % 12));
  assert.ok(strikeNote({ height: 1, side: 1, loud: 1 }) > strikeNote({ height: 0, side: 1, loud: 1 }));
  assert.ok(SCALE.includes(strikeNote({ height: 0, side: -1, loud: 1 })));
});

test("o repique aperta, e a virada cai no tempo seguinte com um respiro", () => {
  assert.deepEqual([0, 10, 24].map((held) => rollAt(held).every), [4, 2, 1]);
  for (let step = 0; step < 40; step++) {
    const drop = dropAfter(step);
    assert.ok(drop % 4 === 0 && drop - step >= 2 && drop - step <= 5);
  }
});
