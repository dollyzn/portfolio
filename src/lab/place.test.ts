import assert from "node:assert/strict";
import { test } from "node:test";
import { place, scrollFor } from "./place.ts";

test("o cartão de onde a pessoa veio volta para o meio da tela", () => {
  // Tela de 800 a partir de 28; cartão de 400 a 3000 do topo dela.
  const by = scrollFor({ top: 3028, height: 400 }, { top: 28, height: 800 }, 0);
  assert.equal(by, 2800);
  // Já rolado, a conta dá no mesmo lugar.
  assert.equal(scrollFor({ top: 228, height: 400 }, { top: 28, height: 800 }, 2800), 2800);
});
test("cartão maior do que a tela mostra o topo, e os primeiros não rolam", () => {
  assert.equal(scrollFor({ top: 1000, height: 900 }, { top: 0, height: 600 }, 0), 984);
  assert.equal(scrollFor({ top: 100, height: 300 }, { top: 0, height: 800 }, 0), 0);
});
test("o lugar vale até alguém apagar", () => {
  place.leave("breath");
  assert.equal(place.read(), "breath");
  place.clear();
  assert.equal(place.read(), null);
});
