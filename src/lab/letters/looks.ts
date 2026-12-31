import type { Trait } from "./words";

export type Look = { /** O fundo, o chão e a letra. */ sky: string; ground: string; ink: string; /** Um detalhe: chama, coração, linha. */ mark: string };
const PAIR: Record<Trait | "typing", readonly [Look, Look]> = {
  typing: [{ sky: "#f6f5f1", ground: "#111111", ink: "#111111", mark: "#ff4b1f" }, { sky: "#111111", ground: "#f6f5f1", ink: "#f6f5f1", mark: "#ff6a3d" }],
  alive: [{ sky: "#ffcf24", ground: "#1b1402", ink: "#1b1402", mark: "#ffffff" }, { sky: "#241b02", ground: "#ffcf24", ink: "#ffcf24", mark: "#ffffff" }],
  feather: [{ sky: "#dfeaf2", ground: "#b9cddb", ink: "#3a5568", mark: "#ffffff" }, { sky: "#1b2833", ground: "#2c3f4e", ink: "#d8e8f4", mark: "#7fa3bd" }],
  lead: [{ sky: "#a9adb1", ground: "#3b3e42", ink: "#22252a", mark: "#0c0d0f" }, { sky: "#24272b", ground: "#0c0d0f", ink: "#8b9198", mark: "#c2c8ce" }],
  ice: [{ sky: "#c8f1ff", ground: "#ffffff", ink: "#0a8fc4", mark: "#ffffff" }, { sky: "#04283a", ground: "#9fe6ff", ink: "#9fe6ff", mark: "#ffffff" }],
  spring: [{ sky: "#ff8fc7", ground: "#c4005f", ink: "#c4005f", mark: "#ffffff" }, { sky: "#3d0321", ground: "#ff6cb5", ink: "#ff6cb5", mark: "#ffffff" }],
  balloon: [{ sky: "#8ed6ff", ground: "#2f9e44", ink: "#ff2f3f", mark: "#ffffff" }, { sky: "#0b2140", ground: "#14532d", ink: "#ff5964", mark: "#ffffff" }],
  fire: [{ sky: "#ffe3c2", ground: "#4a1505", ink: "#4a1505", mark: "#ff5a00" }, { sky: "#1c0602", ground: "#4a1505", ink: "#ffb37a", mark: "#ff5a00" }],
  glass: [{ sky: "#d8ebe6", ground: "#86b3a7", ink: "#3f8b7c", mark: "#ffffff" }, { sky: "#0d2320", ground: "#1e4740", ink: "#a5e6d8", mark: "#ffffff" }],
  sleep: [{ sky: "#c9c4f0", ground: "#5b50a8", ink: "#3a3180", mark: "#ffffff" }, { sky: "#141031", ground: "#2c2566", ink: "#aaa2ee", mark: "#ffffff" }],
  fear: [{ sky: "#e6e2ea", ground: "#4b3f57", ink: "#2a2033", mark: "#ffffff" }, { sky: "#0d0911", ground: "#2a2033", ink: "#cfc3da", mark: "#ffffff" }],
  magnet: [{ sky: "#eceff1", ground: "#46525a", ink: "#46525a", mark: "#e01f1f" }, { sky: "#13191d", ground: "#38444c", ink: "#c3d0d8", mark: "#ff4242" }],
  love: [{ sky: "#ffd3da", ground: "#d3123a", ink: "#ffffff", mark: "#e01c48" }, { sky: "#35030f", ground: "#d3123a", ink: "#ffe3e8", mark: "#e01c48" }],
  quake: [{ sky: "#e8c79a", ground: "#6b3410", ink: "#3f1c06", mark: "#a0561f" }, { sky: "#28150a", ground: "#a0561f", ink: "#f0b37b", mark: "#6b3410" }],
  wind: [{ sky: "#d4efe0", ground: "#4f9b77", ink: "#1d5c40", mark: "#ffffff" }, { sky: "#0a231a", ground: "#1d5c40", ink: "#a7e6c8", mark: "#4f9b77" }],
  rain: [{ sky: "#b7c3cf", ground: "#5d7489", ink: "#2b3d50", mark: "#2f6ca8" }, { sky: "#111a24", ground: "#2b3d50", ink: "#a9bccf", mark: "#6fb1ee" }],
  jelly: [{ sky: "#d9ff9e", ground: "#4c9a00", ink: "#4c9a00", mark: "#ffffff" }, { sky: "#142900", ground: "#7ddc1f", ink: "#7ddc1f", mark: "#eaffcf" }],
  space: [{ sky: "#1a1140", ground: "#1a1140", ink: "#f5f0ff", mark: "#a58bff" }, { sky: "#06030f", ground: "#06030f", ink: "#e9e2ff", mark: "#8468e6" }],
  dark: [{ sky: "#0a0a0a", ground: "#000000", ink: "#fff6d8", mark: "#fff6d8" }, { sky: "#050505", ground: "#000000", ink: "#fff6d8", mark: "#fff6d8" }],
  water: [{ sky: "#e2f7ff", ground: "#0a5c91", ink: "#0c3f66", mark: "#1591d6" }, { sky: "#021a2b", ground: "#063a5e", ink: "#bfe9ff", mark: "#0e6ea6" }],
  party: [{ sky: "#fff3f8", ground: "#5b16c9", ink: "#5b16c9", mark: "#ff2e93" }, { sky: "#1a0440", ground: "#5b16c9", ink: "#ffd23f", mark: "#ff2e93" }],
  rocket: [{ sky: "#ffb59a", ground: "#7b1e3a", ink: "#fffaf2", mark: "#ff4b1f" }, { sky: "#1a0a26", ground: "#4d1230", ink: "#fffaf2", mark: "#ff7a3d" }],
  sand: [{ sky: "#bfe6ea", ground: "#e2b96f", ink: "#b07d2c", mark: "#e2b96f" }, { sky: "#16262b", ground: "#8a6428", ink: "#e2b96f", mark: "#e2b96f" }],
  fast: [{ sky: "#ff3b1f", ground: "#1a0300", ink: "#ffffff", mark: "#1a0300" }, { sky: "#4a0a00", ground: "#ff3b1f", ink: "#ffffff", mark: "#ff3b1f" }],
  slow: [{ sky: "#e3e8c9", ground: "#7d8a45", ink: "#4b5524", mark: "#c9d19c" }, { sky: "#1a1e0c", ground: "#4b5524", ink: "#cdd79b", mark: "#7d8a45" }],
  big: [{ sky: "#0057ff", ground: "#001c52", ink: "#ffffff", mark: "#001c52" }, { sky: "#001238", ground: "#0057ff", ink: "#ffffff", mark: "#0057ff" }],
  tiny: [{ sky: "#fbfaf4", ground: "#8c3b1a", ink: "#8c3b1a", mark: "#8c3b1a" }, { sky: "#1d0f08", ground: "#8c3b1a", ink: "#f0a27e", mark: "#f0a27e" }],
};
export const lookOf = (trait: Trait | "typing", dark: boolean) => PAIR[trait][dark ? 1 : 0];
