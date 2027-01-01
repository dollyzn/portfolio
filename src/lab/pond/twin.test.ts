import assert from "node:assert/strict";
import { test } from "node:test";
import { createPost } from "../link/post.ts";
import type { Packet } from "../link/protocol.ts";
import { createLedger } from "./ledger.ts";
import { SHOAL } from "./pond.ts";
import { angleIn, facing, headingOf, mirror, openingOf, pointOf, seamFrom, SIDES, spotOf } from "./seam.ts";
import { createTwin, readMail, type Mail, type Twin } from "./twin.ts";

const PHONE = { width: 390, height: 760 };
const DESK = { width: 1440, height: 860 };
function dice(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

test("todo lado vai e volta entre a tela e a costura", () => {
  for (const side of SIDES) {
    const point = { x: 120, y: 300 };
    const back = pointOf(side, PHONE, spotOf(side, PHONE, point));
    assert.deepEqual([Math.round(back.x), Math.round(back.y)], [120, 300]);
  }
});

test("o peixe que sai pela direita entra pela esquerda no mesmo rumo", () => {
  const seam = facing("right");
  const heading = headingOf("right", 0.3);
  const angle = angleIn(seam.theirs, heading);
  assert.ok(Math.abs(Math.cos(angle) - Math.cos(0.3)) < 1e-9 && Math.abs(Math.sin(angle) - Math.sin(0.3)) < 1e-9);
  // Mais embaixo em uma tela é mais embaixo na outra.
  const { along } = spotOf("right", PHONE, { x: 390, y: 480 });
  assert.equal(pointOf("left", DESK, { along: seam.shift - along, out: 0 }).y, 530);
});

test("com um aparelho de cabeça para baixo, direita com direita, o rumo se inverte", () => {
  const seam = seamFrom("right", 0, "right", 0, PHONE, PHONE);
  const angle = angleIn(seam.theirs, headingOf("right", 0.3));
  assert.ok(Math.cos(angle) < 0 && Math.sin(angle) < 0);
});

test("a abertura é só onde as telas se encostam, e é a mesma vista dos dois", () => {
  const seam = seamFrom("right", -200, "left", -100, PHONE, DESK);
  const [low, high] = openingOf(seam, PHONE, DESK);
  const [far, near] = openingOf(mirror(seam), DESK, PHONE);
  assert.ok(high - low > 0);
  assert.deepEqual([seam.shift - near, seam.shift - far].map(Math.round), [low, high].map(Math.round));
  // Um arrasto torto não fecha a passagem.
  const odd = openingOf(seamFrom("right", 9000, "left", 9000, PHONE, DESK), PHONE, DESK);
  assert.ok(odd[1] - odd[0] >= 300);
});

test("o mesmo peixe não entra duas vezes, nem some sem confirmação", () => {
  const [one, two] = [createLedger([0, 1], true), createLedger([0, 1], false)];
  const hop = one.pass(0)!;
  assert.equal(one.pass(0), null);
  assert.deepEqual([one.held("leaving"), two.held("mine")], [[0], []]);
  assert.equal(two.arrive(0, hop), true);
  assert.equal(two.arrive(0, hop), false);
  // Ele voltou antes de a confirmação da ida chegar: o dono é quem tem a travessia mais nova.
  const back = two.pass(0)!;
  assert.equal(one.arrive(0, back), true);
  assert.equal(one.took(0, hop), false);
  assert.deepEqual(one.held("mine").sort(), [0, 1]);
  assert.equal(two.took(0, back), true);
});

test("recado que não é de lago não entra", () => {
  for (const wrong of [null, 3, {}, { t: "pass", id: 99 }, { t: "took", id: -1, hop: 1 }, { t: "size", width: 1e9, height: 5 }, { t: "seam", mine: "<b>", theirs: "left", shift: 0, turn: 1, placed: true }, { t: "wave", along: NaN, out: 0, force: 1, at: 0 }]) assert.equal(readMail(wrong), null);
});

type Sure = Extract<Packet, { k: "sure" }>;
/** Dois lagos e uma rede que atrasa, perde, repete e troca a ordem. Os certos passam pelo correio de verdade. */
function world(seed: number, { loss = 0, delay = 40 } = {}) {
  const random = dice(seed);
  let now = 0;
  let wired = true;
  const wire: { at: number; go(): void }[] = [];
  const posts = [createPost(), createPost()];
  const twins: Twin[] = [];
  const throws = (go: () => void) => {
    if (!wired) return;
    for (let copy = random() < 0.15 ? 2 : 1; copy > 0; copy--) if (random() >= loss) wire.push({ at: now + delay * (0.5 + random() * 2), go });
  };
  const deliver = (to: number, packet: Sure) =>
    throws(() => {
      // O recado passa por JSON, como na rede.
      for (const body of posts[to].receive(packet)) twins[to].hear(readMail(JSON.parse(JSON.stringify(body)))!);
      const { seen } = posts[to];
      throws(() => posts[1 - to].confirm(seen));
    });
  const make = (me: number) =>
    createTwin({
      first: me === 0,
      size: me ? DESK : PHONE,
      random,
      now: () => now,
      up: () => wired,
      send: (mail: Mail) => deliver(1 - me, posts[me].send(mail, now)),
      cast: (mail: Mail) => throws(() => twins[1 - me].hear(readMail(JSON.parse(JSON.stringify(mail)))!)),
    });
  twins.push(make(0), make(1));
  twins.forEach((twin) => twin.greet());
  const owners = () => {
    const count = new Map<number, number>();
    for (const twin of twins) for (const { id } of twin.own) count.set(id, (count.get(id) ?? 0) + 1);
    return count;
  };
  return {
    twins,
    cut: (cut: boolean) => {
      wired = !cut;
      if (cut) wire.length = 0;
    },
    owners,
    get now() {
      return now;
    },
    run(seconds: number, each?: () => void) {
      for (const until = now + seconds * 1000; now < until; now += 16) {
        for (const { go } of wire.filter(({ at }) => at <= now)) go();
        for (let at = wire.length - 1; at >= 0; at--) if (wire[at].at <= now) wire.splice(at, 1);
        posts.forEach((post, me) => post.due(now).forEach((packet) => deliver(1 - me, packet)));
        twins.forEach((twin) => twin.step(0.016));
        // Nunca dois donos, e quem não está em nenhum lago está a caminho.
        const held = owners();
        assert.ok([...held.values()].every((times) => times === 1));
        for (const twin of twins) {
          const { here, passing, there } = twin.count;
          assert.equal(here + passing + there, SHOAL);
          assert.equal(here, twin.own.length);
        }
        const [a, b] = twins.map((twin) => twin.count);
        assert.ok(held.size + a.passing + b.passing >= SHOAL);
        each?.();
      }
    },
  };
}

test("os peixes atravessam, e a soma nunca muda", () => {
  const { twins, run, owners } = world(11);
  let crossings = 0;
  twins[1].hooks.cross = (into) => void (crossings += into ? 1 : 0);
  run(90);
  assert.ok(crossings > 8, `${crossings} travessias`);
  assert.equal(owners().size + twins[0].count.passing + twins[1].count.passing, SHOAL);
});

test("quem atravessa mantém a velocidade e segue em frente", () => {
  const made = world(5);
  const [one, two] = made.twins;
  let before: { speed: number; angle: number } | undefined;
  made.run(40, () => {
    const gone = one.fish.find((fish) => !one.own.includes(fish));
    if (!before && gone) before = { speed: gone.speed, angle: gone.angle };
    const came = before && two.own[0];
    if (!before || !came || "done" in before) return;
    assert.ok(Math.abs(came.speed - before.speed) < 30);
    assert.ok(Math.cos(came.angle - before.angle) > 0.95);
    assert.ok(came.x < 80, "entra pela borda");
    Object.assign(before, { done: true });
  });
  assert.ok(before && "done" in before);
});

test("com perda, atraso, repetição e queda no meio, nenhum peixe some nem se duplica", () => {
  for (const seed of [3, 17, 101]) {
    const made = world(seed, { loss: 0.35, delay: 180 });
    for (let time = 0; time < 5; time++) {
      made.run(12);
      // Cai justo com algum peixe no meio do caminho, se houver.
      for (let wait = 0; wait < 400 && !made.twins.some((twin) => twin.count.passing); wait++) made.run(0.016);
      made.cut(true);
      made.run(5);
      made.cut(false);
    }
    made.run(1);
    // Com a borda fechada não sai ninguém, e os que estavam a caminho chegam.
    for (let wait = 0; wait < 2000 && made.twins.some((twin) => twin.count.passing); wait++) made.run(0.016);
    assert.equal(made.owners().size, SHOAL);
  }
});

test("se o outro sai de vez, todos voltam para quem ficou", () => {
  const made = world(23);
  made.run(40);
  made.cut(true);
  const [one] = made.twins;
  one.part();
  assert.deepEqual(one.own.map(({ id }) => id).sort((a, b) => a - b), Array.from({ length: SHOAL }, (_, id) => id));
  for (let time = 0; time < 1500; time++) one.step(0.016);
  assert.ok(one.own.every(({ x, y }) => x > -80 && y > -80 && x < PHONE.width + 80 && y < PHONE.height + 80));
});

test("o dedo que passa de uma tela para a outra diz como elas estão", () => {
  const made = world(31);
  const [one, two] = made.twins;
  made.run(1);
  one.swipe("out", "top", { x: 200, y: 4 });
  made.run(0.3);
  two.swipe("in", "bottom", { x: 300, y: 850 });
  made.run(1);
  assert.deepEqual([one.count.seam.mine, one.count.seam.theirs, one.count.placed], ["top", "bottom", true]);
  assert.deepEqual(two.count.seam, mirror(one.count.seam));
  // O ponto de saída e o de entrada são o mesmo lugar.
  const { along } = spotOf("top", PHONE, { x: 200, y: 0 });
  assert.equal(Math.round(pointOf("bottom", DESK, { along: one.count.seam.shift - along, out: 0 }).x), 300);
  // Sem a segunda metade do arrasto, vale o lado por onde o dedo saiu.
  two.swipe("out", "left", { x: 3, y: 400 });
  made.run(3);
  assert.deepEqual([two.count.seam, one.count.seam.mine], [facing("left"), "right"]);
});

test("se os dois escolhem o lado ao mesmo tempo, terminam de acordo", () => {
  const made = world(41);
  made.run(1);
  made.twins[0].place("bottom");
  made.twins[1].place("right");
  made.run(2);
  assert.deepEqual(made.twins[1].count.seam, mirror(made.twins[0].count.seam));
});
