import assert from "node:assert/strict";
import { test } from "node:test";
import { LARGEST_BODY } from "../link/protocol.ts";
import { createInbox, readMail } from "./mail.ts";
import { createSieve, gainOf, join, lastWord, levelsOf, LONGEST, pack, parrotOf, PIECE, PIECES, RATE, unpack } from "./voice.ts";
import { clarityOf, createRhythm, isOver, knockWave, PERCH, REST, swingAt, tautOf, TRAVEL, voiceWave } from "./wire.ts";

const hum = (seconds: number, pitch: number, loud = 0.3) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, at) => loud * Math.sin((at / RATE) * 2 * Math.PI * pitch) * (0.6 + 0.4 * Math.sin((at / RATE) * 23)));
const quiet = (seconds: number) => new Float32Array(Math.round(seconds * RATE));

test("a voz vai e volta quase igual, e cada pedaço cabe em um recado", () => {
  const voice = hum(PIECE / RATE, 440);
  const sent = pack(voice);
  assert.ok(JSON.stringify({ t: "bit", id: 1e12, data: sent }).length < LARGEST_BODY);
  const back = unpack(sent)!;
  assert.equal(back.length, PIECE);
  const [noise, sound] = voice.reduce(([n, s], value, at) => [n + (value - back[at]) ** 2, s + value ** 2], [0, 0]);
  assert.ok(10 * Math.log10(sound / noise) > 20, "o chiado fica bem abaixo da voz");
  assert.ok(pack(new Float32Array(PIECE).fill(2)), "som estourado não quebra");
});

test("o peneirador entrega 16 mil amostras de qualquer microfone", () => {
  for (const rate of [44_100, 48_000, 16_000, 96_000]) {
    const sieve = createSieve(rate);
    let count = 0;
    let top = 0;
    for (let block = 0; block * 1024 < rate; block++) {
      const out = sieve(Float32Array.from({ length: 1024 }, (_, at) => Math.sin(((block * 1024 + at) / rate) * 2 * Math.PI * 500)));
      count += out.length;
      if (block > 4) top = Math.max(top, ...out.map(Math.abs));
    }
    assert.ok(Math.abs(count - RATE) < 800, `${rate}: ${count}`);
    assert.ok(top > 0.8 && top < 1.05, `${rate}: ${top}`);
  }
});

test("quem fala baixo chega, e o silêncio não vira chiado", () => {
  assert.ok(gainOf(hum(1, 200, 0.02)) > 5);
  assert.ok(gainOf(hum(1, 200, 0.6)) < 1);
  assert.equal(gainOf(quiet(1)), 1);
  const all = join([hum(0.25, 200, 0.02), hum(0.25, 200, 0.02)], 9);
  assert.equal(all.length, RATE / 2);
  assert.equal(all[0], 0);
  assert.ok(Math.max(...all) <= 1);
});

test("o papagaio repete a última palavra, mais apressado", () => {
  const talk = join([hum(0.6, 200), quiet(0.3), hum(0.4, 300), quiet(0.2)]);
  const [from, to] = lastWord(talk);
  assert.ok(from / RATE > 0.65 && from / RATE < 0.95, `começa em ${from / RATE}`);
  assert.ok(to / RATE > 1.25 && to / RATE < 1.45, `acaba em ${to / RATE}`);
  const reply = parrotOf(talk);
  assert.ok(reply.length > talk.length / 1.3);
  assert.ok(Math.max(...reply) <= 1 && Math.max(...reply) > 0.2);
  // Nem o silêncio nem um sopro curto travam.
  assert.ok(parrotOf(quiet(0.3)).every(Number.isFinite));
  assert.ok(levelsOf(talk).every((level) => level >= 0 && level <= 1));
});

test("esticar clareia, e é preciso pouco para entender", () => {
  const [slack, rest, tight] = [0, tautOf(REST, PERCH), tautOf(1, 1)].map(clarityOf);
  assert.ok(slack.cutoff < 500 && rest.cutoff > 1000 && tight.cutoff > 7000);
  assert.ok(slack.volume < rest.volume && rest.volume < tight.volume);
  assert.ok(tautOf(1, PERCH) > 0.9, "sozinho também dá para esticar");
});

test("a onda sai de uma lata e chega à outra no tempo certo", () => {
  const wave = voiceWave("near", 10, [0, 1, 1, 1, 0]);
  assert.ok(swingAt(wave, 0, 10.04, 1) > 0.9);
  assert.equal(swingAt(wave, 1, 10.04, 1), 0);
  assert.ok(swingAt(wave, 1, 10.04 + TRAVEL, 1) > 0.9);
  assert.equal(swingAt(wave, 0, 10.04 + TRAVEL, 1), 0);
  const slack = swingAt(wave, 1, 10.04 + TRAVEL, 0);
  assert.ok(slack > 0.2 && slack < 0.5, "frouxo, chega pequena, mas chega");
  const back = knockWave("far", 5);
  assert.ok(swingAt(back, 1, 5.11, 1) > 0.9 && swingAt(back, 0, 5.11 + TRAVEL, 1) > 0.9);
  assert.ok(!isOver(back, 5 + TRAVEL) && isOver(back, 7));
});

test("o papagaio espera a pausa e devolve o ritmo", () => {
  const rhythm = createRhythm();
  assert.equal(rhythm.answer(1), null);
  [1, 1.3, 1.45].forEach(rhythm.add);
  assert.equal(rhythm.answer(1.8), null);
  assert.deepEqual(rhythm.answer(2.4)!.map((at) => Math.round(at * 100)), [0, 30, 45]);
  assert.equal(rhythm.answer(9), null);
  rhythm.add(10);
  assert.equal(rhythm.answer(11)!.length, 2);
});

test("recado torto não entra, e a fala só toca inteira", () => {
  const data = pack(hum(PIECE / RATE, 300));
  for (const bad of [null, {}, { t: "pull", much: 3 }, { t: "bit", id: 1, data: "ç" }, { t: "bit", id: 1, data: "" }, { t: "bit", id: 1, data: data + data }, { t: "say", id: 1, at: NaN, gain: 1 }, { t: "say", id: 1, at: 1, gain: 99 }, { t: "knock", at: 1, force: 7 }]) assert.equal(readMail(bad), null);
  const inbox = createInbox();
  const bit = readMail({ t: "bit", id: 1, data });
  assert.ok(bit?.t === "bit" && typeof bit.data !== "string");
  for (let at = 0; at < PIECES + 20; at++) inbox.bit(1, bit.data);
  assert.equal(inbox.say(2), null, "outra fala");
  for (let at = 0; at < PIECES + 20; at++) inbox.bit(3, bit.data);
  const parts = inbox.say(3)!;
  assert.ok((parts.length * PIECE) / RATE <= LONGEST + 0.5, "não passa do limite");
  assert.equal(inbox.say(3), null, "depois de tocar, não sobra nada");
});
