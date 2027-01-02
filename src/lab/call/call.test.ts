import assert from "node:assert/strict";
import { test } from "node:test";
import { createCalm, createSmile, createTie } from "./calm.ts";
import { CALM, dollOf, DOLLS, faceOf, type Mood } from "./dolls.ts";
import { createAlbum, readMail, type Mail } from "./mail.ts";
import { KEEP, LIDS, packFace, packLine, placeOf, turned, unpackFace } from "./points.ts";
import { createPuppet } from "./puppet.ts";

const far = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.max(...Array.from(a, (value, at) => Math.abs(value - b[at])));
const mood = (more: Partial<Mood>) => faceOf({ ...CALM, ...more });
/** O que chega do outro lado depois de virar texto e voltar. */
const through = (mail: Mail) => readMail(JSON.parse(JSON.stringify(mail)));

test("o rosto vira pouco texto e volta quase igual, e o que não é rosto não entra", () => {
  const face = mood({ smile: 1, yaw: 0.3 });
  const text = packFace(face);
  assert.ok(text.length < 700, `${text.length}`);
  assert.ok(far(unpackFace(text)!, face) < 0.5);
  for (const bad of [null, 3, "", "abc", text.slice(4), `${text}AAAA`]) assert.equal(unpackFace(bad), null);
  assert.equal(through({ t: "face", p: text, smile: 2, loud: 0 }), null);
  assert.equal(readMail({ t: "image", data: "..." }), null);
});

test("o desenho parado chega em pedaços que cabem em um recado, e só vale inteiro", () => {
  for (const doll of DOLLS) {
    const portrait = dollOf(doll);
    const parts = packLine(portrait);
    const mails = parts.map((data, part) => through({ t: "line", id: 7, part, of: parts.length, data, ...(part === parts.length - 1 ? { face: packFace(portrait.face) } : {}) }) as Extract<Mail, { t: "line" }>);
    for (const mail of mails) assert.ok(JSON.stringify(mail).length < 3800);
    const album = createAlbum();
    assert.equal(mails.slice(1).map((mail) => album.add(mail)).at(-1) ?? null, null, "faltando o primeiro");
    const whole = mails.map((mail) => album.add(mail)).at(-1)!;
    assert.equal(whole.line.length, portrait.line.length);
    assert.ok(far(whole.line, portrait.line) < 0.5);
  }
});

test("a linha acompanha o rosto: parada fica igual, a cabeça gira inteira e a piscada fecha o olho", () => {
  const portrait = dollOf("glasses");
  const puppet = createPuppet(portrait);
  const out = new Float32Array(portrait.line.length);
  assert.ok(far(puppet.pose(portrait.face, out), portrait.line) < 1.5);
  // Girar o papel gira o desenho todo, sem amassar: a distância entre dois pontos da linha não muda.
  const [c, s] = [Math.cos(0.3), Math.sin(0.3)];
  const spun = portrait.face.map((_, at) => (at % 2 ? portrait.face[at - 1] * s + portrait.face[at] * c : portrait.face[at] * c - portrait.face[at + 1] * s));
  const still = puppet.pose(portrait.face, out).slice();
  const moved = puppet.pose(spun, out);
  // Só a cabeça: o ombro fica onde estava.
  const neck = portrait.face[placeOf(152) * 2 + 1];
  for (let at = 0; at + 41 < out.length; at += 20) {
    if (portrait.line[at + 1] > neck || portrait.line[at + 41] > neck) continue;
    const gap = (line: ArrayLike<number>) => Math.hypot(line[at] - line[at + 40], line[at + 1] - line[at + 41]);
    assert.ok(Math.abs(gap(still) - gap(moved)) < 3, `${at}`);
  }
  const open = (face: Float32Array) => LIDS.map(({ up, low }) => face[placeOf(low[2]) * 2 + 1] - face[placeOf(up[2]) * 2 + 1]);
  const shut = open(mood({ shut: [1, 1] }));
  open(mood({})).forEach((wide, at) => assert.ok(shut[at] < wide * 0.35, `${shut[at]} de ${wide}`));
});

test("o tremor do sensor some, e a piscada passa", () => {
  const calm = createCalm();
  let seed = 7;
  const noise = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5) * 2.4;
  const base = mood({});
  const [raw, seen]: Float32Array[][] = [[], []];
  for (let at = 0; at < 60; at++) {
    raw.push(base.map((value) => value + noise()));
    seen.push(calm.feed(raw[at], 1 / 30).slice());
  }
  const shake = (list: Float32Array[]) => Array.from({ length: 20 }, (_, at) => far(list[40 + at], list[39 + at])).reduce((sum, one) => sum + one, 0) / 20;
  assert.ok(shake(seen) < shake(raw) / 2, `tremor ${shake(seen)} de ${shake(raw)}`);
  const { up, low } = LIDS[0];
  const wide = (face: Float32Array) => face[placeOf(low[2]) * 2 + 1] - face[placeOf(up[2]) * 2 + 1];
  const before = wide(seen.at(-1)!);
  let least = before;
  for (let at = 0; at < 4; at++) least = Math.min(least, wide(calm.feed(mood({ shut: [1, 1] }), 1 / 30)));
  assert.ok(least < before * 0.5, `${least} de ${before}`);
});

test("o sorriso conta a partir da boca de descanso, e o laço só vem com os dois", () => {
  const smile = createSmile();
  let value = 0;
  for (let at = 0; at < 60; at++) value = smile.feed(mood({}), 1 / 30);
  assert.ok(value < 0.1);
  for (let at = 0; at < 30; at++) value = smile.feed(mood({ smile: 1 }), 1 / 30);
  assert.ok(value > 0.6, `${value}`);

  const tie = createTie();
  const run = (mine: number, theirs: number, seconds: number) => {
    let count = 0;
    for (let now = 0; now < seconds; now += 1 / 60) count += Number(tie.feed(mine, theirs, 1 / 60));
    return count;
  };
  assert.equal(run(1, 0, 3), 0);
  assert.equal(run(1, 1, 0.1), 0, "um instante não basta");
  assert.equal(run(1, 1, 3), 1);
  assert.equal(run(0.1, 1, 0.5), 0);
  assert.equal(run(0.8, 0.8, 1), 1, "depois de soltar, vale de novo");
});

test("virado de volta, o rosto é o mesmo", () => {
  const face = mood({ yaw: 0.3 });
  assert.ok(far(turned(turned(face, 300), 300), face) < 1e-3);
  assert.equal(face.length, KEEP.length * 2);
});
