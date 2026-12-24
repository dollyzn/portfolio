import assert from "node:assert/strict";
import { test } from "node:test";
import { buildProductionQueue, type PendingUnit } from "./production-queue.ts";

const unit = (orderIndex: number, name: string, extra: Partial<PendingUnit> = {}): PendingUnit => ({
  orderId: `o${orderIndex}`,
  orderNumber: orderIndex + 1,
  orderIndex,
  lineId: orderIndex * 10 + name.length,
  itemId: name,
  name,
  addons: [],
  notes: null,
  remaining: 1,
  ...extra,
});

test("agrupa pastéis iguais de pedidos próximos", () => {
  const queue = buildProductionQueue([unit(0, "carne"), unit(1, "queijo"), unit(2, "carne")]);
  assert.deepEqual(queue.map((batch) => [batch.quantity, batch.name]), [[2, "carne"], [1, "queijo"]]);
});

test("nenhum pedido espera por mais que o limite de pedidos à frente", () => {
  const units = [unit(0, "carne"), unit(1, "queijo"), unit(4, "carne")];
  assert.equal(buildProductionQueue(units, 3)[0].quantity, 1);
  assert.equal(buildProductionQueue(units, 4)[0].quantity, 2);
});

test("limite zero mantém a ordem de chegada", () => {
  const queue = buildProductionQueue([unit(0, "carne"), unit(1, "queijo"), unit(2, "carne")], 0);
  assert.deepEqual(queue.map((batch) => batch.name), ["carne", "queijo", "carne"]);
});

test("pastel com observação nunca se mistura", () => {
  const queue = buildProductionQueue([unit(0, "carne"), unit(1, "carne", { notes: "sem cebola" })]);
  assert.equal(queue.length, 2);
});
