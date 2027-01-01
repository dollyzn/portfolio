import assert from "node:assert/strict";
import { test } from "node:test";
import { mod } from "../audio/key.ts";
import { createRoute, PLACES } from "./route.ts";
import { createScenery, MOST } from "./scenery.ts";
import { bpmOf, ENTERS, filterOf, mixAt, tuneOf, type Ride } from "./score.ts";

const RIDE: Ride = { speed: 0.5, rain: 0, open: 0.3 };
const SEEDS = Array.from({ length: 40 }, (_, at) => at * 97 + 5);
const walk = (seed: number, bars: number) => {
  const route = createRoute(seed);
  const way = [];
  for (let bar = 0; bar < bars; ) {
    const stretch = route.at(bar);
    way.push(stretch);
    bar = stretch.from + stretch.bars;
  }
  return way;
};

test("o caminho não tem buraco, muda de quatro em quatro compassos e nunca repete o lugar em seguida", () => {
  for (const seed of SEEDS) {
    const way = walk(seed, 400);
    way.forEach((one, at) => {
      assert.equal(one.from, at ? way[at - 1].from + way[at - 1].bars : 0);
      assert.equal(one.bars % 4, 0);
      if (at) assert.notEqual(one.place, way[at - 1].place);
    });
    // Em treze minutos, a viagem passa por quase tudo.
    assert.ok(new Set(way.map(({ place }) => place)).size >= PLACES.length - 1);
  }
});

test("duas viagens são diferentes, e a mesma semente repete a viagem", () => {
  const print = (seed: number) => walk(seed, 300).map(({ place, bars, rare }) => `${place}${bars}${rare}`).join();
  assert.equal(new Set(SEEDS.map(print)).size, SEEDS.length);
  assert.equal(print(7), print(7));
  // Voltar atrás no compasso não muda o que já passou.
  const route = createRoute(7);
  const first = route.at(10);
  route.at(900);
  assert.equal(route.at(10), first);
});

test("os trilhos viram música aos poucos, e ninguém entra antes da hora", () => {
  const count = (bar: number) => {
    const { kick, hat, clap, bass, comp, pad, lead } = mixAt(bar, "city", RIDE);
    return [kick, hat, clap, bass, comp, pad, lead].filter((one) => one > 0).length;
  };
  assert.equal(count(0), 0);
  for (let bar = 1; bar < 40; bar++) assert.ok(count(bar) >= count(bar - 1));
  assert.ok(count(ENTERS.bass) >= 3 && count(ENTERS.bass) < 7);
  assert.equal(count(ENTERS.lead), 7);
  assert.ok(mixAt(0, "fields", RIDE).rails > mixAt(30, "fields", RIDE).rails);
});

test("o túnel é a pausa: some o bumbo e fica o tapete, em qualquer hora", () => {
  for (const bar of [3, 12, 90]) {
    const mix = mixAt(bar, "tunnel", RIDE);
    assert.deepEqual([mix.kick, mix.bass, mix.clap, mix.pad, mix.tube], [0, 0, 0, 1, 1]);
  }
  assert.equal(mixAt(90, "city", RIDE).kick, 1);
});

test("velocidade, chuva e janela mudam a música", () => {
  assert.ok(bpmOf(1) > bpmOf(0.5) && bpmOf(0.5) > bpmOf(0));
  assert.ok(mixAt(40, "city", { ...RIDE, speed: 0.9 }).fast && !mixAt(40, "city", RIDE).fast);
  assert.ok(mixAt(40, "city", { ...RIDE, speed: 0 }).half);
  assert.equal(mixAt(40, "city", RIDE).drops, 0);
  assert.ok(mixAt(40, "city", { ...RIDE, rain: 1 }).drops > mixAt(40, "city", { ...RIDE, rain: 0.3 }).drops);
  assert.ok(filterOf(1) > 15_000 && filterOf(0) < 1000);
  for (let open = 0.1; open <= 1; open += 0.1) assert.ok(filterOf(open) > filterOf(open - 0.1));
});

test("cada música fica no tom, com acordes ao alcance da mão", () => {
  const prints = new Set<string>();
  for (const seed of SEEDS) {
    const tune = tuneOf(seed);
    const scale = [0, 2, 3, 5, 7, 8, 10].map((up) => mod(tune.tonic + up));
    assert.equal(tune.chords.length, 4);
    for (const { notes } of tune.chords) {
      assert.ok(notes.length >= 4 && notes[0] >= 48 && notes[notes.length - 1] <= 84, notes.join());
      for (const note of notes) assert.ok(scale.includes(mod(note)));
    }
    for (const lead of tune.leads) {
      assert.ok(lead.length > 1);
      for (const { note, step, long } of lead) assert.ok(scale.includes(mod(note)) && step < 32 && long > 0 && note >= 58 && note <= 92, `${note}`);
    }
    prints.add(JSON.stringify(tune));
  }
  assert.ok(prints.size > SEEDS.length * 0.9);
});

test("a paisagem chega pela beirada, sai pela outra e nunca enche demais", () => {
  const scenery = createScenery(3);
  const reach = 0.9;
  let most = 0;
  for (const place of PLACES)
    for (let at = 0; at < 3000; at += 1.2) {
      const here = at + PLACES.indexOf(place) * 3000;
      const before = new Set(scenery.things);
      scenery.move(here, reach, place, at > 800 && place === "fields" ? "horses" : null, 1 / 60);
      for (const thing of scenery.things) {
        // Nada aparece do nada no meio da janela.
        if (!before.has(thing)) assert.ok(thing.along - thing.wide / 2 >= here + reach * thing.away - 0.01);
        assert.ok(thing.along + thing.wide / 2 > here - reach * thing.away - 2);
      }
      most = Math.max(most, scenery.things.length);
    }
  assert.ok(most > 30 && most < MOST, `${most}`);
});
