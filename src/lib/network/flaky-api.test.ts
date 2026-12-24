import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyApi, sendOrder } from "./flaky-api.ts";

test("sem chave, reenviar duplica o pedido", () => {
  const first = sendOrder(emptyApi, { key: null, dropResponse: true });
  const second = sendOrder(first.state, { key: null, dropResponse: false });
  assert.equal(first.response, null);
  assert.equal(second.state.orders.length, 2);
});

test("com a mesma chave, a API repete a resposta", () => {
  const first = sendOrder(emptyApi, { key: "abc", dropResponse: true });
  const second = sendOrder(first.state, { key: "abc", dropResponse: false });
  assert.equal(second.response, 1);
  assert.equal(second.state.orders.length, 1);
  assert.deepEqual(second.state.log.map((entry) => entry.kind), ["created", "lost", "replayed", "received"]);
});
