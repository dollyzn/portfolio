import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { WebSocket as Dial } from "ws";
import { startMeeting } from "../../../servico/encontro.ts";
import { createCrowd, type Crowd } from "./crowd.ts";
import { createLink } from "./link.ts";
import { readAsk, readTell, seatsOf } from "./protocol.ts";

type One = { crowd: Crowd<number>; got: [string, number][]; came: string[]; went: string[]; sockets: Dial[]; until(ready: () => unknown, seconds?: number): Promise<void> };

/** Uma roda de verdade, com o serviço de verdade. Sem WebRTC no Node, tudo vai pelo serviço. */
async function circle(t: TestContext, count: number) {
  let meeting = await startMeeting({ port: 0, origins: ["x"] });
  const { port } = meeting;
  const all: One[] = [];
  const make = () => {
    const one: One = {
      got: [],
      came: [],
      went: [],
      sockets: [],
      crowd: createCrowd<number>({
        toy: "vagalumes",
        url: `ws://127.0.0.1:${port}/encontro`,
        read: (value) => (typeof value === "number" ? value : null),
        socket: (url) => {
          const made = new Dial(url, { origin: "x" });
          made.on("error", () => {});
          one.sockets.push(made);
          return made as unknown as WebSocket;
        },
        onCome: (life) => void one.came.push(life),
        onGo: (life) => void one.went.push(life),
        onHear: (from, message) => void one.got.push([from, message]),
      }),
      async until(ready, seconds = 8) {
        for (const end = performance.now() + seconds * 1000; performance.now() < end; ) {
          if (ready()) return;
          await new Promise((done) => setTimeout(done, 10));
        }
        assert.fail(`não chegou lá: ${JSON.stringify(one.crowd.view)}`);
      },
    };
    all.push(one);
    return one;
  };
  t.after(async () => {
    all.forEach(({ crowd }) => crowd.stop());
    await meeting.stop();
  });
  const first = make();
  first.crowd.open();
  await first.until(() => first.crowd.view.code);
  const ring = [first];
  for (let more = 1; more < count; more++) {
    const one = make();
    one.crowd.join({ code: first.crowd.view.code! });
    await one.until(() => one.crowd.view.mates.length === more);
    ring.push(one);
  }
  const whole = (who = ring) => Promise.all(who.map((one) => one.until(() => one.crowd.settled && one.crowd.view.mates.length === who.length - 1 && one.crowd.view.mates.every(({ path }) => path))));
  await whole();
  return {
    ring,
    make,
    whole,
    port,
    restart: async () => {
      await meeting.stop();
      meeting = await startMeeting({ port, origins: ["x"] });
    },
  };
}

test("seis entram com o mesmo código, e cada um sabe quem chegou antes", async (t) => {
  const { ring, make } = await circle(t, 6);
  assert.deepEqual(ring.map(({ crowd }) => crowd.view.seat), [0, 1, 2, 3, 4, 5]);
  const order = [ring[0].crowd.view.me!, ...ring[0].crowd.view.mates.map(({ life }) => life)];
  ring.forEach(({ crowd }, at) => assert.deepEqual(crowd.view.mates.map(({ life }) => life), order.filter((_, seat) => seat !== at)));
  // Cheia, o código sai da tela, e o convite já não abre.
  await ring[0].until(() => !ring[0].crowd.view.code);
  const late = make();
  late.crowd.join({ room: ring[0].crowd.view.room! });
  await late.until(() => late.crowd.view.state === "over");
  assert.equal(late.crowd.view.why, "full");
});

test("um recado chega a todos, uma vez só, e dizendo de quem é", async (t) => {
  const { ring } = await circle(t, 4);
  const names = ring.map(({ crowd }) => crowd.view.me!);
  ring.forEach(({ crowd }, at) => crowd.send(at));
  await Promise.all(ring.map((one) => one.until(() => one.got.length === 3)));
  ring.forEach(({ got }, at) => assert.deepEqual(got.toSorted((a, b) => a[1] - b[1]), names.map((name, from) => [name, from] as [string, number]).filter(([, from]) => from !== at)));
  ring[0].crowd.send(99, names[2]);
  await ring[2].until(() => ring[2].got.length === 4);
  await new Promise((done) => setTimeout(done, 80));
  assert.equal(ring[1].got.length + ring[3].got.length, 6);
});

test("o mais antigo sai, a hora continua, e a vaga dele serve para outro", async (t) => {
  const { ring, make, whole } = await circle(t, 3);
  const [old, one, two] = ring;
  const gone = old.crowd.view.me!;
  const gap = one.crowd.now() - performance.now();
  old.crowd.leave();
  await whole([one, two]);
  assert.deepEqual([one.went, two.went], [[gone], [gone]]);
  assert.deepEqual([one.crowd.view.seat, two.crowd.view.seat], [0, 1]);
  assert.ok(Math.abs(one.crowd.now() - performance.now() - gap) < 2, "a hora pulou");
  const late = make();
  await two.until(() => two.crowd.view.code);
  late.crowd.join({ code: two.crowd.view.code! });
  await whole([one, two, late]);
  assert.equal(late.crowd.view.seat, 2);
});

test("quem cai volta como a mesma pessoa, e o que foi dito na queda chega", async (t) => {
  const { ring, whole } = await circle(t, 3);
  const [one, two, three] = ring;
  two.sockets.at(-1)!.terminate();
  one.crowd.send(7);
  await whole();
  await two.until(() => two.got.length === 1);
  assert.deepEqual([one.went, three.went, two.went], [[], [], []]);
  assert.deepEqual(two.got, [[one.crowd.view.me, 7]]);
});

test("o serviço reinicia, e a roda inteira se refaz sem convite novo", async (t) => {
  const { ring, whole, restart } = await circle(t, 4);
  const names = ring.map(({ crowd }) => crowd.view.me);
  const room = ring[0].crowd.view.room;
  await restart();
  await Promise.all(ring.map((one) => one.until(() => one.crowd.view.room !== room)));
  await whole();
  assert.deepEqual(ring.map(({ crowd }) => crowd.view.me), names);
  assert.deepEqual(ring.map(({ went }) => went.length), [0, 0, 0, 0]);
  ring[3].crowd.send(5);
  await Promise.all(ring.slice(0, 3).map((one) => one.until(() => one.got.length === 1)));
});

test("com atraso e perda de mentira, os recados certos chegam a todos", async (t) => {
  const { ring } = await circle(t, 3);
  ring.forEach(({ crowd }) => crowd.rough({ delay: 60, jitter: 120, loss: 0.25 }));
  for (let at = 0; at < 20; at++) ring[0].crowd.send(at);
  await Promise.all(ring.slice(1).map((one) => one.until(() => one.got.length === 20, 20)));
  for (const { got } of ring.slice(1)) assert.deepEqual(got.map(([, message]) => message), Array.from({ length: 20 }, (_, at) => at));
});

test("só os vaga-lumes aceitam mais de dois: as outras salas continuam iguais", async (t) => {
  assert.deepEqual(["lago", "piano", "lata", "vela", "constructor", "vagalumes"].map(seatsOf), [2, 2, 2, 2, 2, 6]);
  const { port } = await circle(t, 1);
  const make = () => createLink<number>({ toy: "lago", url: `ws://127.0.0.1:${port}/encontro`, read: () => null, socket: (url) => new Dial(url, { origin: "x" }) as unknown as WebSocket, onHear() {} });
  const links = [make(), make(), make()];
  t.after(() => links.forEach((link) => link.stop()));
  const until = async (ready: () => unknown) => {
    for (let turn = 0; turn < 500 && !ready(); turn++) await new Promise((done) => setTimeout(done, 10));
    assert.ok(ready());
  };
  links[0].open();
  await until(() => links[0].view.code);
  const room = links[0].view.room!;
  links[1].join({ room });
  await until(() => links[1].view.state === "on");
  links[2].join({ room });
  await until(() => links[2].view.state === "over");
  assert.equal(links[2].view.why, "full");
});

test("nada torto passa pelos leitores da roda", () => {
  assert.deepEqual(readAsk(JSON.stringify({ do: "pass", data: "a", to: "x" })), { do: "pass", data: "a", to: "x" });
  assert.equal(readAsk(JSON.stringify({ do: "pass", data: "a", to: 3 })), null);
  assert.equal(readAsk(JSON.stringify({ do: "sign", data: "a", to: "x".repeat(41) })), null);
  const crowd = (more: object) => readTell(JSON.stringify({ is: "crowd", me: "a", mates: [{ life: "a", here: true }], ...more }));
  assert.ok(crowd({}));
  for (const bad of [{ me: "b" }, { mates: [] }, { mates: "a" }, { mates: [{ life: "a" }] }, { mates: Array(13).fill({ life: "a", here: true }) }, { mates: [null] }]) assert.equal(crowd(bad), null);
});
