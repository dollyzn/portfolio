import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { castOf } from "./bones.ts";
import { lensOf, poseOf, type Spot } from "./flat.ts";
import { wireBrain } from "./kind.ts";
import { lift } from "./lift.ts";
import { SAMPLES } from "./pad.ts";
import { paletteOf } from "./palette.ts";
import { findSheet, type Picture } from "./sheet.ts";

const think = wireBrain(JSON.parse(readFileSync(new URL("./brain.json", import.meta.url), "utf8")));
const CORNERS: Spot[] = [[170, 60], [500, 80], [560, 420], [90, 400]];
const CAT: Spot[][] = [[[0.2, 0.42], [0.12, 0.2], [0.2, 0.24], [0.28, 0.38], [0.6, 0.38], [0.6, 0.2], [0.68, 0.27], [0.78, 0.27], [0.86, 0.2], [0.86, 0.42], [0.76, 0.52], [0.76, 0.8], [0.68, 0.8], [0.68, 0.58], [0.6, 0.58], [0.6, 0.8], [0.52, 0.8], [0.52, 0.58], [0.36, 0.58], [0.36, 0.8], [0.28, 0.8], [0.28, 0.56], [0.2, 0.54], [0.2, 0.42]], [[0.69, 0.35], [0.7, 0.35]], [[0.78, 0.35], [0.79, 0.35]]];
/** Uma foto inventada: mesa escura, folha torta, luz de um lado, amassado, pauta e um traço da força pedida. */
function photo({ force = 0.8, light = 1, ruled = false, rough = 0, lines = CAT, sheet = true } = {}): Picture {
  const [width, height] = [640, 480];
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  let seed = 7;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  // O caminho de volta, da foto para a folha: procura por aproximação.
  const { table: [a, b, c, d, e, f, g, h] } = lensOf(CORNERS);
  const [A, B, C, D, E, F, G, H, I] = [e - f * h, c * h - b, b * f - c * e, f * g - d, a - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
  const ink = (u: number, v: number) => lines.some((line) => line.some((to, at) => {
    if (!at) return false;
    const from = line[at - 1];
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const part = Math.min(1, Math.max(0, ((u - from[0]) * dx + (v - from[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(u - from[0] - dx * part, v - from[1] - dy * part) < 0.011;
  }));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const deep = G * x + H * y + I;
      const [u, v] = [(A * x + B * y + C) / deep, (D * x + E * y + F) / deep];
      const on = sheet && u > 0 && v > 0 && u < 1 && v < 1;
      let tone = on ? 235 - 70 * u + rough * 30 * (Math.sin(u * 17 + v * 9) + Math.sin(u * 6 - v * 21)) : 70 + 8 * Math.sin(y / 5);
      if (on && ruled && (v * 22) % 1 < 0.06) tone *= 0.82;
      if (on && ink(u, v)) tone *= 1 - force;
      const at = (y * width + x) * 4;
      for (let side = 0; side < 3; side++) data[at + side] = (tone * [1, 0.97, 0.9][side] + noise() * 8) * light;
    }
  return { data, width, height };
}
const shrunk = ({ data, width, height }: Picture): Picture => {
  const out = new Uint8ClampedArray((width * height) / 4 * 4);
  const [w, h] = [width / 2, height / 2];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let side = 0; side < 4; side++) out[(y * w + x) * 4 + side] = data[(y * 2 * width + x * 2) * 4 + side];
  return { data: out, width: w, height: h };
};
const cornersIn = (picture: Picture) => {
  const seen = findSheet(shrunk(picture));
  return seen === "dark" ? seen : (seen.corners?.map(([x, y]): Spot => [x * 2, y * 2]) ?? null);
};

test("acha a folha torta pelos quatro cantos, com a luz que houver", () => {
  for (const look of [{}, { light: 0.4 }, { rough: 1 }, { ruled: true }]) {
    const corners = cornersIn(photo(look));
    assert.ok(Array.isArray(corners), JSON.stringify(look));
    corners.forEach(([x, y], at) => assert.ok(Math.hypot(x - CORNERS[at][0], y - CORNERS[at][1]) < 14, `${JSON.stringify(look)} canto ${at}: ${x},${y}`));
  }
  assert.equal(cornersIn(photo({ light: 0.06 })), "dark");
  assert.equal(cornersIn(photo({ sheet: false })), null);
});

test("o bicho sai inteiro com caneta, lápis, pauta e papel amassado, e anda", () => {
  for (const look of [{}, { force: 0.28 }, { ruled: true, force: 0.6 }, { rough: 1 }, { light: 0.35, force: 0.5 }]) {
    const picture = photo(look);
    const made = lift(picture, cornersIn(picture) as Spot[], think);
    assert.ok(typeof made !== "string", `${JSON.stringify(look)}: ${made}`);
    assert.equal(made.cuts.length, 1, JSON.stringify(look));
    const [{ at, gait, skin, bones }] = made.cuts;
    assert.equal(gait, "walk", JSON.stringify(look));
    assert.ok(at.w > 0.68 && at.w < 0.95 && at.h > 0.55 && at.h < 0.85, `${JSON.stringify(look)} ${JSON.stringify(at)}`);
    assert.ok(bones.limbs.filter(({ role }) => role === "leg").length >= 2);
    // A pele é papel branco, e fora dela não há nada.
    const middle = (Math.round(skin.height * 0.5) * skin.width + Math.round(skin.width * 0.5)) * 4;
    assert.ok(skin.data[3] === 0 && skin.data[middle + 3] === 255 && skin.data[middle] > 180, `${JSON.stringify(look)} ${skin.data.slice(middle, middle + 4)}`);
  }
});

test("os bichos de exemplo olham para a frente, e cada parte é o que parece", () => {
  const wanted = [["walk", { leg: 2, tail: 1, wing: 0 }], ["fly", { wing: 1, leg: 2 }], ["swim", { tail: 2, leg: 0, wing: 0 }]] as const;
  SAMPLES.forEach((lines, at) => {
    const made = lift(photo({ lines: lines.map(({ dots }) => dots.map(([x, y]): Spot => [x + 0.5, y + 0.5])) }), CORNERS, think);
    assert.ok(typeof made !== "string");
    const [{ gait, bones }] = made.cuts;
    const [name, parts] = wanted[at];
    assert.equal(gait, name);
    assert.equal(bones.face, 1, `${name} anda de costas`);
    const cast = castOf(bones, gait);
    for (const [role, count] of Object.entries(parts)) assert.equal(cast.filter((limb) => limb.role === role).length, count, `${name}: ${role}`);
  });
});

test("folha em branco, e sala sem folha, não viram bicho", () => {
  const blank = photo({ lines: [] });
  assert.equal(lift(blank, CORNERS, think), "blank");
});

test("a pose da folha devolve os cantos da foto", () => {
  const { corners, focal } = poseOf(CORNERS, 640, 480);
  corners.forEach(([x, y, z], at) => {
    const back = [(x / -z) * focal * 480 + 320, 240 - (y / -z) * focal * 480];
    assert.ok(Math.hypot(back[0] - CORNERS[at][0], back[1] - CORNERS[at][1]) < 1, `${back}`);
  });
});

test("o mundo usa as canetas da pessoa, e sempre dá para ler o traço", () => {
  const light = ([r, g, b]: readonly number[]) => 0.3 * r + 0.59 * g + 0.11 * b;
  for (const inks of [[], [[30, 30, 34]], [[220, 40, 40], [30, 60, 210]], [[240, 220, 60]]] as [number, number, number][][])
    for (const night of [false, true]) {
      const made = paletteOf(inks, night);
      assert.ok(Object.values(made).flat().every((part) => part >= 0 && part <= 1));
      for (const back of ["field", "near", "far", "sky"] as const) assert.ok(Math.abs(light(made.stroke) - light(made[back])) > 0.28, `${back} ${night} ${JSON.stringify(inks)}`);
    }
});
