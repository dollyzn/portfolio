import assert from "node:assert/strict";
import { test } from "node:test";
import { CLEAR, lift } from "./bridge.ts";
import { createTrail, DEGREES, GAPS, MOST, leanOn, noteOf, readyPath, roomOf, SIZE, topple, type Tile } from "./path.ts";

/** Um caminho andado a uma velocidade, em passos pequenos. */
const walk = (shape: (part: number) => { x: number; z: number }, pace: number, chain = 0, steps = 400) => {
  const trail = createTrail(chain, shape(0), MOST);
  for (let step = 1; step <= steps; step++) {
    const [from, to] = [shape((step - 1) / steps), shape(step / steps)];
    trail.move(to, Math.hypot(to.x - from.x, to.z - from.z) / pace);
  }
  return trail.tiles;
};
const line = (x: number, z: number, long = 10) => (part: number) => ({ x: x + part * long, z });

test("devagar junta as peças, e rápido separa: a velocidade vira ritmo", () => {
  const [slow, mid, fast] = [3, 10, 25].map((pace) => walk(line(0, 0), pace));
  assert.ok(slow.length > mid.length && mid.length > fast.length);
  assert.deepEqual([slow.at(-1)!.gap, mid.at(-1)!.gap, fast.at(-1)!.gap], [1, 2, 3]);
  slow.slice(1).forEach((tile, at) => assert.ok(Math.abs(Math.hypot(tile.x - slow[at].x, tile.z - slow[at].z) - GAPS[tile.gap - 1]) < 1e-6));
});
test("virar para um lado sobe a melodia, e para o outro, desce", () => {
  const mean = (tiles: Tile[]) => tiles.slice(-8).reduce((sum, { degree }) => sum + degree, 0) / 8;
  const arc = (way: number) => walk((part) => ({ x: Math.sin(part * 3) * 4, z: way * (1 - Math.cos(part * 3)) * 4 }), 3);
  assert.ok(mean(arc(1)) > mean(walk(line(0, 0), 3)) + 2);
  assert.ok(mean(arc(-1)) < mean(walk(line(0, 0), 3)) - 2);
  for (const tile of arc(1)) assert.ok(tile.degree >= 0 && tile.degree < DEGREES && noteOf(tile.degree) <= 98);
});
test("um toque derruba tudo, cada peça uma vez só, e no tempo", () => {
  const tiles = [...walk(line(0, 0), 3), ...walk(line(0, 6), 10, 1), ...walk(line(0, -6), 25, 2)];
  for (const first of [0, 7, tiles.length - 1]) {
    const falls = topple(tiles, first);
    assert.equal(falls.length, tiles.length);
    assert.equal(new Set(falls.map(({ tile }) => tile)).size, tiles.length);
    assert.equal(falls[0].tile, first);
    assert.ok(falls.every(({ at }) => Number.isInteger(at) && at >= 0));
  }
});
test("do meio, a queda corre para os dois lados", () => {
  const tiles = walk(line(0, 0), 3);
  const falls = topple(tiles, 10);
  assert.ok(falls.some(({ tile, way }) => tile < 10 && way === -1) && falls.some(({ tile, way }) => tile > 10 && way === 1));
});
test("a queda pula para outro traço que está no caminho", () => {
  const one = walk(line(0, 0, 4), 3);
  const other = walk((part) => ({ x: one.at(-1)!.x + 0.5, z: -3 + part * 6 }), 3, 1);
  const falls = topple([...one, ...other], 0);
  const jump = falls.find(({ tile }) => tile >= one.length)!;
  const end = falls.find(({ tile }) => tile === one.length - 1)!;
  assert.ok(jump.at - end.at <= 2, "o segundo traço não esperou a vez");
});
test("os caminhos prontos cabem na mesa e no limite de peças", () => {
  for (let kind = 0; kind < 5; kind++)
    for (const [wide, deep] of [[9, 9], [20, 9]]) {
      const tiles = readyPath(kind, wide, deep);
      assert.ok(tiles.length > 20 && tiles.length <= MOST, `${kind}: ${tiles.length}`);
      for (const { x, z } of tiles) assert.ok(Math.abs(x) <= wide / 2 + 0.4 && Math.abs(z) <= deep / 2 + 0.4);
      assert.equal(topple(tiles, 0).length, tiles.length);
    }

});
test("a peça encosta na seguinte e não atravessa", () => {
  const { tall, thick } = SIZE;
  for (const away of GAPS)
    for (let lean = 0; lean <= 1.5; lean += 0.1) {
      const mine = leanOn(away, lean);
      // A quina de cima, medida a partir das costas da outra peça: zero é encostar.
      const past = tall * (Math.sin(mine) * Math.cos(lean) - Math.cos(mine) * Math.sin(lean)) - (away * Math.cos(lean) - thick);
      assert.ok(Math.abs(past) < 1e-9);
      assert.ok(mine <= Math.PI / 2 + 0.2);
    }
  // Em uma fila comprida, todas descansam na mesma inclinação.
  let lean = Math.PI / 2;
  for (let at = 0; at < 60; at++) lean = leanOn(GAPS[0], lean);
  assert.ok(Math.abs(Math.cos(lean) - thick / GAPS[0]) < 0.01);
});
test("onde o desenho se cruza, a fila nova passa por cima e ninguém se atravessa", () => {
  const shapes: [string, (part: number) => { x: number; z: number }][] = [
    ["oito", (part) => ({ x: Math.sin(part * Math.PI * 2) * 6, z: Math.sin(part * Math.PI * 4) * 3 })],
    ["laço", (part) => ({ x: part * 12 - 6 + Math.sin(part * Math.PI * 2) * 4, z: -Math.cos(part * Math.PI * 2) * 3 })],
    ["de raspão", (part) => (part < 0.5 ? { x: part * 16 - 4, z: part * 2 } : { x: 4 - (part - 0.5) * 16, z: 1 + Math.sin((part - 0.5) * 20) * 0.8 })],
  ];
  for (const [name, shape] of shapes)
    for (const pace of [3, 10, 25]) {
      const tiles = walk(shape, pace);
      const lifts = lift(tiles);
      assert.ok(lifts.some(({ high }) => high >= CLEAR - 0.01), `${name} ${pace}: sem ponte`);
      assert.equal(lifts[0].high, 0, `${name}: o começo fica na mesa`);
      const kept = tiles.map((tile, at) => ({ ...tile, high: lifts[at].high, out: lifts[at].out })).filter(({ out }) => !out);
      kept.forEach((one, at) =>
        kept.forEach((two, other) => {
          if (other - at < 4 || Math.hypot(one.x - two.x, one.z - two.z) > 0.22) return;
          assert.ok(Math.abs(one.high - two.high) >= CLEAR - 0.01, `${name} ${pace}: ${at} e ${other} no mesmo lugar`);
        }),
      );
      // Na volta que raspa em cima da própria fila, as que não cabem ficam de fora, e sobra um vão.
      if (name === "de raspão") continue;
      // A escada não dá saltos, e a queda passa pela ponte inteira.
      kept.slice(1).forEach((tile, at) => assert.ok(Math.abs(tile.high - kept[at].high) < 0.52, `${name} ${pace}: degrau de ${tile.high - kept[at].high}`));
      const falls = topple(kept, 0);
      assert.equal(falls.length, kept.length);
      assert.ok(falls.every(({ tile, way }, at) => tile === at && way === 1), `${name} ${pace}: a queda segue a fila`);
    }
});
test("sem cruzamento, não há ponte; e fila que termina em outra continua derrubando", () => {
  for (let kind = 0; kind < 5; kind++) for (const [wide, deep] of [[20, 9], [9, 9], [6, 7]]) assert.ok(lift(readyPath(kind, wide, deep)).every(({ high }) => high === 0), `pronto ${kind}, ${wide}`);
  const one = walk(line(0, 0, 4), 3);
  const other = walk((part) => ({ x: one.at(-1)!.x + 0.5, z: -3 + part * 6 }), 3, 1);
  assert.ok(lift([...one, ...other]).every(({ high }) => high === 0));
});
test("volta fechada demais abre um pouco, e as peças vizinhas não se atravessam", () => {
  for (const pace of [3, 10, 25]) {
    const tiles = walk((part) => (part < 0.5 ? { x: part * 12, z: 0 } : { x: 12 - part * 12, z: 0.05 }), pace);
    for (let at = 1; at < tiles.length; at++) assert.ok(roomOf(tiles[at - 1], tiles[at]) >= SIZE.thick, `${pace}: ${at}`);
  }
});
