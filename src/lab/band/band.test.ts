import assert from "node:assert/strict";
import { test } from "node:test";
import { noteOf, pitchOf } from "../pitch.ts";
import { compose } from "./compose.ts";
import { hear } from "./hear.ts";
import { perform } from "./mix.ts";
import { lengthOf, PLAYERS, stepOf, stepsOf, STYLES, timeOf, type Song } from "./songs.ts";
import { rehearse } from "./sounds.ts";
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
  assert.ok(seconds > 0.6 && seconds < 1.2, String(seconds));
});
test("quem não para de falar é cortado no limite", () => {
  const capture = createCapture(RATE);
  const long = tone(220, 5);
  for (let at = 0; at + 1024 <= long.length; at += 1024) capture.feed(long.slice(at, at + 1024));
  assert.equal(capture.state, "done");
  assert.ok(capture.samples.length / RATE < 3.5);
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
const takeOf = (samples: Float32Array, loud = 0.5) => {
  const voice = voiceOf(samples, RATE);
  return { voice, heard: hear(voice.raw, RATE, loud) };
};
const FIVE = ["clap", "whistle", "talk", "knock", "held"] as const;
const known = new Map<string, ReturnType<typeof takeOf>>();
const heardOf = (kind: Parameters<typeof rehearse>[0]) => {
  if (!known.has(kind)) {
    const { samples, loud } = rehearse(kind, RATE);
    known.set(kind, takeOf(samples, loud));
  }
  return known.get(kind)!;
};
test("separa palma, assobio, fala, batida na mesa e nota longa", () => {
  for (const kind of FIVE) assert.equal(heardOf(kind).heard.kind, kind);
  assert.equal(heardOf("claps").heard.bits.length, 6);
  assert.equal(heardOf("knock").heard.bits.length, 3);
  assert.equal(heardOf("talk").heard.bits.length, 4);
  // A nota ouvida é a que foi cantada: fá abaixo do dó central.
  assert.ok(Math.abs(heardOf("held").heard.note! - noteOf(174.6)) < 0.2);
  assert.deepEqual(heardOf("tune").heard.bits.map(({ note }) => Math.round(note!)), [1175, 1480, 1760, 1568].map((hertz) => Math.round(noteOf(hertz))));
});
test("os cinco sons dão músicas diferentes em estilo, andamento, acordes e ritmo", () => {
  const songs = FIVE.map((kind) => compose(heardOf(kind).heard));
  const walk = (song: Song) => song.chords.slice(0, 8).map(({ root, sign }) => root + sign).join(" ");
  // O desenho do bumbo e da caixa em um compasso cheio, em frações de compasso.
  const groove = (song: Song) => {
    const full = song.hits.find(({ kind, at }) => kind !== "hat" && Math.floor(at / song.bar) >= song.alone.length + 3)!;
    const bar = Math.floor(full.at / song.bar);
    return song.hits.filter(({ at, kind }) => Math.floor(at / song.bar) === bar && (kind === "kick" || kind === "snare")).map(({ at, kind }) => `${kind}${((at % song.bar) / song.bar).toFixed(2)}`).join(" ");
  };
  songs.forEach((one, at) => songs.slice(at + 1).forEach((other, next) => {
    const pair = `${FIVE[at]} e ${FIVE[at + 1 + next]}`;
    assert.notEqual(one.style, other.style, pair);
    assert.ok(Math.abs(one.bpm - other.bpm) >= 10, `${pair}: ${one.bpm} e ${other.bpm}`);
    assert.notEqual(walk(one), walk(other), pair);
    assert.notEqual(groove(one), groove(other), pair);
  }));
});
test("no mesmo estilo, sons diferentes ainda dão músicas diferentes, e outra versão também", () => {
  const print = (song: Song) => [song.key, song.chords.map(({ root, sign }) => root + sign).join(" "), song.melody.slice(0, 12).map(({ at, note }) => `${at}:${note}`).join(" ")].join("|");
  for (const style of STYLES) {
    const seen = FIVE.map((kind) => print(compose(heardOf(kind).heard, style)));
    assert.equal(new Set(seen).size, FIVE.length, style);
    const { heard } = heardOf("talk");
    const turns = [0, 1, 2].map((version) => compose(heard, style, version));
    assert.equal(new Set(turns.map(print)).size, 3, style);
    assert.notEqual(turns[0].bpm, turns[1].bpm);
    assert.deepEqual(compose(heard, style, 1), turns[1]);
  }
});
test("a pessoa abre sozinha, com a gravação inteira e intocada", () => {
  for (const style of STYLES)
    for (const kind of FIVE) {
      const { heard } = heardOf(kind);
      const song = compose(heard, style);
      assert.ok(song.melody[0].whole && song.melody[0].at === 0);
      assert.ok(song.alone.length * song.bar * stepOf(song.bpm) >= Math.min(heard.seconds * 0.9, 3 * song.bar * stepOf(song.bpm)));
      const first = song.alone.length * song.bar;
      for (const list of [song.hits, song.bass, song.choir]) assert.ok(list.every(({ at }) => at >= first && at < stepsOf(song)));
      // O tema volta a peça toda, e nunca a mais de meia oitava da altura de quem gravou.
      assert.ok(song.melody.length > 8);
      for (const { bit, note } of song.melody) if (note !== null) assert.ok(Math.abs(note - (heard.bits[bit].note ?? heard.note!)) <= 9.5, `${style} ${kind} ${note}`);
    }
});
test("todas as músicas têm tamanho de música e ficam no registro dos instrumentos", () => {
  for (const style of STYLES)
    for (const kind of FIVE) {
      const song = compose(heardOf(kind).heard, style);
      assert.ok(lengthOf(song) > 18 && lengthOf(song) < 42, `${style} ${lengthOf(song)}`);
      assert.ok(song.bass.every(({ note }) => note >= 32 && note <= 62), style);
      assert.ok(song.choir.every(({ note }) => note >= 53 && note <= 81), style);
      assert.ok(timeOf(song, 1) >= timeOf({ ...song, swing: 0 }, 1));
    }
});
test("com qualquer som e estilo, nada estoura e o laço fecha", () => {
  FIVE.forEach((kind, at) => {
    const { voice, heard } = heardOf(kind);
    const song = compose(heard, STYLES[(at + 1) % STYLES.length]);
    const made = perform(voice, heard, song, 22050);
    for (const player of PLAYERS) for (const side of made[player]!) {
      assert.ok(side.every((value) => Number.isFinite(value) && Math.abs(value) < 1.4), `${kind} ${player}`);
      assert.ok(side.some((value) => Math.abs(value) > 0.05), `${kind} ${player} mudo`);
      assert.ok(Math.abs(side[0] - side.at(-1)!) < 0.12, `${kind} ${player}`);
    }
  });
});
test("o arquivo de áudio tem o cabeçalho e o tamanho certos", () => {
  const view = new DataView(wavOf([new Float32Array([0, 1, -2]), new Float32Array(3)], RATE));
  assert.equal(view.byteLength, 44 + 12);
  assert.equal(view.getUint32(24, true), RATE);
  assert.equal(view.getInt16(48, true), 32767);
  assert.equal(view.getInt16(52, true), -32767);
});
