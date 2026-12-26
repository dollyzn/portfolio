import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { grant, SECRETS, START } from "../aim/progress.ts";
import { findLook, hasLook, LOOK_IDS, LOOK_SECRET, lookName, lookOf } from "./look.ts";

test("cada tema só abre com o segredo dele", () => {
  for (const look of LOOK_IDS) {
    assert.equal(hasLook(START, look), false);
    const { progress } = grant(START, SECRETS[LOOK_SECRET[look]]);
    assert.deepEqual(LOOK_IDS.filter((id) => hasLook(progress, id)), [look]);
    assert.equal(lookOf(LOOK_SECRET[look]), look);
  }
  assert.equal(lookOf("konami"), null);
});

test("atende pelo nome dos dois idiomas e pelo do jogo", () => {
  for (const look of LOOK_IDS) for (const locale of ["pt", "en"] as const) assert.equal(findLook(lookName(look, locale)), look);
  assert.equal(findLook(" Minecraft "), "blocos");
  assert.equal(findLook("subnautica"), "mar");
  assert.equal(findLook("alien"), "estacao");
  assert.equal(findLook(""), null);
});

const light = (hex: string) =>
  [1, 3, 5].reduce((sum, at, index) => {
    const part = parseInt(hex.slice(at, at + 2), 16) / 255;
    return sum + [0.2126, 0.7152, 0.0722][index] * (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4);
  }, 0);
const contrast = (one: string, two: string) => {
  const [low, high] = [light(one), light(two)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
};

test("todo texto passa de 4,5:1 em qualquer fundo do tema", () => {
  const css = readFileSync(new URL("../app/looks.css", import.meta.url), "utf8");
  for (const look of LOOK_IDS) {
    const block = css.split(`[data-look="${look}"] {`)[1].split("}")[0];
    const color = (name: string) => block.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))![1];
    for (const text of ["ink", "soft", "quiet", "accent", "danger", "ok"])
      for (const back of ["page", "far", "raised", "surface"]) {
        const value = contrast(color(text), color(back));
        assert.ok(value >= 4.5, `${look}: ${text} em ${back} dá ${value.toFixed(2)}`);
      }
  }
});
