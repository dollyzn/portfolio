import assert from "node:assert/strict";
import { test } from "node:test";
import { hertzOf, noteOf, pitchOf } from "../pitch.ts";
import { perform } from "./mix.ts";
import { lengthOf, PLAYERS, SONGS, STEPS, STYLES, timeOf } from "./songs.ts";
import { createCapture, READY, readySound, trim, voiceOf } from "./voice.ts";
import { wavOf } from "./wav.ts";

const RATE = 44100;
const tone = (hertz: number, seconds: number, loud = 0.5, parts = [1, 0.5, 0.3]) => Float32Array.from({ length: RATE * seconds }, (_, at) => parts.reduce((sum, part, index) => sum + Math.sin((at / RATE) * Math.PI * 2 * hertz * (index + 1)) * part, 0) * loud);

test("acha a nota de uma voz grave, de uma aguda e de um assobio, e não inventa nota no chiado", () => {
  for (const hertz of [98, 220, 523.25, 987]) assert.ok(Math.abs(noteOf(pitchOf(tone(hertz, 0.06), RATE)!) - noteOf(hertz)) < 0.1, String(hertz));
  assert.ok(Math.abs(noteOf(pitchOf(tone(1800, 0.05, 0.5, [1]), RATE, { low: 300, high: 4000 })!) - noteOf(1800)) < 0.15);
  let seed = 5;
  const hiss = Float32Array.from({ length: 2400 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.5);
  assert.equal(pitchOf(hiss, RATE), null);
  assert.equal(pitchOf(new Float32Array(2400), RATE), null);
});
test("a gravação espera o som, guarda o começo e para sozinha no silêncio", () => {
  const capture = createCapture(RATE);
  const feed = (samples: Float32Array) => {
    for (let at = 0; at + 1024 <= samples.length && capture.state !== "done"; at += 1024) capture.feed(samples.slice(at, at + 1024));
  };
  feed(tone(60, 1, 0.002));
  assert.equal(capture.state, "waiting");
  feed(tone(220, 0.5));
  assert.equal(capture.state, "hearing");
  feed(tone(60, 0.5, 0.002));
  assert.equal(capture.state, "done");
  const seconds = capture.samples.length / RATE;
  assert.ok(seconds > 0.6 && seconds < 1, String(seconds));
});
test("quem não para de falar é cortado no limite", () => {
  const capture = createCapture(RATE);
  const long = tone(220, 4);
  for (let at = 0; at + 1024 <= long.length; at += 1024) capture.feed(long.slice(at, at + 1024));
  assert.equal(capture.state, "done");
  assert.ok(capture.samples.length / RATE < 1.8);
});
test("qualquer som vira instrumento afinado, com um laço sem salto", () => {
  const clap = Float32Array.from({ length: RATE * 0.08 }, (_, at) => Math.sin(at * at * 0.37) * Math.exp(-at / 500));
  for (const [name, samples] of [...READY.map((kind) => [kind, readySound(kind, RATE)] as const), ["palma", clap] as const, ["voz", tone(130, 0.6)] as const]) {
    const voice = voiceOf(samples, RATE);
    assert.ok(voice.sung.every(Number.isFinite), name);
    assert.ok(voice.hertz >= 75 && voice.hertz <= 1010, `${name} ${voice.hertz}`);
    const [from, to] = [Math.round(voice.from * RATE), Math.round(voice.to * RATE)];
    assert.ok(to > from && to <= voice.sung.length, name);
    // A emenda não pode ser mais brusca do que a própria onda já era naquele ponto.
    const jump = Math.abs(voice.sung[to - 1] - voice.sung[from]) - Math.abs(voice.sung[from - 1] - voice.sung[from]);
    assert.ok(jump < 0.02, `${name} salto ${jump}`);
    const heard = pitchOf(voice.sung.subarray(from, Math.min(voice.sung.length, from + 3000)), RATE, { sure: 0.5 });
    assert.ok(heard, name);
  }
});
test("uma voz que escorrega sai parada na nota", () => {
  let phase = 0;
  const glide = Float32Array.from({ length: RATE * 0.7 }, (_, at) => {
    phase += (180 + (at / RATE) * 110) / RATE;
    return (Math.sin(phase * Math.PI * 2) + 0.5 * Math.sin(phase * Math.PI * 4)) * 0.4;
  });
  const { sung, hertz } = voiceOf(glide, RATE);
  for (let from = 3000; from + 2600 < sung.length - 3000; from += 2600) assert.ok(Math.abs(noteOf(pitchOf(sung.subarray(from, from + 2600), RATE)!) - noteOf(hertz)) < 0.25, String(from));
});
test("som baixo e som alto entram no mesmo volume, sem o silêncio das pontas", () => {
  const padded = new Float32Array(RATE);
  padded.set(tone(200, 0.3, 0.01), 20000);
  const clean = trim(padded, RATE);
  assert.ok(clean.length < RATE * 0.35);
  assert.ok(Math.max(...clean) > 0.8);
});
test("todas as músicas cabem em quatro compassos e em instrumentos que soam bem", () => {
  for (const style of STYLES) {
    const song = SONGS[style];
    assert.ok(lengthOf(song) > 6 && lengthOf(song) < 13);
    for (const part of PLAYERS.slice(1) as ("bass" | "melody" | "choir")[]) {
      const [low, high] = { bass: [34, 62], melody: [62, 81], choir: [53, 72] }[part];
      for (const { at, note, long } of song[part]) assert.ok(at >= 0 && at + long <= STEPS + 1 && note >= low && note <= high, `${style} ${part} ${at}:${note}`);
    }
    assert.ok(song.hits.every(({ at }) => at < STEPS));
    assert.ok(timeOf(song, 1) >= timeOf({ ...song, swing: 0 }, 1));
  }
});
test("com qualquer som, cada nota da melodia sai na altura escrita e nada estoura", () => {
  for (const [at, kind] of READY.entries()) {
    const song = SONGS[STYLES[at % STYLES.length]];
    const voice = voiceOf(readySound(kind, RATE), RATE);
    const made = perform(voice, song, "melody", RATE);
    for (const { at: step, note, long } of song.melody) {
      const from = Math.round((timeOf(song, step) + 0.04) * RATE);
      const part = made.subarray(from, from + Math.round(Math.min(0.09, long * 0.06) * RATE));
      const heard = pitchOf(part, RATE, { low: hertzOf(note) * 0.8, high: hertzOf(note) * 1.25, sure: 0.4 });
      assert.ok(heard && Math.abs(noteOf(heard) - note) < 0.35, `${kind} ${step}: ${note} saiu ${heard && noteOf(heard)}`);
    }
    for (const player of PLAYERS) assert.ok(perform(voice, song, player, RATE).every((value) => Math.abs(value) <= 1), `${kind} ${player}`);
  }
});
test("o arquivo de áudio tem o cabeçalho e o tamanho certos", () => {
  const view = new DataView(wavOf([new Float32Array([0, 1, -2]), new Float32Array(3)], RATE));
  assert.equal(view.byteLength, 44 + 12);
  assert.equal(view.getUint32(24, true), RATE);
  assert.equal(view.getInt16(48, true), 32767);
  assert.equal(view.getInt16(52, true), -32767);
});
