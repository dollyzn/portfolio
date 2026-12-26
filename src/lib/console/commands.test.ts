import assert from "node:assert/strict";
import { test } from "node:test";
import { findCommand, GO_TO, LISTED, nameOf } from "./commands.ts";

test("aceita os dois idiomas, acento, maiúscula e espaço sobrando", () => {
  for (const input of ["sobre", "SOBRE", " about ", "whoami"]) assert.equal(findCommand(input), "about");
  assert.equal(findCommand("Colofão"), "colophon");
  assert.equal(findCommand("sv_cheats   1"), "cheats");
});

test("argumento exato vence o comando sozinho", () => {
  assert.equal(findCommand("give skin_terminal"), "giveSkin");
  assert.equal(findCommand("give awp"), "give");
  assert.equal(findCommand("sudo rm -rf /"), "sudo");
  assert.equal(findCommand("/time set night"), "night");
  assert.equal(findCommand("/time set day"), "day");
  assert.equal(findCommand("/gamemode survival"), "gamemode");
});

test("os de festa e os escondidos", () => {
  for (const input of ["feliz natal", "Merry Christmas", "ho ho ho"]) assert.equal(findCommand(input), "christmas");
  assert.equal(findCommand("Alien Isolation"), "ripley");
  for (const input of ["feliz ano novo", "Réveillon", "happy new year"]) assert.equal(findCommand(input), "newYear");
  assert.equal(findCommand("up up down down left right left right b a"), "konami");
});

test("o que não existe não vira outra coisa", () => {
  for (const input of ["", "xyz", "constructor", "sobremesa"]) assert.equal(findCommand(input), null);
});

test("tudo que a ajuda lista funciona pelo nome mostrado", () => {
  for (const id of LISTED) for (const locale of ["pt", "en"] as const) assert.equal(findCommand(nameOf(id, locale)), id);
  assert.equal(GO_TO.aim, "/mira");
});
