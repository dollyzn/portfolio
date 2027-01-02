import assert from "node:assert/strict";
import { test } from "node:test";
import { createChart, LONG, midOf, NIGHT } from "./chart.ts";
import { createKeeper, createSkipper } from "./mate.ts";
import { createTrip, HULL, litBy, steer, type Helm, type Light } from "./trip.ts";

const TICK = 1 / 30;
type Play = { keeper?: boolean; skipper?: (time: number, boat: { x: number; y: number; h: number }, light: Light) => Helm };
/** Uma noite inteira, com os parceiros de mentira nos dois lugares ou só em um. */
function night(seed: number, { keeper = true, skipper }: Play = {}) {
  const trip = createTrip(seed);
  const [lamp, mate] = [createKeeper(trip.chart), createSkipper(trip.chart)];
  const light: Light = { x: trip.chart.way[0], y: 14, lamp: "white", on: keeper };
  let [flash, blind] = [-9, 0];
  while (!trip.over) {
    const seen = litBy(trip.chart, light, trip.boat) > 0.12 || trip.time - flash < 2.5 ? trip.boat : null;
    if (!seen) blind += TICK;
    const order = lamp.step(TICK, trip.time, seen);
    if (keeper) light.lamp = order.lamp;
    steer(light, order.to, TICK);
    const done = mate.step(TICK, trip.time, trip.boat, light);
    if (done.flash) flash = trip.time;
    trip.step(TICK, skipper?.(trip.time, trip.boat, light) ?? done.helm);
  }
  return { won: trip.over === "home", time: trip.time, bumps: trip.bumps.length, blind: blind / trip.time, y: trip.boat.y };
}
const many = (count: number, play?: Play) => {
  const all = Array.from({ length: count }, (_, at) => night(at * 7 + 1, play));
  const mean = (of: (one: (typeof all)[number]) => number) => all.reduce((sum, one) => sum + of(one), 0) / count;
  return { won: mean(({ won }) => Number(won)), time: mean(({ time }) => time), bumps: mean(({ bumps }) => bumps), blind: mean(({ blind }) => blind), slowest: Math.max(...all.map(({ time }) => time)), quickest: Math.min(...all.map(({ time }) => time)) };
};

test("o mesmo número faz o mesmo mapa, cada número faz outro, e sempre há um canal livre", () => {
  assert.deepEqual(createChart(7), createChart(7));
  assert.notDeepEqual(createChart(7).rocks, createChart(8).rocks);
  for (let seed = 1; seed < 200; seed++) {
    const { rocks, way } = createChart(seed);
    assert.ok(rocks.length > 45, `${seed}: ${rocks.length} pedras`);
    for (let y = 0; y < LONG; y += 1) for (const rock of rocks) assert.ok(Math.hypot(rock.x - midOf(way, y), rock.y - y) > rock.r + HULL + 3, `${seed}: o canal fecha em ${y}`);
  }
});

test("dois parceiros que se ajudam chegam antes do sol; sozinho no escuro, ninguém chega sem colecionar bichos", () => {
  const both = many(60);
  const blind = many(60, { keeper: false, skipper: (_, boat) => ({ turn: Math.max(-1, Math.min(1, -boat.h * 2)), sail: true }) });
  if (process.env.TELL) console.log(JSON.stringify({ both, blind }));
  assert.ok(both.won > 0.9 && both.bumps < 3 && both.time > 140 && both.time < 250, JSON.stringify(both));
  assert.ok(blind.bumps > both.bumps + 5 || blind.won < 0.3, JSON.stringify(blind));
  assert.ok(both.slowest <= NIGHT + 1);
});
