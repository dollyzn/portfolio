import assert from "node:assert/strict";
import { test } from "node:test";
import { LOOP, PLACES, readingTime, STILL, STORIES, type Beat, type Story } from "./story.ts";

const paths = (story: Story): Beat[][] =>
  story.approved || story.declined ? [story.approved ?? [], story.declined ?? []].map((end) => [...story.beats, ...end]) : [story.beats];

test("ele só muda de lugar andando", () => {
  for (const beats of [LOOP, ...Object.values(STORIES).flatMap(paths)])
    beats.forEach((beat, at) => {
      assert.ok(PLACES.includes(beat.at));
      if (at > 0) assert.equal(Boolean(beat.walks), beat.at !== beats[at - 1].at, `passo ${at}`);
    });
});

test("nada muda na loja antes de alguém aprovar", () => {
  for (const story of Object.values(STORIES) as Story[]) {
    for (const beat of [...story.beats, ...(story.declined ?? [])]) assert.ok(!beat.stocked);
    if (story.approved) assert.equal(story.beats.at(-1)?.ask, "waiting");
  }
  const tap = LOOP.findIndex((beat) => beat.ask === "tap");
  assert.ok(LOOP.every((beat, at) => Boolean(beat.stocked) === at > tap));
});

test("o quadro parado é o pedido de aprovação", () => assert.equal(LOOP[STILL].ask, "waiting"));

test("fala comprida fica mais tempo", () => {
  assert.equal(readingTime("Oi"), 2000);
  assert.ok(readingTime("a".repeat(100)) > readingTime("a".repeat(50)));
});
