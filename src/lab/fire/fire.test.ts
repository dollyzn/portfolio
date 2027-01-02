import assert from "node:assert/strict";
import { test } from "node:test";
import { coolOf, EMBER, readGesture, readNews } from "./protocol.ts";
import { createRing, type Deed, type RingView } from "./ring.ts";
import { BASS, noteOf, partOf, stepOf } from "./song.ts";

test("só existem gestos: nada que se escreva passa pela porta", () => {
  assert.deepEqual(readGesture('{"do":"glow","name":"eu"}'), { do: "glow" });
  assert.deepEqual(readGesture('{"do":"move","turn":359,"far":0}'), { do: "move", turn: 359, far: 0 });
  for (const raw of ["", "[]", "oi", '{"do":"say"}', '{"do":"move","turn":360,"far":1}', '{"do":"move","turn":1.5,"far":1}', '{"do":"note","note":10}', '{"do":"note","note":"a"}', `{"do":"glow","x":"${"a".repeat(80)}"}`]) assert.equal(readGesture(raw), null, raw);
  assert.equal(readNews('{"is":"beat","moved":[{"id":0,"turn":1,"far":1}],"done":[]}'), null);
  assert.equal(readNews('{"is":"ring","me":1,"sparks":[],"heat":2,"all":1}'), null);
});

/** Uma ligação de mentira, para dizer o que o serviço diria. */
function fake() {
  const lines: { sent: string[]; close(): void; onmessage?: (event: { data: string }) => void; onclose?: () => void; readyState: number; say(news: unknown): void }[] = [];
  let now = 0;
  const views: RingView[] = [];
  const deeds: Deed[] = [];
  const moves: string[] = [];
  const ring = createRing({
    url: "x",
    clock: () => now,
    socket: () => {
      const line = { sent: [] as string[], readyState: 1, send: (text: string) => void line.sent.push(text), close: () => line.onclose?.(), onmessage: undefined as ((event: { data: string }) => void) | undefined, onclose: undefined as (() => void) | undefined, say: (news: unknown) => line.onmessage?.({ data: JSON.stringify(news) }) };
      lines.push(line);
      return line as unknown as WebSocket;
    },
    onView: (view) => views.push(view),
    onDeed: (deed) => deeds.push(deed),
    onCome: (id) => moves.push(`+${id}`),
    onGo: (id) => moves.push(`-${id}`),
  });
  return { ring, lines, views, deeds, moves, pass: (ms: number) => (now += ms) };
}

test("a roda mostra só quem o serviço diz que está lá, e a queda deixa a pessoa sozinha de verdade", () => {
  const { ring, lines, deeds, moves, pass } = fake();
  assert.equal(ring.sparks.size, 1);
  ring.open();
  assert.equal(ring.view.state, "joining");
  lines[0].say({ is: "ring", me: 7, sparks: [{ id: 3, turn: 0, far: 50 }, { id: 7, turn: 180, far: 62 }], heat: 0.5, all: 14 });
  assert.deepEqual([ring.view.state, ring.view.here, ring.view.all, ring.me], ["in", 2, 14, 7]);
  lines[0].say({ is: "beat", moved: [{ id: 3, turn: 20, far: 10 }, { id: 7, turn: 1, far: 1 }, { id: 99, turn: 1, far: 1 }], done: [{ id: 3, kind: "glow", note: 0 }, { id: 7, kind: "glow", note: 0 }] });
  assert.equal(ring.sparks.get(3)!.turn, 20);
  // O meu lugar sou eu que sei, e um estranho não aparece do nada.
  assert.equal(ring.sparks.get(7)!.turn, 180);
  assert.ok(!ring.sparks.has(99));
  assert.deepEqual(deeds.map(({ id }) => id), [3]);
  pass(1000);
  assert.ok(ring.act("log") && !ring.act("log"));
  assert.ok(ring.heat > 0.75);
  lines[0].close();
  assert.deepEqual([ring.view.state, ring.sparks.size], ["alone", 1]);
  assert.deepEqual(moves, ["+3", "-3"]);
  ring.close();
});

test("quem adormece só volta quando quer, e o último lugar sempre é contado", async () => {
  const { ring, lines, pass } = fake();
  ring.open();
  lines[0].say({ is: "ring", me: 7, sparks: [{ id: 7, turn: 180, far: 62 }], heat: 0.5, all: 1 });
  ring.move(10, 10);
  ring.move(20, 20);
  ring.move(-30, 300);
  pass(500);
  await new Promise((done) => setTimeout(done, 200));
  assert.deepEqual(lines[0].sent.map((text) => JSON.parse(text)), [{ do: "move", turn: 10, far: 10 }, { do: "move", turn: 330, far: 100 }]);
  lines[0].say({ is: "no", why: "idle" });
  lines[0].close();
  assert.equal(ring.view.state, "asleep");
  await new Promise((done) => setTimeout(done, 20));
  assert.equal(lines.length, 1);
  ring.open();
  assert.equal(lines.length, 2);
  ring.close();
});

test("o fogo baixa sozinho e nunca apaga", () => {
  assert.ok(coolOf(1, 75) < 0.7 && coolOf(1, 1e6) >= EMBER);
});

test("cada faísca tem a sua voz, todas na mesma escala, e mais gente é mais música, sem virar barulho", () => {
  const ids = Array.from({ length: 300 }, (_, at) => at * 7_654_321 + 13);
  const scale = new Set([0, 2, 4, 7, 9].map((half) => (51 + half) % 12));
  for (const id of ids) {
    const { loop, notes } = partOf(id);
    for (const { at, note } of notes) assert.ok(at < loop && scale.has(note % 12) && note >= 48 && note <= 88, `${id}: ${note}`);
  }
  for (let at = 0; at < 10; at++) assert.ok(scale.has(noteOf(at) % 12));
  assert.ok(BASS.every((half) => half > -12 && half < 12));
  assert.ok(new Set(ids.map((id) => JSON.stringify(partOf(id)))).size > 200);
  const busy = (count: number) => {
    let sum = 0;
    for (let step = 0; step < 640; step++) sum += stepOf(step, ids.slice(0, count).map((id) => ({ id, near: 0.5 }))).length;
    return sum / 40;
  };
  assert.ok(busy(1) > 0.6 && busy(5) > busy(1) * 3 && busy(10) < 18, `${busy(1)} ${busy(5)} ${busy(10)}`);
});
