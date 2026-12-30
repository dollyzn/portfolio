import type { Texture } from "three";
import { bark, dirt, grassSide, grassTop, leaves, pixels, planks, stone } from "@/aim/worlds/pixels";
import type { Kind } from "./plan";

const speckled = (seed: number, tones: string[]) => () => pixels(seed, (_x, _y, random) => tones[Math.floor(random() * tones.length)]);
/** Fiadas de tijolo, com a junta desencontrada. */
const bricks = (seed: number, tones: string[], joint: string) => () =>
  pixels(seed, (x, y, random) => (y % 4 === 3 || (x + (y % 8 < 4 ? 0 : 4)) % 8 === 7 ? joint : tones[Math.floor(random() * tones.length)]));

/** O desenho de cada bloco. A grama tem lado e topo diferentes, e é montada na cena. */
export const TEXTURES: Record<Exclude<Kind, "grass">, () => Texture> = {
  dirt,
  stone,
  bark,
  leaves,
  planks,
  sand: speckled(51, ["#e2d098", "#dcc98f", "#e8d8a4", "#d8c388"]),
  snow: speckled(53, ["#f4f8fc", "#eaf1f8", "#ffffff", "#e6eef6"]),
  brick: bricks(57, ["#8b8e94", "#7f8288", "#969aa0"], "#5f6268"),
  obsidian: speckled(59, ["#1a1326", "#241a36", "#130d1d", "#35264f", "#1a1326"]),
  white: speckled(61, ["#f1efe8", "#e9e6dd", "#f7f5ef"]),
  red: speckled(63, ["#c23a30", "#b5332a", "#cc453a"]),
  roof: pixels.bind(null, 67, (x, y, random) => (y % 4 === 3 || (x + (y % 8 < 4 ? 0 : 3)) % 6 === 5 ? "#5e2a22" : ["#8f4334", "#9c4b3a", "#843b2e"][Math.floor(random() * 3)])),
  metal: speckled(71, ["#c9ced6", "#bcc2cb", "#d6dae1"]),
  lamp: speckled(73, ["#ffd27a", "#ffe0a0", "#f5b953", "#fff0c4"]),
  // Vidraça com caixilho.
  window: () => pixels(79, (x, y, random) => (x % 15 === 0 || y % 15 === 0 || x === 7 || y === 7 ? "#5a4026" : ["#ffcf7d", "#ffd994", "#f8c066"][Math.floor(random() * 3)])),
};
export { grassSide, grassTop, dirt };
