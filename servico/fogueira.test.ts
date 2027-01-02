import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { WebSocket } from "ws";
import { FIRE_PATH, PAUSE, readNews, RING, type Gesture, type News } from "../src/lab/fire/protocol.ts";
import { startMeeting, type MeetingOptions } from "./encontro.ts";

const ORIGIN = "https://site.teste";
async function start(t: TestContext, fire: MeetingOptions["fire"] = {}) {
  const meeting = await startMeeting({ port: 0, origins: [ORIGIN], fire });
  t.after(() => meeting.stop());
  const enter = async (origin = ORIGIN, path = FIRE_PATH) => {
    const socket = new WebSocket(`ws://127.0.0.1:${meeting.port}${path}`, { origin });
    const heard: News[] = [];
    let bytes = 0;
    socket.on("message", (data) => {
      bytes += String(data).length;
      const news = readNews(String(data));
      assert.ok(news, `o aparelho entende tudo que o serviço diz: ${String(data)}`);
      heard.push(news);
    });
    const closed = new Promise<number>((done) => socket.on("close", done));
    await new Promise((done, failed) => socket.once("open", done).once("error", failed));
    return { socket, heard, closed, say: (gesture: Gesture) => socket.send(JSON.stringify(gesture)), raw: (text: string) => socket.send(text), get bytes() { return bytes; } };
  };
  return { meeting, enter };
}
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const until = async (ready: () => unknown, ms = 3000) => {
  const end = Date.now() + ms;
  while (!ready()) {
    assert.ok(Date.now() < end, `não aconteceu: ${ready}`);
    await wait(10);
  }
};
const last = <I extends News["is"]>(heard: News[], is: I) => heard.filter((news): news is Extract<News, { is: I }> => news.is === is).at(-1);

test("quem chega sozinho sabe que está sozinho, e quem vem depois é visto pelos dois", async (t) => {
  const { enter, meeting } = await start(t);
  const one = await enter();
  await until(() => last(one.heard, "ring"));
  assert.deepEqual([last(one.heard, "ring")!.sparks.length, last(one.heard, "ring")!.all], [1, 1]);
  const two = await enter();
  await until(() => last(one.heard, "come") && last(two.heard, "ring"));
  const [mine, theirs] = [last(one.heard, "ring")!.me, last(two.heard, "ring")!.me];
  assert.equal(last(one.heard, "come")!.spark.id, theirs);
  assert.deepEqual(last(two.heard, "ring")!.sparks.map(({ id }) => id), [mine, theirs]);
  // Quem chega senta longe de quem já está.
  const [a, b] = last(two.heard, "ring")!.sparks;
  assert.equal(Math.abs(a.turn - b.turn), 180);
  two.say({ do: "move", turn: 10, far: 20 });
  two.say({ do: "note", note: 4 });
  two.say({ do: "log" });
  await until(() => last(one.heard, "beat"));
  const beat = last(one.heard, "beat")!;
  assert.deepEqual(beat.moved, [{ id: theirs, turn: 10, far: 20 }]);
  assert.deepEqual(beat.done.map(({ id, kind, note }) => [id, kind, note]), [[theirs, "note", 4], [theirs, "log", 0]]);
  assert.ok(beat.heat! > 0.9);
  two.socket.close();
  await until(() => last(one.heard, "gone"));
  assert.deepEqual([last(one.heard, "gone")!.id, last(one.heard, "gone")!.all, meeting.fire!.size], [theirs, 1, 1]);
});

test("trinta pessoas viram rodas pequenas, cada uma só ouve a sua, e o gasto é pequeno", async (t) => {
  const { enter, meeting } = await start(t, { socketsEach: 50, doors: 100 });
  const all: Awaited<ReturnType<typeof enter>>[] = [];
  for (let at = 0; at < 30; at++) all.push(await enter());
  assert.deepEqual(meeting.fire!.rings.toSorted((a, b) => b - a), [RING, RING, RING]);
  await until(() => all.every(({ heard }) => last(heard, "ring")));
  const before = all.reduce((sum, { bytes }) => sum + bytes, 0);
  const began = process.cpuUsage();
  const from = Date.now();
  // Todos mexendo sem parar, o pior caso: seis lugares novos por segundo de cada um.
  for (let step = 0; step < 18; step++) {
    all.forEach(({ say }, at) => say({ do: "move", turn: (step * 7 + at * 12) % 360, far: 40 + (step % 20) }));
    if (step % 4 === 0) all.forEach(({ say }, at) => say({ do: "note", note: at % 10 }));
    await wait(PAUSE.move + 20);
  }
  const seconds = (Date.now() - from) / 1000;
  const { user, system } = process.cpuUsage(began);
  const each = (all.reduce((sum, { bytes }) => sum + bytes, 0) - before) / 30 / seconds;
  t.diagnostic(`${Math.round(each)} caracteres por segundo para cada um; ${(((user + system) / 1e6 / seconds) * 100).toFixed(1)}% de um núcleo, com os 30 clientes juntos`);
  assert.ok(each < 4000, `${each}`);
  const ids = new Set(last(all[0].heard, "ring")!.sparks.map(({ id }) => id));
  for (const news of all[0].heard) if (news.is === "beat") for (const { id } of news.moved) assert.ok(ids.has(id) || all[0].heard.some((one) => one.is === "come" && one.spark.id === id));
});

test("quem exagera não atrapalha: gesto repetido não conta, enchente e recado estranho saem, e o endereço tem limite", async (t) => {
  const { enter, meeting } = await start(t, { socketsEach: 3 });
  const [calm, rude] = [await enter(), await enter()];
  for (let at = 0; at < 20; at++) rude.say({ do: "log" });
  await until(() => last(calm.heard, "beat"));
  await wait(250);
  assert.equal(calm.heard.flatMap((news) => (news.is === "beat" ? news.done : [])).length, 1);
  for (let at = 0; at < 80; at++) rude.say({ do: "glow" });
  assert.equal(await rude.closed, 1008);
  const odd = await enter();
  odd.raw(JSON.stringify({ do: "note", note: 3, text: "um texto que não cabe em nenhum gesto da fogueira" }));
  assert.equal(await odd.closed, 1008);
  const chatty = await enter();
  chatty.raw('{"do":"glow","text":"oi"}');
  await wait(250);
  // O que não é gesto não passa adiante, nem junto de um gesto válido.
  assert.ok(!JSON.stringify(calm.heard).includes("oi"));
  await enter();
  await assert.rejects(enter(), /503/);
  await assert.rejects(enter("https://outro.teste"), /403/);
  assert.equal(calm.socket.readyState, 1);
  assert.equal(meeting.rooms, 0);
});

test("a fogueira cheia não fecha as salas dos outros, e dá para desligar só ela", async (t) => {
  const { enter, meeting } = await start(t, { sockets: 2, socketsEach: 9 });
  await Promise.all([enter(), enter()]);
  await assert.rejects(enter(), /503/);
  const room = new WebSocket(`ws://127.0.0.1:${meeting.port}/encontro`, { origin: ORIGIN });
  await new Promise((done, failed) => room.once("open", done).once("error", failed));
  room.close();
  const cold = await start(t, false);
  await assert.rejects(cold.enter(), /503/);
  const still = new WebSocket(`ws://127.0.0.1:${cold.meeting.port}/encontro`, { origin: ORIGIN });
  await new Promise((done, failed) => still.once("open", done).once("error", failed));
  still.close();
});
