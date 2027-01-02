import assert from "node:assert/strict";
import { test } from "node:test";
import type { Picture } from "./cutout.ts";
import { createTable } from "./track.ts";

type Prop = { kind: "red" | "bar" | "blue"; x: number; y: number; turn: number };
const WIDTH = 416;
const HEIGHT = 312;
/** Uma mesa listrada com três coisas, ruído de câmera e, às vezes, um braço. */
function shot(props: readonly Prop[], arm: { x: number; y: number } | null, seed: number, light = 1): Picture {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  let noise = seed;
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++) {
      let ink = y % 14 < 4 ? [190, 149, 104] : [180, 139, 95];
      for (const { kind, x: cx, y: cy, turn } of props) {
        const [dx, dy] = [x - cx, y - cy];
        const [u, v] = [dx * Math.cos(turn) + dy * Math.sin(turn), dy * Math.cos(turn) - dx * Math.sin(turn)];
        if (kind === "red" && Math.hypot(u, v) < 17) ink = u > -3 && u < 3 && v < 4 ? [244, 226, 192] : [185, 46, 34];
        if (kind === "bar" && Math.abs(u) < 34 && Math.abs(v) < (u < -14 ? 11 : 5)) ink = [30, 32, 40];
        if (kind === "blue" && Math.abs(u) < 24 && Math.abs(v) < 12) ink = u < -8 ? [245, 243, 236] : [42, 85, 173];
      }
      if (arm && (Math.hypot((x - arm.x) / 34, (y - arm.y) / 40) < 1 || (Math.abs(x - arm.x) < 20 && y > arm.y))) ink = [226, 177, 147];
      const at = (y * WIDTH + x) * 4;
      for (let band = 0; band < 3; band++) {
        noise = (noise * 1103515245 + 12345) & 0x7fffffff;
        data[at + band] = ink[band] * light + ((noise >> 12) % 13) - 6;
      }
      data[at + 3] = 255;
    }
  return { data, width: WIDTH, height: HEIGHT };
}
function setup() {
  const props: Prop[] = [{ kind: "red", x: 110, y: 120, turn: 0 }, { kind: "bar", x: 290, y: 110, turn: 0.3 }, { kind: "blue", x: 200, y: 220, turn: 0 }];
  const table = createTable();
  let [clock, count] = [0, 1];
  const run = (frames: number, shown: readonly Prop[] = props, arm: { x: number; y: number } | null = null, light = 1) => {
    let sight = table.look(shot(shown, arm, (count += 97), light), (clock += 80));
    for (let at = 1; at < frames; at++) sight = table.look(shot(shown, arm, (count += 97), light), (clock += 80));
    return sight;
  };
  run(2);
  const ids = props.map(({ x, y }) => table.add(x, y)?.id);
  return { props, table, run, ids };
}

test("o toque separa o objeto da mesa, e um toque na mesa vazia não inventa nenhum", () => {
  const { table, ids } = setup();
  assert.deepEqual(ids, [1, 2, 3]);
  const [red, bar, blue] = table.things;
  assert.ok(Math.abs(red.radius - 17) < 2.5 && Math.hypot(red.x - 110, red.y - 120) < 2);
  assert.ok(Math.abs(blue.radius - Math.sqrt((48 * 24) / Math.PI)) < 3);
  assert.ok(bar.clear > 0.5);
  assert.equal(table.add(60, 270), null);
});

test("arrastado e girado, ele é seguido no lugar e no ângulo, mesmo com a luz mudando", () => {
  const { props, run } = setup();
  const bar = props[1];
  let sight = run(1);
  for (let at = 0; at < 14; at++) {
    bar.x -= 5;
    bar.y += 2;
    bar.turn += 0.07;
    sight = run(1, props, null, 1 - at * 0.012);
  }
  sight = run(3, props, null, 0.84);
  const thing = sight.things[1];
  assert.equal(thing.state, "here");
  assert.ok(Math.hypot(thing.x - bar.x, thing.y - bar.y) < 12, `${thing.x} ${thing.y}`);
  assert.ok(Math.abs(thing.angle - 0.98) < 0.16, String(thing.angle));
});

test("debaixo da mão ele continua valendo; tirado da mesa, não", () => {
  const { props, run } = setup();
  assert.equal(run(6, props, { x: 110, y: 130 }).things[0].state, "covered");
  assert.equal(run(3).things[0].state, "here");
  const without = props.filter(({ kind }) => kind !== "red");
  run(3, without, { x: 110, y: 130 });
  const sight = run(8, without);
  assert.deepEqual(sight.things.map(({ state }) => state), ["gone", "here", "here"]);
});

test("dois que somem juntos e voltam trocados não viram um o outro", () => {
  const { props, run } = setup();
  run(10, [props[2]]);
  const [red, bar] = [{ ...props[0], x: 300, y: 130, turn: 1 }, { ...props[1], x: 120, y: 110, turn: 2 }];
  const sight = run(22, [red, bar, props[2]]);
  assert.deepEqual(sight.things.map(({ state }) => state), ["here", "here", "here"]);
  assert.ok(Math.hypot(sight.things[0].x - 300, sight.things[0].y - 130) < 5);
  assert.ok(Math.hypot(sight.things[1].x - 120, sight.things[1].y - 110) < 10);
});

test("uma coisa nova na mesa é notada, mas não toca sozinha", () => {
  const { props, run } = setup();
  const sight = run(16, [...props, { kind: "blue", x: 330, y: 240, turn: 0.5 }]);
  assert.equal(sight.things.length, 3);
  assert.ok(sight.strangers.some(({ x, y }) => Math.hypot(x - 330, y - 240) < 20));
});
