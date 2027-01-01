import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { WebSocket as Dial } from "ws";
import { startMeeting } from "../../../servico/encontro.ts";
import { createLink, type Link } from "./link.ts";
import { createClock, createPost, createTally } from "./post.ts";
import { readAsk, readPacket, readTell, type Packet } from "./protocol.ts";

type Sure = Extract<Packet, { k: "sure" }>;
const bodies = (packets: Sure[], post = createPost()) => packets.flatMap((packet) => post.receive(packet));

test("recado repetido chega uma vez só", () => {
  const [one, two] = [createPost(), createPost()];
  const packet = one.send("a", 0);
  assert.deepEqual(two.receive(packet), ["a"]);
  assert.deepEqual(two.receive(packet), []);
  assert.equal(two.seen, 1);
});

test("fora de ordem, o recado espera o que falta", () => {
  const one = createPost();
  const [a, b, c] = ["a", "b", "c"].map((body) => one.send(body, 0));
  const two = createPost();
  assert.deepEqual(two.receive(c), []);
  assert.deepEqual(two.receive(b), []);
  assert.deepEqual(two.receive(a), ["a", "b", "c"]);
});

test("perdido, o recado vai de novo até ser confirmado", () => {
  const one = createPost();
  one.send("a", 0);
  assert.deepEqual(one.due(100), []);
  assert.deepEqual(bodies(one.due(600)), ["a"]);
  // Cada espera é o dobro da anterior.
  assert.deepEqual(one.due(1200), []);
  assert.equal(one.due(1700).length, 1);
  one.confirm(1);
  assert.deepEqual(one.due(90_000), []);
});

test("a confirmação perdida não duplica nada", () => {
  const [one, two] = [createPost(), createPost()];
  two.receive(one.send("a", 0));
  const [again] = one.due(0, true);
  assert.deepEqual(two.receive(again), []);
  one.confirm(two.seen);
  assert.equal(one.pending, 0);
});

test("em uma rede péssima, tudo chega na ordem e uma vez só", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [one, two] = [createPost(), createPost()];
  const wire: { at: number; packet: Sure }[] = [];
  const back: { at: number; seen: number }[] = [];
  const got: unknown[] = [];
  const put = (packet: Sure, now: number) => {
    for (let copy = 0; copy < 2; copy++) if (random() > 0.45) wire.push({ at: now + random() * 900, packet });
  };
  for (let now = 0; now < 120_000; now += 50) {
    if (now < 30_000 && now % 100 === 0) put(one.send(now / 100, now), now);
    one.due(now).forEach((packet) => put(packet, now));
    for (const sent of wire.filter(({ at }) => at <= now)) {
      wire.splice(wire.indexOf(sent), 1);
      got.push(...two.receive(sent.packet));
      if (random() > 0.45) back.push({ at: now + random() * 900, seen: two.seen });
    }
    for (const sent of back.filter(({ at }) => at <= now)) {
      back.splice(back.indexOf(sent), 1);
      one.confirm(sent.seen);
    }
  }
  assert.deepEqual(got, Array.from({ length: 300 }, (_, at) => at));
  assert.equal(one.pending, 0);
});

test("os ligeiros perdidos são contados, e os repetidos, descartados", () => {
  const tally = createTally();
  for (const n of [1, 2, 4, 5, 7, 8, 9]) assert.ok(tally.feed(n));
  assert.equal(tally.feed(4), false);
  assert.deepEqual(tally.lost, { missing: 2, of: 9 });
});

test("o relógio comum sai da ida e volta mais rápida", () => {
  const clock = createClock();
  // O outro está 5000 ms à frente. A segunda medida pegou fila na volta.
  clock.feed(1000, 6010, 1020);
  clock.feed(2000, 7010, 2400);
  assert.equal(clock.gap, 5000);
});

test("nada torto passa pelos leitores", () => {
  for (const raw of ["", "null", "[]", "{", '{"do":"open"}', '{"do":"open","toy":"<b>"}', '{"do":"join","toy":"lago","room":"curta"}', '{"do":"pass","data":5}', `{"do":"pass","data":"${"x".repeat(13_000)}"}`, 7, null]) assert.equal(readAsk(raw), null);
  for (const raw of ['{"is":"room","room":"x"}', '{"is":"no","why":"<b>"}', '{"is":"peer","here":1}']) assert.equal(readTell(raw), null);
  for (const raw of ['{"k":"sure","n":-1,"seen":0,"body":1}', '{"k":"sure","n":1.5,"seen":0,"body":1}', '{"k":"want","path":"x"}', '{"k":"ping","at":"1"}', `{"k":"fast","n":1,"body":"${"x".repeat(5000)}"}`]) assert.equal(readPacket(raw), null);
  const room = { is: "room", room: "a".repeat(22), seat: "b".repeat(22), first: true };
  assert.deepEqual(readTell(JSON.stringify({ ...room, stun: "turn:outro" })), { ...room, stun: null });
});

// Daqui em diante, o serviço de verdade e duas ligações, pelo plano B: no Node não há WebRTC.
type End = { link: Link<number>; got: number[]; met: boolean[]; parted: number; sockets: Dial[]; until(ready: () => boolean, seconds?: number): Promise<void> };
async function ends(t: TestContext, grace = 5000) {
  let meeting = await startMeeting({ port: 0, origins: ["x"], limits: { grace } });
  const { port } = meeting;
  /** O serviço cai e volta vazio na mesma porta, como em uma atualização. */
  const restart = async (gap = 0) => {
    await meeting.stop();
    await new Promise((done) => setTimeout(done, gap));
    meeting = await startMeeting({ port, origins: ["x"], limits: { grace } });
  };
  const make = (): End => {
    const end: End = {
      got: [],
      met: [],
      parted: 0,
      sockets: [],
      link: createLink<number>({
        toy: "lago",
        url: `ws://127.0.0.1:${port}/encontro`,
        read: (value) => (typeof value === "number" ? value : null),
        socket: (url) => {
          const made = new Dial(url, { origin: "x" });
          made.on("error", () => {});
          end.sockets.push(made);
          return made as unknown as WebSocket;
        },
        onHear: (message) => void end.got.push(message),
        onMeet: (first) => void end.met.push(first),
        onPart: () => void end.parted++,
      }),
      async until(ready, seconds = 8) {
        for (const end = performance.now() + seconds * 1000; performance.now() < end; ) {
          if (ready()) return;
          await new Promise((done) => setTimeout(done, 10));
        }
        assert.fail(`não chegou lá: ${JSON.stringify(end.link.view)}`);
      },
    };
    return end;
  };
  const [one, two, three] = [make(), make(), make()];
  t.after(async () => {
    one.link.stop();
    two.link.stop();
    three.link.stop();
    await meeting.stop();
  });
  one.link.open();
  await one.until(() => !!one.link.view.code);
  two.link.join({ code: one.link.view.code! });
  await Promise.all([one, two].map((end) => end.until(() => end.link.view.state === "on")));
  return { one, two, three, restart };
}

test("a queda no meio não perde nem repete recado, e a conexão volta sozinha", async (t) => {
  const { one, two } = await ends(t);
  assert.deepEqual([one.met, two.met], [[true], [false]]);
  for (let n = 0; n < 10; n++) one.link.send(n);
  two.sockets.at(-1)!.terminate();
  for (let n = 10; n < 20; n++) one.link.send(n);
  await two.until(() => two.got.length >= 20);
  assert.deepEqual(two.got, Array.from({ length: 20 }, (_, at) => at));
  await two.until(() => two.link.view.state === "on");
  assert.deepEqual([one.met.length, two.met.length, one.parted, two.parted], [1, 1, 0, 0]);
});

test("o serviço reinicia duas vezes no meio da conversa, e ninguém precisa de convite novo", async (t) => {
  const { one, two, restart } = await ends(t);
  let sent = 0;
  for (const gap of [700, 0]) {
    const room = one.link.view.room;
    for (let n = 0; n < 5; n++) one.link.send(sent++);
    const back = restart(gap);
    for (let n = 0; n < 5; n++) one.link.send(sent++);
    await back;
    await two.until(() => two.got.length >= sent, 15);
    await Promise.all([one, two].map((end) => end.until(() => end.link.view.state === "on" && end.link.view.room === one.link.view.room)));
    assert.equal(one.link.view.room === room, gap === 0, "da segunda vez o nome da sala já vem do segredo da dupla");
  }
  assert.deepEqual(two.got, Array.from({ length: sent }, (_, at) => at));
  // Para o experimento, ninguém saiu nem chegou.
  assert.deepEqual([one.met, two.met, one.parted, two.parted], [[true], [false], 0, 0]);
});

test("com o convite ainda na tela, o serviço que reinicia ganha um convite novo", async (t) => {
  const { three, two, restart } = await ends(t);
  three.link.open();
  await three.until(() => !!three.link.view.code);
  const { code } = three.link.view;
  await restart();
  await three.until(() => three.link.view.state === "waiting" && !!three.link.view.code && three.link.view.code !== code);
  two.link.join({ code: three.link.view.code! });
  await three.until(() => three.link.view.state === "on");
});

test("com atraso e perda de mentira, os certos chegam todos", async (t) => {
  const { one, two } = await ends(t);
  for (const { link } of [one, two]) link.rough({ delay: 20, jitter: 60, loss: 0.3 });
  for (let n = 0; n < 30; n++) {
    one.link.send(n);
    two.link.send(100 + n);
  }
  // Cada nova tentativa espera o dobro: um recado azarado, perdido várias vezes, leva mais de dez segundos.
  await two.until(() => two.got.length >= 30, 45);
  await one.until(() => one.got.length >= 30, 45);
  assert.deepEqual(two.got, Array.from({ length: 30 }, (_, at) => at));
  assert.deepEqual(one.got, Array.from({ length: 30 }, (_, at) => 100 + at));
});

test("quem sai de vez é avisado uma vez, e quem volta é alguém novo", async (t) => {
  const { one, two } = await ends(t);
  const room = one.link.view.room!;
  one.link.leave();
  await two.until(() => two.link.view.state === "alone");
  assert.equal(two.parted, 1);
  one.link.join({ room });
  await one.until(() => one.link.view.state === "on");
  // Agora quem ficou é o mais antigo, e as contas dele é que valem.
  assert.deepEqual([one.met, two.met], [[true, false], [false, true]]);
});

test("os dois relógios viram um", async (t) => {
  const { one, two } = await ends(t);
  assert.ok(Math.abs(one.link.now() - two.link.now()) < 15);
});
