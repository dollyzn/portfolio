import assert from "node:assert/strict";
import { test } from "node:test";
import { createGuest } from "./guest.ts";
import { createPencil, createReader, createWarmth, paneOf, readMail, seenFrom, type Finger, type Mail, type Spot } from "./share.ts";

const draws = (mail: Mail | null) => readMail(JSON.parse(JSON.stringify(mail))) as Extract<Mail, { t: "draw" }>;

test("o vidro serve às duas telas", () => {
  assert.equal(paneOf(0.5, 1.8), paneOf(1.8, 0.5));
  assert.ok(paneOf(0.5, 1.8) > 0.6 && paneOf(0.5, 1.8) < 1.5);
  assert.equal(paneOf(9, null), 1.9);
});

test("no espelho, o que um toca à direita aparece à esquerda do outro, e duas voltas dão no mesmo lugar", () => {
  assert.deepEqual(seenFrom({ x: 0.2, y: 0.4 }, true), { x: 0.8, y: 0.4 });
  assert.deepEqual(seenFrom({ x: 0.2, y: 0.4 }, false), { x: 0.2, y: 0.4 });
});

test("o traço chega inteiro com recados perdidos, repetidos e fora de ordem", () => {
  const pencil = createPencil();
  const lines: [Spot, Spot][] = [];
  const reader = createReader((from, to) => lines.push([from, to]));
  pencil.down({ x: 0.1, y: 0.5 });
  const told = [draws(pencil.told())];
  for (let at = 1; at <= 40; at++) {
    pencil.move({ x: 0.1 + at * 0.02, y: 0.5 }, 1);
    if (at % 2 === 0) told.push(draws(pencil.told()));
  }
  // Um a cada três se perde, um repete e dois trocam de lugar.
  const got = told.filter((_, at) => at % 3 !== 1).flatMap((one, at) => (at === 4 ? [one, one] : [one]));
  [got[6], got[7]] = [got[7], got[6]];
  got.forEach((one) => reader.hear(one));
  for (let at = 1; at < lines.length; at++) assert.deepEqual(lines[at][0], lines[at - 1][1], "a linha não tem falha");
  assert.ok(Math.abs(lines.at(-1)![1].x - 0.9) < 0.001);
  assert.equal(new Set(lines.map(([, to]) => to.x.toFixed(4))).size, lines.length, "nenhum ponto riscou duas vezes");
  // Depois de levantar o dedo, um recado atrasado não risca mais nada.
  const late = draws(pencil.told());
  reader.up(pencil.up()!);
  const before = lines.length;
  reader.hear(late);
  assert.equal(lines.length, before);
});

test("recado torto não entra", () => {
  for (const bad of [null, 3, { t: "draw" }, { t: "draw", id: 1, n: 0, p: [1] }, { t: "draw", id: 1, n: 0, p: [NaN, 2] }, { t: "draw", id: 1, n: 0, p: Array(40).fill(0) }, { t: "hover", x: "a" }, { t: "shape", aspect: 90 }, { t: "mode" }, { t: "x" }]) assert.equal(readMail(bad), null);
});

test("o vidro esquenta só com os dois dedos no mesmo lugar, e não pisca na beirada", () => {
  const warmth = createWarmth();
  const mine: Finger = { x: 0.5, y: 0.5, down: true, near: true };
  assert.equal(warmth.step(mine, { ...mine, x: 0.6 }, 1, 0.1).together, false);
  assert.equal(warmth.step(mine, { ...mine, down: false }, 1, 0.1).together, false);
  assert.equal(warmth.step(mine, { ...mine, x: 0.53 }, 1, 0.1).began, true);
  // Um pouco mais longe do que o encontro, eles continuam juntos.
  let now = warmth.step(mine, { ...mine, x: 0.57 }, 1, 0.1);
  assert.equal(now.together && !now.began, true);
  for (let at = 0; at < 30; at++) now = warmth.step(mine, mine, 1, 0.1);
  assert.ok(now.heat > 0.95);
  assert.equal(warmth.step(mine, { ...mine, x: 0.7 }, 1, 0.1).together, false);
});

test("a visita desenha, oferece o dedo, encontra a pessoa e segue o traço dela", () => {
  const guest = createGuest(() => 0.8, () => 0.5);
  const away: Finger = { x: 0.5, y: 0.9, down: false, near: false };
  let drawn = 0;
  for (let at = 0; at < 60 * 20 && guest.act !== "offer"; at++) drawn += guest.step(away, false, 1 / 60).down ? 1 : 0;
  assert.equal(guest.act, "offer");
  assert.ok(drawn > 120, "desenhou por uns segundos");
  let finger = away;
  for (let at = 0; at < 120; at++) finger = guest.step(away, false, 1 / 60);
  assert.ok(finger.down, "o dedo espera encostado");
  // A pessoa desenha em outro canto: a mão vai atrás.
  const mine: Finger = { x: 0.2, y: 0.3, down: true, near: true };
  for (let at = 0; at < 240; at++) finger = guest.step({ ...mine, x: 0.2 + Math.min(1, at / 120) * 0.3 }, false, 1 / 60);
  assert.ok(Math.hypot(finger.x - 0.5, finger.y - 0.3) < 0.06, `a mão chegou: ${finger.x} ${finger.y}`);
});
test("um dedo parado no vidro é encontrado em poucos segundos, onde quer que ele esteja", () => {
  for (const spot of [{ x: 0.15, y: 0.2 }, { x: 0.8, y: 0.75 }, { x: 0.5, y: 0.4 }]) {
    const [guest, warmth] = [createGuest(() => 1.4), createWarmth()];
    let together = false;
    let met = Infinity;
    for (let now = 0; now < 12 && met === Infinity; now += 1 / 60) {
      const mine = { ...spot, down: now > 4, near: true };
      together = warmth.step(mine, guest.step(mine, together, 1 / 60), 1.4, 1 / 60).together;
      if (together) met = now;
    }
    assert.ok(met > 4 && met < 7.5, `${met}`);
  }
});
