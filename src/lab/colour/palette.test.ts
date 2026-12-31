import assert from "node:assert/strict";
import { test } from "node:test";
import { contrastOf, COUNT, hexOf, labOf, nameOf, paletteOf, rgbOf, themeOf, type Pixels } from "./palette.ts";

type Rgb = [number, number, number];
/** Uma imagem de 24 por 24 pintada por `at`. */
function picture(at: (x: number, y: number) => Rgb): Pixels {
  const data: number[] = [];
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) data.push(...at(x, y), 255);
  return { data, width: 24, height: 24 };
}
const close = (one: Rgb, other: Rgb) => Math.max(...one.map((value, at) => Math.abs(value - other[at])));

test("ir e voltar não muda a cor", () => {
  for (const rgb of [[0, 0, 0], [255, 255, 255], [214, 82, 31], [18, 90, 200]] as Rgb[]) assert.ok(close(rgbOf(labOf(...rgb)), rgb) <= 1);
  assert.equal(hexOf(labOf(255, 0, 0)), "#FF0000");
});
test("o objeto do meio ganha do fundo, mesmo sendo menor", () => {
  const orange: Rgb = [235, 120, 30];
  const palette = paletteOf(picture((x, y) => (Math.hypot(x - 11.5, y - 11.5) < 7 ? orange : [70, 80, 90])));
  assert.equal(palette.length, COUNT);
  assert.ok(close(rgbOf(palette[0].lab), orange) < 6, hexOf(palette[0].lab));
  assert.ok(palette[0].share > 0.5);
});
test("uma parede lisa ainda dá cinco cores diferentes", () => {
  const palette = paletteOf(picture(() => [200, 200, 205]));
  assert.equal(new Set(palette.map(({ lab }) => hexOf(lab))).size, COUNT);
});
test("partir da paleta anterior não troca as cores de lugar", () => {
  const scene = picture((x) => (x < 14 ? [30, 100, 200] : [240, 200, 60]));
  const first = paletteOf(scene);
  assert.deepEqual(paletteOf(scene, first).slice(0, 2).map(({ lab }) => hexOf(lab)), first.slice(0, 2).map(({ lab }) => hexOf(lab)));
});
test("as cores têm o nome que a pessoa daria", () => {
  const named = (...rgb: Rgb) => nameOf(labOf(...rgb));
  assert.equal(named(220, 30, 30).name, "red");
  assert.equal(named(240, 130, 20).name, "orange");
  assert.equal(named(245, 215, 40).name, "yellow");
  assert.equal(named(40, 140, 60).name, "green");
  assert.equal(named(30, 90, 210).name, "blue");
  assert.deepEqual(named(15, 30, 90), { name: "blue", tone: "dark" });
  assert.equal(named(120, 40, 160).name, "purple");
  assert.equal(named(110, 70, 40).name, "brown");
  assert.equal(named(128, 128, 128).name, "grey");
  assert.equal(named(10, 10, 12).name, "black");
  assert.equal(named(252, 252, 250).name, "white");
});
test("a tela fica legível com qualquer objeto, nos dois temas", () => {
  const seeds: Rgb[] = [[255, 230, 0], [0, 0, 0], [255, 255, 255], [0, 255, 120], [90, 20, 30], [130, 130, 130], [20, 40, 255]];
  for (const seed of seeds)
    for (const dark of [false, true]) {
      const { raised, surface, ink, soft, quiet, accent } = themeOf(paletteOf(picture(() => seed)), dark);
      for (const text of [ink, soft, quiet, accent]) assert.ok(contrastOf(text, raised) >= 4.5, `${seed} ${dark}`);
      for (const text of [ink, soft, quiet]) assert.ok(contrastOf(text, surface) >= 4.5, `${seed} ${dark}`);
    }
});
