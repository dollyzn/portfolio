import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { DATA, FONTS, GROUPS, LIBRARIES, MODELS, RECORDINGS } from "./credits.ts";

const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const filesIn = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? filesIn(`${dir}/${one.name}`) : /\.tsx?$/.test(one.name) ? [`${dir}/${one.name}`] : []));

test("toda biblioteca instalada está nos créditos, com a licença que ela mesma declara", () => {
  const packs = new Map(LIBRARIES.map((one) => [one.pack ?? one.name, one.licence.replace("Apache 2.0", "Apache-2.0")]));
  const used = Object.keys(json("package.json").dependencies);
  assert.deepEqual([...packs.keys()].sort(), used.sort());
  for (const pack of used) assert.equal(json(`node_modules/${pack}/package.json`).license, packs.get(pack), pack);
});
test("toda letra usada no site está nos créditos", () => {
  const used = new Set(filesIn("src").flatMap((file) => [...readFileSync(file, "utf8").matchAll(/import \{ ([\w, ]+) \} from "next\/font\/google"/g)].flatMap(([, names]) => names.split(", ").map((name) => name.replaceAll("_", " ")))));
  assert.deepEqual([...used].filter((name) => !FONTS.some((one) => one.name === name)), []);
  assert.ok(used.size > 20);
});
test("cada arquivo de fora tem crédito, e cada crédito tem autor, licença e endereço", () => {
  // Os que são feitos aqui ficam fora da conta: a agulha, o gravador e o ouvido.
  const outside = readdirSync("public/lab").filter((name) => !name.endsWith(".js") && !name.endsWith(".txt"));
  assert.deepEqual(outside.sort(), ["ceu.json", "gato", "modelos", "piano", "terra.webp", "visao"]);
  assert.equal(readdirSync("public/lab/modelos").filter((name) => !name.endsWith(".txt")).length, MODELS.length);
  assert.ok(RECORDINGS.length >= 3 && DATA.length >= 5);
  for (const one of Object.values(GROUPS).flat()) assert.ok(one.name && one.by && one.licence && one.url.startsWith("https://"), one.name);
});
test("as duas línguas dizem para que cada coisa serve", () => {
  const uses = Object.values(GROUPS).flat().flatMap(({ use }) => use ?? []);
  for (const locale of ["pt", "en"]) assert.deepEqual(Object.keys(json(`messages/${locale}.json`).credits.uses).sort(), [...uses].sort());
});
