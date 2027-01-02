import assert from "node:assert/strict";
import { test } from "node:test";
import { check, protect, repair } from "./code.ts";
import { createPal } from "./pal.ts";
import { createEar, type Heard } from "./ear.ts";
import { CALL, compose, lengthOf, render, SIZES, startOf } from "./song.ts";
import { fit, markOf, MOST, read, READY, write } from "./words.ts";

/** Sorteio que se repete igual. */
const dice = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const RATE = 16_000;
const hear = (sound: Float32Array, rate = RATE) => {
  const heard: Heard[] = [];
  const ear = createEar(rate, (one) => heard.push(one));
  for (let at = 0; at < sound.length; at += 1024) ear.feed(sound.subarray(at, at + 1024));
  return heard;
};
const said = (heard: Heard[]) => heard.flatMap((one) => (one.kind === "said" ? [one.body] : []));
/** Um canto em uma sala: barulho, eco que demora `tail` segundos para sumir, e quanto do som chega direto. */
function room(songs: readonly number[][], { noise = 0.02, tail = 0, straight = 1, seed = 7, rate = RATE }) {
  const roll = dice(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(roll() + 1e-9)) * Math.cos(2 * Math.PI * roll());
  const sounds = songs.map((body) => render(compose(body), rate));
  const out = Float32Array.from({ length: Math.ceil((sounds.reduce((sum, one) => sum + one.length, 0) / rate + songs.length * 1.2 + 1) * rate) }, () => gauss() * noise * 0.3);
  const bounces = tail ? Array.from({ length: 160 }, () => roll() * tail).map((late) => ({ late: Math.round((0.004 + late) * rate), force: gauss() * 10 ** ((-3 * late) / tail) })) : [];
  const size = Math.sqrt(bounces.reduce((sum, { force }) => sum + force * force, 0)) || 1;
  let from = Math.round(rate * 0.8);
  for (const sound of sounds) {
    for (let at = 0; at < sound.length; at++) {
      out[from + at] += sound[at] * straight * 0.3;
      for (const { late, force } of bounces) if (from + at + late < out.length) out[from + at + late] += (sound[at] * force * 0.3) / size;
    }
    from += sound.length + Math.round(rate * 1.2);
  }
  return out;
}

test("o conserto devolve os bytes com erros e buracos até o limite", () => {
  const roll = dice(3);
  const pick = (top: number) => Math.floor(roll() * top);
  for (let turn = 0; turn < 600; turn++) {
    const { body, extra } = SIZES[turn % 3];
    const data = Array.from({ length: body + 3 }, () => pick(256));
    const sent = protect(data, extra);
    const holes = pick(extra + 1);
    const errors = pick(Math.floor((extra - holes) / 2) + 1);
    const places = sent.map((_, at) => at).sort(() => roll() - 0.5);
    const got = [...sent];
    for (const at of places.slice(0, holes + errors)) got[at] ^= 1 + pick(255);
    assert.deepEqual(repair(got, extra, places.slice(0, holes)), data);
  }
});

test("a conferência muda com qualquer bit", () => {
  const data = [12, 200, 7, 0, 0];
  for (let at = 0; at < data.length * 8; at++) assert.notEqual(check(data), check(data.map((one, byte) => (byte === at >> 3 ? one ^ (1 << (at & 7)) : one))));
});

test("toda fala e todo texto voltam iguais, e o que não cabe no alfabeto some", () => {
  for (const which of READY) assert.deepEqual(read(write({ kind: "ready", which }, 3, 5)), { word: { kind: "ready", which }, who: 3, turn: 5 });
  for (const text of ["a", "oi", "vem jantar", "não é? 42 ♥", "ç".repeat(MOST)]) {
    const body = write({ kind: "text", text }, 1, 2);
    const full = [...body, ...new Array<number>(SIZES.find((size) => body.length <= size.body)!.body - body.length).fill(0)];
    assert.deepEqual(read(full)?.word, { kind: "text", text });
    assert.equal(markOf(full), markOf(body));
  }
  assert.equal(fit("Olá, 😀 MUNDO… muito comprido"), "olá,  mundo...");
});

test("o grilo entende os três tamanhos, em 48 e em 44,1 mil amostras por segundo", () => {
  for (const rate of [44_100, 48_000])
    for (const word of [{ kind: "ready", which: "love" }, { kind: "text", text: "vem cá" }, { kind: "text", text: "olha pra cima!" }] as const) {
      const body = write(word, 2, 1);
      assert.deepEqual(said(hear(room([body], { rate }), rate)).map((one) => read(one)?.word), [word]);
    }
  assert.ok(lengthOf(compose(new Array<number>(12).fill(1)).length) < 6, "nenhum canto passa de seis segundos");
});

test("entende com o canto mais baixo que o barulho e com o eco de uma sala", () => {
  let right = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const body = write({ kind: "text", text: "vem jantar" }, 1, seed);
    const heard = said(hear(seed % 2 ? room([body], { noise: 2, seed }) : room([body, body], { noise: 0.1, tail: 0.5, straight: 0.5, seed })));
    assert.ok(heard.every((one) => read(one)!.word.kind === "text" && (read(one)!.word as { text: string }).text === "vem jantar"), "nada errado passa por certo");
    right += heard.length ? 1 : 0;
  }
  assert.ok(right >= 5, `entendeu ${right} de 6`);
});

test("barulho sozinho não vira mensagem, e um canto cortado vira dúvida", () => {
  const roll = dice(11);
  assert.deepEqual(hear(Float32Array.from({ length: RATE * 12 }, () => (roll() - 0.5) * 0.4)).filter((one) => one.kind === "said" || (one.kind === "lost" && one.clear)), []);
  const cut = room([write({ kind: "text", text: "até amanhã" }, 0, 0)], {});
  cut.fill(0, Math.round(RATE * 2), Math.round(RATE * 4.6));
  const heard = hear(cut);
  assert.equal(said(heard).length, 0);
  assert.ok(heard.some((one) => one.kind === "lost" && one.clear));
});

test("duas tentativas que sozinhas falham se somam", () => {
  const body = write({ kind: "text", text: "boa noite" }, 0, 1);
  const song = render(compose(body), RATE);
  const call = Math.round(startOf(CALL.length) * RATE);
  const half = call + Math.round((song.length - call) / 2);
  const out = new Float32Array(song.length * 2 + RATE * 6).map(() => (Math.random() - 0.5) * 0.002);
  const second = Math.round(RATE * 1 + song.length + RATE * 2.5);
  // Da primeira vez some o fim; da segunda, o começo.
  song.forEach((value, at) => {
    if (at < half) out[RATE + at] += value * 0.3;
    if (at < call || at >= half) out[second + at] += value * 0.3;
  });
  const heard = hear(out).filter((one) => one.kind !== "call");
  assert.deepEqual(heard.map((one) => one.kind), ["lost", "said"]);
  assert.ok(heard[1].kind === "said" && heard[1].again);
  assert.deepEqual(read(said(heard)[0])?.word, { kind: "text", text: "boa noite" });
});
test("o grilo virtual entende sempre, menos quando passa o vento", async () => {
  const pal = createPal();
  for (let turn = 1; turn <= 8; turn++) {
    const body = write(turn % 2 ? { kind: "ready", which: "hungry" } : { kind: "text", text: "pao" }, turn % 8, turn);
    const blown = await pal.hear(body, true);
    assert.equal(blown.kind, "lost", `vento ${turn}`);
    const calm = await pal.hear(body, false);
    assert.deepEqual(calm.kind === "said" && read(calm.body), read(body), `calmo ${turn}`);
  }
});
test("um chiado parecido com o chamado não faz o ouvido perder o canto que vem logo depois", async () => {
  // Acontecia do segundo canto em diante, depois de uma frase pronta: o fim dela já deixava o ouvido desconfiado.
  const [first, second] = [write({ kind: "ready", which: "where" }, 0, 3), write({ kind: "text", text: "aqui" }, 3, 3)];
  for (let seed = 1; seed <= 40; seed++) {
    let dice = seed * 7919;
    const pal = createPal(() => (dice = (dice * 16807) % 2147483647) / 2147483647);
    for (const body of [first, second]) assert.equal((await pal.hear(body, false)).kind, "said", `barulho ${seed}`);
  }
});
