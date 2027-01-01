import assert from "node:assert/strict";
import { test } from "node:test";
import { createFit } from "./fit.ts";
import { readMail } from "./mail.ts";
import { createPartner, SHY } from "./partner.ts";
import { BAR, KEYS, RESTS, STEP } from "./score.ts";

const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("com a rede boa, o ritmo do outro chega inteiro, um passo depois", () => {
  const fit = createFit();
  // Tocado um pouco torto, com 40 ms de viagem.
  const played = [0, 3, 6, 8, 11].map((step, at) => ({ step, at: 10_000 * STEP + step * STEP + [12, -20, 30, -8, 22][at] }));
  const heard = played.map(({ at }, key) => fit.place(key, at, at + 40));
  assert.deepEqual(heard.map((step) => step - heard[0]), played.map(({ step }) => step));
  assert.equal(heard[0], 10_001);
});

test("com a rede ruim, a espera cresce em contas redondas, nunca toca no passado, e volta a encurtar", () => {
  const fit = createFit();
  const random = dice(5);
  let now = 0;
  const waits = new Set<number>();
  for (let note = 0; note < 60; note++) {
    const at = 1_000_000 + note * 2 * STEP;
    now = Math.max(now, at + 120 + random() * 260);
    const step = fit.place(note % 10, at, now);
    assert.ok(step * STEP >= now, "a nota chegou depois da hora");
    waits.add(fit.wait);
  }
  for (const wait of waits) assert.ok([1, 2, 4, 8, 16].includes(wait));
  assert.equal(fit.wait, 4);
  for (let note = 0; note < 60; note++) {
    const at = now + 1000 + note * 2 * STEP;
    fit.place(note % 10, at, at + 20);
  }
  assert.equal(fit.wait, 1);
});

test("duas batidas rápidas na mesma tecla continuam sendo duas", () => {
  const fit = createFit();
  const [one, two] = [fit.place(4, 50_000, 50_020), fit.place(4, 50_030, 50_050)];
  assert.ok(two > one);
});

test("o parceiro só toca o que existe no piano, e na melodia deixa um compasso livre", () => {
  for (const half of ["low", "high"] as const)
    for (let seed = 1; seed < 20; seed++) {
      const partner = createPartner(half, dice(seed));
      let count = 0;
      for (let step = 0; step < BAR * 16; step++) {
        if (step % 8 === 0) partner.hear(step);
        const cues = partner.play(step, 2);
        count += cues.length;
        for (const { key, long, force } of cues) {
          assert.ok(KEYS[half][key]);
          assert.ok(long > 0 && force > 0 && force < 0.8);
          // No tempo forte, a melodia descansa no acorde.
          if (half === "high" && step % 4 === 0) assert.ok(RESTS[2].includes(KEYS.high[key][0] % 12));
        }
        if (half === "high" && Math.floor(step / BAR) % 4 === 2) assert.equal(cues.length, 0);
      }
      assert.ok(count > 15);
    }
});

test("o parceiro abre espaço para quem toca muito, e para quando fica só", () => {
  const notes = (every: number) => {
    const partner = createPartner("low", dice(3));
    let count = 0;
    for (let step = 0; step < BAR * 8; step++) {
      if (step % every === 0) partner.hear(step);
      count += partner.play(step).length;
    }
    return count;
  };
  assert.ok(notes(1) < notes(8) / 2);
  const alone = createPartner("low", dice(3));
  assert.equal(alone.play(0).length, 0);
  alone.hear(0);
  assert.equal(Array.from({ length: BAR * 4 }, (_, at) => alone.play(SHY + 1 + at).length).reduce((a, b) => a + b), 0);
});

test("recado torto do outro aparelho não passa", () => {
  assert.deepEqual(readMail({ t: "on", half: "low", key: 5, at: 1, force: 0.5, extra: "x" }), { t: "on", half: "low", key: 5, at: 1, force: 0.5 });
  for (const bad of [null, 3, {}, { t: "on", half: "low", key: 6, at: 1, force: 0.5 }, { t: "on", half: "high", key: 1, at: Infinity, force: 1 }, { t: "on", half: "high", key: 1, at: 1, force: 9 }, { t: "off", half: "mid", key: 1, at: 1 }, { t: "base" }]) assert.equal(readMail(bad), null);
});
