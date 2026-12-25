import assert from "node:assert/strict";
import { test } from "node:test";
import { batches, change, FIRST, stock, total, type Order } from "./tour.ts";

test("o pedido nunca fica vazio nem passa do limite", () => {
  const one: Order = { carne: 0, queijo: 1 };
  assert.equal(change(one, "queijo", -1), one);
  assert.equal(change(one, "carne", -1), one);
  let order = FIRST;
  for (let at = 0; at < 20; at++) order = change(order, "carne", 1);
  assert.deepEqual(order, { carne: 5, queijo: 1 });
  assert.equal(total(order), 90);
});

test("a cozinha junta os iguais dos dois pedidos", () => {
  assert.deepEqual(batches(FIRST).map(({ name, quantity }) => [name, quantity]), [["carne", 3], ["queijo", 2]]);
  assert.deepEqual(batches({ carne: 0, queijo: 1 }).map(({ name, quantity }) => [name, quantity]), [["queijo", 2], ["carne", 1]]);
});

test("com qualquer pedido, o queijo acaba e a carne sobra", () => {
  for (let carne = 0; carne <= 5; carne++)
    for (let queijo = 0; queijo <= 5; queijo++) {
      const left = stock({ carne, queijo });
      assert.ok(left.queijo.before > 0 && left.queijo.after === 0 && left.carne.after > 0);
    }
});
