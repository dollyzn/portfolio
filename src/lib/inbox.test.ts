import assert from "node:assert/strict";
import { test } from "node:test";
import { forwardOf, isFor, type Received } from "./inbox.ts";

const BOX = "contato@exemplo.dev";
const email: Received = {
  from: "ana@cliente.com",
  to: [BOX],
  cc: null,
  reply_to: [],
  received_for: [],
  subject: "Orçamento",
  html: "<p>Oi</p>",
  text: "Oi",
  headers: { from: '"Ana Lima" <ana@cliente.com>' },
};

test("só segue o que chegou para a caixa", () => {
  assert.ok(isFor(BOX, email));
  assert.ok(isFor(BOX, { ...email, to: ["Contato <Contato@Exemplo.dev>"] }));
  assert.ok(isFor(BOX, { ...email, to: ["outra@cliente.com"], received_for: [BOX] }));
  assert.ok(!isFor(BOX, { ...email, to: ["vendas@exemplo.dev"] }));
});

test("sai do domínio, mostra quem escreveu e responde para essa pessoa", () => {
  const sent = forwardOf(email, BOX);
  assert.equal(sent.from, `"Ana Lima via contato" <${BOX}>`);
  assert.deepEqual(sent.replyTo, ["ana@cliente.com"]);
  assert.deepEqual(forwardOf({ ...email, reply_to: ["time@cliente.com"] }, BOX).replyTo, ["time@cliente.com"]);
});

test("nome ausente, em código ou com quebra de linha não estraga o remetente", () => {
  const from = (header?: string) => forwardOf({ ...email, headers: header ? { from: header } : null }, BOX).from;
  assert.equal(from(), `"ana@cliente.com via contato" <${BOX}>`);
  assert.equal(from("=?UTF-8?B?QW5h?= <ana@cliente.com>"), `"ana@cliente.com via contato" <${BOX}>`);
  assert.equal(from('Ana"\r\nBcc: x <ana@cliente.com>'), `"AnaBcc: x via contato" <${BOX}>`);
});

test("e-mail vazio ainda tem assunto e corpo", () => {
  const sent = forwardOf({ ...email, subject: "", html: null, text: null }, BOX);
  assert.equal(sent.subject, "(sem assunto)");
  assert.equal(sent.text, "(sem texto)");
});
