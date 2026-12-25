import assert from "node:assert/strict";
import { test } from "node:test";
import { FIELDS, PROOFS, read, rowsOf } from "./read.ts";

const texts = (at: number) => Object.fromEntries(Object.entries(read(PROOFS[at])).map(([field, found]) => [field, found.text]));

test("lê valor, data, pagador e recebedor pela coluna do rótulo", () => {
  assert.deepEqual(texts(0), {
    moment: "21/10/2026, às 14:53",
    amount: "R$ 180,00",
    receiver: "Maria Exemplo da Silva",
    receiverId: "123.456.789-09",
    payer: "Padaria Exemplo",
    payerId: "11.222.333/0001-81",
  });
});

test("CPF escondido só entra quando a chave Pix completa", () => {
  const found = texts(1);
  assert.equal(found.amount, "R$ 1.250,00");
  assert.equal(found.receiverId, undefined);
  assert.equal(found.payerId, undefined);
});

test("a ordem dos pedaços no PDF não muda a leitura", () => {
  assert.deepEqual(read([...PROOFS[0]].reverse()), read(PROOFS[0]));
});

test("a leitura desce a folha, e as linhas também", () => {
  const found = read(PROOFS[0]);
  const heights = FIELDS.map((field) => found[field]!.from.y);
  assert.deepEqual(heights, heights.toSorted((a, b) => b - a));
  assert.equal(rowsOf(PROOFS[0])[0][0].text, "Comprovante de transferência");
});

test("folha sem nada conhecido não inventa valor", () => {
  assert.deepEqual(read([{ x: 1, y: 1, text: "Lista de compras" }]), {});
});
