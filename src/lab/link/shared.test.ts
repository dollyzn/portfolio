import assert from "node:assert/strict";
import { test } from "node:test";
import { createShared } from "./shared.ts";

/** Uma roda de mentira: cada aparelho com a sua hora, que adianta ou atrasa, e uma rede torta entre eles. */
function circle(seed: number, { jitter = 60, loss = 0.1, lean = 0 } = {}) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  type One = { id: string; local(real: number): number; real(local: number): number; shared: ReturnType<typeof createShared> };
  const here: One[] = [];
  const wire: { at: number; do(): void }[] = [];
  let real = 0;
  let born = 0;
  /** A ida sempre mais lenta do que a volta é o que a rede de celular faz. `lean` é o quanto, em ms. */
  const post = (go: () => void, more = 0) => random() > loss && wire.push({ at: real + 8 + more + random() ** 3 * jitter, do: go });
  const ring = {
    here,
    come() {
      const [start, drift] = [random() * 1e7, 1 + (random() - 0.5) * 1e-4];
      const one: One = { id: `v${born++}`, local: (now) => start + now * drift, real: (local) => (local - start) / drift, shared: createShared() };
      here.push(one);
      return one;
    },
    go: (id: string) => here.splice(here.findIndex((one) => one.id === id), 1)[0],
    run(seconds: number, each?: () => void) {
      for (const end = real + seconds * 1000; real < end; real += 10) {
        for (const sent of wire.filter(({ at }) => at <= real)) {
          wire.splice(wire.indexOf(sent), 1);
          sent.do();
        }
        here.forEach((one, at) => {
          if (Math.round(real) % 250 === 0) one.shared.steer(here.slice(0, at).map(({ id }) => id), one.local(real));
          if (Math.round(real) % (one.shared.settled ? 500 : 250) !== 0) return;
          for (const other of here)
            if (other !== one) {
              const sent = one.local(real);
              post(() => {
                if (!here.includes(other) || !other.shared.settled) return;
                const [theirs, offset] = [other.local(real), other.shared.offset];
                post(() => one.shared.hear(other.id, sent, theirs, offset, one.local(real)));
              }, lean);
            }
        });
        each?.();
      }
    },
    /** A maior distância entre dois que já se acertaram, em ms de verdade. */
    spread() {
      const times = here.filter(({ shared }) => shared.settled).map((one) => one.shared.at(one.local(real)));
      return Math.max(...times) - Math.min(...times);
    },
  };
  return ring;
}

test("seis aparelhos com horas diferentes viram um relógio só", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const ring = circle(seed * 971);
    for (let one = 0; one < 6; one++) ring.come();
    ring.run(4);
    assert.ok(ring.here.every(({ shared }) => shared.settled), "alguém ficou sem hora");
    ring.run(8);
    let worst = 0;
    ring.run(60, () => (worst = Math.max(worst, ring.spread())));
    assert.ok(worst < 12, `${worst.toFixed(1)} ms de diferença`);
  }
});

test("quem dá a hora sai, e a música dos outros não pula", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const ring = circle(seed * 577);
    for (let one = 0; one < 5; one++) ring.come();
    ring.run(20);
    for (let time = 0; time < 3; time++) {
      ring.go(ring.here[0].id);
      let before = ring.here.map((one) => one.shared.at(one.local(0)));
      let leap = 0;
      ring.run(15, () => {
        const now = ring.here.map((one) => one.shared.at(one.local(0)));
        leap = Math.max(leap, ...now.map((value, at) => Math.abs(value - before[at])));
        before = now;
      });
      assert.ok(leap <= 1.01, `pulo de ${leap.toFixed(1)} ms`);
      assert.ok(ring.spread() < 12);
    }
  }
});

test("quem chega no meio pega a hora da roda, e não muda a de ninguém", () => {
  const ring = circle(4242);
  ring.come();
  ring.run(30);
  const [old] = ring.here;
  const before = old.shared.at(0);
  const late = ring.come();
  ring.run(3);
  assert.ok(late.shared.settled);
  assert.ok(ring.spread() < 25);
  ring.run(12);
  assert.ok(ring.spread() < 8, `${ring.spread()}`);
  assert.equal(old.shared.at(0), before);
});

test("rede de celular ruim: atraso alto, torto e com um terço de perda", () => {
  const ring = circle(31, { jitter: 420, loss: 0.33, lean: 30 });
  for (let one = 0; one < 4; one++) ring.come();
  ring.run(25);
  let worst = 0;
  ring.run(60, () => (worst = Math.max(worst, ring.spread())));
  // A ida 30 ms mais lenta do que a volta engana a conta em metade disso por degrau: é o limite de qualquer relógio assim.
  assert.ok(worst < 45, `${worst.toFixed(1)} ms`);
});

test("sem quem dê a hora por perto, segue a do próximo mais antigo", () => {
  const [a, b] = [createShared(), createShared()];
  a.steer([], 0);
  // `mudo` nunca respondeu.
  b.hear("a", 1000, 510, a.offset, 1020);
  b.steer(["mudo", "a"], 1020);
  assert.ok(b.settled);
  assert.equal(b.at(1010), a.at(510));
  // Calado há muito tempo, ninguém serve de guia: a hora continua andando sozinha.
  b.steer(["a"], 60_000);
  assert.equal(b.at(1010), a.at(510));
});
