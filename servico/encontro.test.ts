import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { WebSocket } from "ws";
import { readCode, readTell, type Ask, type Tell } from "../src/lab/link/protocol.ts";
import { startMeeting, type MeetingOptions } from "./encontro.ts";
import { answerStun } from "./stun.ts";

const ORIGIN = "https://site.teste";
async function start(t: TestContext, limits: MeetingOptions["limits"] = {}) {
  const meeting = await startMeeting({ port: 0, origins: [ORIGIN], limits });
  t.after(() => meeting.stop());
  const enter = async (origin = ORIGIN) => {
    const socket = new WebSocket(`ws://127.0.0.1:${meeting.port}/encontro`, { origin });
    const heard: Tell[] = [];
    const waits: { is: Tell["is"]; done: (said: Tell) => void }[] = [];
    socket.on("message", (data) => {
      const said = readTell(String(data))!;
      assert.ok(said, "o aparelho entende tudo que o serviço diz");
      const at = waits.findIndex(({ is }) => is === said.is);
      if (at >= 0) waits.splice(at, 1)[0].done(said);
      else heard.push(said);
    });
    const closed = new Promise<number>((done) => socket.on("close", done));
    await new Promise((done, failed) => socket.once("open", done).once("error", failed));
    return {
      socket,
      closed,
      say: (ask: Ask) => socket.send(JSON.stringify(ask)),
      next: <I extends Tell["is"]>(is: I) => {
        const at = heard.findIndex((said) => said.is === is);
        if (at >= 0) return Promise.resolve(heard.splice(at, 1)[0] as Extract<Tell, { is: I }>);
        return new Promise<Extract<Tell, { is: I }>>((done) => waits.push({ is, done: done as (said: Tell) => void }));
      },
    };
  };
  return { meeting, enter };
}
type Room = Awaited<ReturnType<typeof start>>;
async function pair({ enter }: Room) {
  const [one, two] = [await enter(), await enter()];
  one.say({ do: "open", toy: "lago" });
  const room = await one.next("room");
  const { code } = await one.next("code");
  two.say({ do: "join", toy: "lago", code });
  const guest = await two.next("room");
  return { one, two, room, guest, code, peers: [await one.next("peer"), await two.next("peer")] };
}

test("dois aparelhos se encontram pelo código e os recados passam", async (t) => {
  const { one, two, room, guest, peers } = await pair(await start(t));
  assert.equal(room.room, guest.room);
  assert.notEqual(room.seat, guest.seat);
  assert.deepEqual(peers.map(({ here, first }) => [here, first]), [[true, true], [true, false]]);
  one.say({ do: "pass", data: "oi" });
  assert.equal((await two.next("pass")).data, "oi");
  two.say({ do: "sign", data: "eu" });
  assert.equal((await one.next("sign")).data, "eu");
});

test("o código vale uma vez, e a sala não aceita um terceiro", async (t) => {
  const room = await start(t);
  const { code, room: made } = await pair(room);
  const third = await room.enter();
  third.say({ do: "join", toy: "lago", code });
  assert.equal((await third.next("no")).why, "lost");
  third.say({ do: "join", toy: "lago", room: made.room });
  assert.equal((await third.next("no")).why, "full");
});

test("código vencido, de outro experimento ou chutado demais não entra", async (t) => {
  const room = await start(t, { code: 30, tries: 3 });
  const [one, two] = [await room.enter(), await room.enter()];
  one.say({ do: "open", toy: "lago" });
  const { room: id } = await one.next("room");
  const { code } = await one.next("code");
  two.say({ do: "join", toy: "piano", room: id });
  assert.equal((await two.next("no")).why, "toy");
  await new Promise((done) => setTimeout(done, 50));
  for (let time = 0; time < 3; time++) {
    two.say({ do: "join", toy: "lago", code });
    assert.equal((await two.next("no")).why, "lost");
  }
  two.say({ do: "join", toy: "lago", room: id });
  assert.equal((await two.next("no")).why, "tries");
  // Um código novo substitui o antigo.
  one.say({ do: "code" });
  assert.notEqual((await one.next("code")).code, code);
});

test("quem cai volta para o mesmo lugar, e só com a prova dele", async (t) => {
  const room = await start(t);
  const { one, two, guest, peers } = await pair(room);
  two.socket.terminate();
  assert.equal((await one.next("peer")).here, false);
  const thief = await room.enter();
  thief.say({ do: "back", room: guest.room, seat: "a".repeat(22) });
  assert.equal((await thief.next("no")).why, "lost");
  const again = await room.enter();
  again.say({ do: "back", room: guest.room, seat: guest.seat });
  await again.next("room");
  const back = await one.next("peer");
  assert.deepEqual([back.here, back.life], [true, peers[0].life]);
});

test("quem não volta a tempo perde o lugar, e outro pode entrar", async (t) => {
  const room = await start(t, { grace: 30 });
  const { one, two, guest, peers } = await pair(room);
  two.socket.terminate();
  await one.next("gone");
  const again = await room.enter();
  again.say({ do: "back", room: guest.room, seat: guest.seat });
  assert.equal((await again.next("no")).why, "lost");
  again.say({ do: "join", toy: "lago", room: guest.room });
  await again.next("room");
  await one.next("peer");
  const peer = await one.next("peer");
  assert.notEqual(peer.life, peers[0].life);
});

test("sair fecha o lugar na hora, e a sala vazia some", async (t) => {
  const room = await start(t);
  const { one, two } = await pair(room);
  one.say({ do: "leave" });
  await two.next("gone");
  assert.equal(room.meeting.rooms, 1);
  two.say({ do: "leave" });
  two.say({ do: "ping" });
  await two.next("pong");
  assert.equal(room.meeting.rooms, 0);
});

/** Os dois sentados, e o que cada um leva para voltar a um serviço que esqueceu tudo. */
async function leftover(t: TestContext) {
  const was = await pair(await start(t));
  const ticket = (seat: string, first: boolean): Ask => ({ do: "back", room: was.room.room, seat, renew: { run: was.room.run!, pair: was.peers[0].pair!, toy: "lago", first } });
  return { ...was, tickets: [ticket(was.room.seat, true), ticket(was.guest.seat, false)] as const };
}

test("o serviço reiniciou: os dois refazem a sala e continuam sendo os mesmos", async (t) => {
  const was = await leftover(t);
  assert.equal(was.peers[0].pair, was.peers[1].pair);
  const room = await start(t);
  const [two, one] = [await room.enter(), await room.enter()];
  // Quem chegou por último volta primeiro, e a ordem de antes continua valendo.
  two.say(was.tickets[1]);
  const fresh = await two.next("room");
  assert.notEqual(fresh.room, was.room.room, "o convite antigo não leva mais a lugar nenhum");
  one.say(was.tickets[0]);
  assert.equal((await one.next("room")).room, fresh.room);
  const [left, right] = [await one.next("peer"), await two.next("peer")];
  assert.deepEqual([left.life, right.life], [was.peers[0].life, was.peers[1].life]);
  assert.deepEqual([left.first, right.first], [true, false]);
  one.say({ do: "pass", data: "oi" });
  assert.equal((await two.next("pass")).data, "oi");
  // Caiu de novo antes de saber o nome novo: o bilhete antigo ainda serve, e o lugar é o mesmo.
  two.socket.terminate();
  await one.next("peer");
  const again = await room.enter();
  again.say(was.tickets[1]);
  assert.equal((await again.next("room")).room, fresh.room);
  assert.equal(room.meeting.rooms, 1);
});

test("depois de reiniciar, só a dupla volta: nem o convite, nem quem já tinha saído", async (t) => {
  const was = await leftover(t);
  const room = await start(t);
  const [one, thief] = [await room.enter(), await room.enter()];
  one.say(was.tickets[0]);
  const fresh = await one.next("room");
  const { renew } = was.tickets[0] as Extract<Ask, { do: "back" }>;
  thief.say({ do: "join", toy: "lago", room: was.room.room });
  assert.equal((await thief.next("no")).why, "lost");
  thief.say({ do: "back", room: was.room.room, seat: "a".repeat(22) });
  assert.equal((await thief.next("no")).why, "lost");
  // Sem o segredo da dupla, ele só consegue uma sala vazia, longe da outra.
  thief.say({ do: "back", room: was.room.room, seat: "a".repeat(22), renew: { ...renew!, pair: "b".repeat(22) } });
  assert.notEqual((await thief.next("room")).room, fresh.room);
  // Dupla nova, segredo novo.
  const next = await start(t);
  const { one: host, two, room: made, peers } = await pair(next);
  two.say({ do: "leave" });
  await host.next("gone");
  const third = await next.enter();
  third.say({ do: "join", toy: "lago", room: made.room });
  assert.notEqual((await third.next("peer")).pair, peers[0].pair);
});

test("sala que acabou no mesmo serviço não renasce, e quem volta sozinho é avisado no prazo", async (t) => {
  const was = await leftover(t);
  was.one.say({ do: "leave" });
  was.two.say({ do: "leave" });
  was.one.say(was.tickets[0]);
  assert.equal((await was.one.next("no")).why, "lost");
  const room = await start(t, { grace: 30 });
  const one = await room.enter();
  one.say(was.tickets[0]);
  await one.next("room");
  await one.next("gone");
});

test("sala esquecida fecha sozinha", async (t) => {
  const room = await start(t, { alone: 40 });
  const one = await room.enter();
  one.say({ do: "open", toy: "lago" });
  await one.next("room");
  assert.equal((await one.next("no")).why, "lost");
  assert.equal(room.meeting.rooms, 0);
});

test("site de fora, recado torto, grande ou em rajada fica na porta", async (t) => {
  const room = await start(t, { burst: 20, rate: 1 });
  await assert.rejects(room.enter("https://outro.teste"), /403/);
  const torn = await room.enter();
  torn.socket.send("{nada");
  assert.equal(await torn.closed, 1008);
  const big = await room.enter();
  big.socket.send("x".repeat(20_000));
  assert.equal(await big.closed, 1009);
  const quick = await room.enter();
  for (let time = 0; time < 40; time++) quick.say({ do: "ping" });
  assert.equal(await quick.closed, 1008);
});

test("conexões e salas têm limite por endereço", async (t) => {
  const room = await start(t, { socketsEach: 2, roomsEach: 1 });
  const one = await room.enter();
  one.say({ do: "open", toy: "lago" });
  await one.next("room");
  const two = await room.enter();
  two.say({ do: "open", toy: "lago" });
  assert.equal((await two.next("no")).why, "busy");
  await assert.rejects(room.enter(), /503/);
});

test("o código se lê como a pessoa digita", () => {
  assert.equal(readCode("bcd-fgh"), "BCDFGH");
  assert.equal(readCode(" bcd fgh "), "BCDFGH");
  assert.equal(readCode("bcdfg"), null);
  assert.equal(readCode("bcdfga"), null);
});

test("o STUN responde de onde a pergunta veio, e só a perguntas bem formadas", () => {
  const ask = Buffer.alloc(20);
  ask.writeUInt16BE(1, 0);
  ask.writeUInt32BE(0x2112a442, 4);
  ask.fill(7, 8);
  const reply = answerStun(ask, "192.0.2.1", 32853)!;
  // O exemplo da RFC 5769: o endereço vai embaralhado para nenhum roteador trocar.
  assert.equal(reply.subarray(20).toString("hex"), "002000080001a147e112a643");
  assert.deepEqual(reply.subarray(4, 20), ask.subarray(4, 20));
  assert.equal(answerStun(ask.subarray(0, 19), "192.0.2.1", 1), null);
  assert.equal(answerStun(Buffer.alloc(20), "192.0.2.1", 1), null);
});
