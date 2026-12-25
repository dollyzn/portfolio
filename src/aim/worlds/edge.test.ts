import assert from "node:assert/strict";
import { test } from "node:test";
import { within } from "./edge.ts";

/** Metade da largura visível a um metro, como no motor. */
const edge = (width: number, height: number) => Math.tan(((width < height ? 74 : 58) * Math.PI) / 360) * (width / height);

test("em tela larga nada sai do lugar", () => {
  for (const [width, height] of [[1440, 900], [960, 600], [844, 390], [820, 1180]]) assert.equal(within(-6.1, -13.4, 0.45, edge(width, height)), -6.1);
});

test("no celular em pé a coisa inteira cabe na tela, do mesmo lado", () => {
  for (const [width, height] of [[390, 844], [360, 740], [320, 640], [412, 915]]) {
    for (const [x, z, half] of [[-6.1, -13.4, 0.45], [5.5, -12.2, 1.2], [-6.1, -13.7, 1.9]]) {
      const at = within(x, z, half, edge(width, height));
      assert.equal(Math.sign(at), Math.sign(x));
      assert.ok(Math.abs(at) + half <= Math.abs(z) * edge(width, height), `${width}: ${at}`);
    }
  }
});
