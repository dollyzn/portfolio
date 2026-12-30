import { paint, seeded } from "../skins/paint";

type Pixel = (x: number, y: number, random: () => number) => string | null;

/** Textura de 16 por 16, pixel a pixel, desenhada em código. */
export const pixels = (seed: number, color: Pixel, size = 16) =>
  paint(size, size, (g) => {
    const random = seeded(seed);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fill = color(x, y, random);
      if (fill) { g.fillStyle = fill; g.fillRect(x, y, 1, 1); }
    }
  }, true);

const pick = (tones: string[], random: () => number) => tones[Math.floor(random() * tones.length)];
const GRASS = ["#4c8a30", "#579839", "#427c29", "#61a341"];
const DIRT = ["#7a5636", "#8a6340", "#6b4a2e", "#94704b"];

export const grassTop = () => pixels(3, (_x, _y, r) => pick(GRASS, r));
export const dirt = () => pixels(5, (_x, _y, r) => pick(DIRT, r));
export const grassSide = () => {
  const fringe = Array.from({ length: 16 }, (_, x) => 3 + ((x * 7) % 5 > 2 ? 1 : 0) + (x % 3 === 0 ? 1 : 0));
  return pixels(7, (x, y, r) => pick(y < fringe[x] ? GRASS : DIRT, r));
};
export const stone = () => pixels(11, (x, y, r) => ((x + y * 3) % 11 === 0 ? "#5d6167" : pick(["#7d8188", "#878b92", "#74787f"], r)));
export const bark = () => pixels(13, (x, _y, r) => pick(x % 4 === 0 ? ["#4a3520", "#523b24"] : ["#6a4c2e", "#745434", "#604428"], r));
export const leaves = () => pixels(17, (_x, _y, r) => (r() < 0.12 ? "#274f1d" : pick(["#3c7a2b", "#458833", "#356e26"], r)));
export const planks = () => pixels(23, (x, y, r) => (y % 4 === 3 || (x === (y < 8 ? 5 : 11) && y % 8 < 3) ? "#7b5a34" : pick(["#b48a54", "#bd945d", "#aa814c"], r)));
export const ore = () => pixels(29, (x, y, r) => ([[3, 3], [4, 3], [3, 4], [10, 4], [11, 4], [11, 5], [6, 8], [7, 8], [7, 9], [12, 11], [12, 12], [4, 12], [5, 12], [4, 13]].some(([a, b]) => a === x && b === y) ? "#ffe08a" : pick(["#b3261e", "#c2322a", "#9c1f18"], r)));
export const oreGlow = () => pixels(29, (x, y) => ([[3, 3], [4, 3], [3, 4], [10, 4], [11, 4], [11, 5], [6, 8], [7, 8], [7, 9], [12, 11], [12, 12], [4, 12], [5, 12], [4, 13]].some(([a, b]) => a === x && b === y) ? "#ffc04a" : "#6e0f0a"));
/** Rachaduras: quanto mais tiro, mais elas se abrem. */
export const cracks = (stage: number) => pixels(31, (x, y) => (Math.abs(Math.sin(x * 12.9 + y * 78.2) * 43758.5) % 1 < stage * 0.09 && Math.abs(x - 8 + Math.round(Math.sin(y) * 3)) + Math.abs(y - 8) < 3 + stage * 3 ? "rgba(10,8,6,.85)" : null));
