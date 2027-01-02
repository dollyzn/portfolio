import { unpack } from "../cans/voice.ts";
import { BEASTS, LONG, SIDE, type Beast, type Spot } from "./chart.ts";
import { LAMPS, type Lamp } from "./trip.ts";

export type Role = "keeper" | "skipper";
/** Os recados de quem conduz: um piscar do lampião mostra onde o barco está. */
export const SIGNS = ["here", "yes", "no"] as const;
export type Sign = (typeof SIGNS)[number];
export type Mail =
  /** Uma partida nova. `role` é o papel de quem manda. */
  | { t: "start"; id: number; seed: number; role: Role }
  | { t: "boat"; id: number; at: number; x: number; y: number; h: number; v: number; sail: boolean }
  | { t: "lamp"; id: number; x: number; y: number; lamp: Lamp; on: boolean }
  | { t: "sign"; sign: Sign }
  | { t: "bump"; id: number; x: number; y: number; beast: Beast | null }
  /** O fim: como foi, quanto durou e o rastro de quem conduziu. */
  | { t: "end"; id: number; how: "home" | "dawn"; at: number; path: string }
  /** O rastro da luz. */
  | { t: "trail"; id: number; path: string }
  | { t: "mic"; open: boolean }
  /** Um quarto de segundo de voz, quando os dois não conseguem se ligar direto. */
  | { t: "bit"; data: Float32Array | string };

const MOST = 260;
const code = (value: number) => Math.round(Math.max(0, Math.min(1295, value))).toString(36).padStart(2, "0");
/** Um caminho em quatro letras por ponto. Se for longo demais, sai com menos pontos. */
export function packPath(path: readonly Spot[]) {
  const every = Math.ceil(path.length / MOST);
  return path.filter((_, at) => at % every === 0 || at === path.length - 1).map(({ x, y }) => code((x + 80) * 8) + code((y + 20) * 2.5)).join("");
}
export function unpackPath(text: unknown): Spot[] | null {
  if (typeof text !== "string" || text.length % 4 || text.length > (MOST + 2) * 4 || !/^[0-9a-z]*$/.test(text)) return null;
  return Array.from({ length: text.length / 4 }, (_, at) => ({ x: Number.parseInt(text.slice(at * 4, at * 4 + 2), 36) / 8 - 80, y: Number.parseInt(text.slice(at * 4 + 2, at * 4 + 4), 36) / 2.5 - 20 }));
}

const finite = (value: unknown, low: number, high: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
const spot = (x: unknown, y: unknown): x is number => finite(x, -SIDE * 2, SIDE * 2) && finite(y, -60, LONG + 60);
/** Só passa o que faz sentido: o outro aparelho pode ser qualquer um. */
export function readMail(raw: unknown): Mail | null {
  const { t, id, seed, role, at, x, y, h, v, sail, lamp, on, sign, beast, how, path, open, data } = (typeof raw === "object" && raw ? raw : {}) as Record<string, unknown>;
  if (t === "sign") return SIGNS.includes(sign as Sign) ? { t, sign: sign as Sign } : null;
  if (t === "mic") return typeof open === "boolean" ? { t, open } : null;
  if (t === "bit") {
    const voice = typeof data === "string" ? unpack(data) : null;
    return voice && { t, data: voice };
  }
  if (!finite(id, 0, 1e6) || !Number.isInteger(id)) return null;
  if (t === "start") return finite(seed, 1, 2e9) && Number.isInteger(seed) && (role === "keeper" || role === "skipper") ? { t, id, seed, role } : null;
  if (t === "trail") return unpackPath(path) ? { t, id, path: path as string } : null;
  if (t === "end") return (how === "home" || how === "dawn") && finite(at, 0, 1000) && unpackPath(path) ? { t, id, how, at, path: path as string } : null;
  if (!spot(x, y)) return null;
  const place = { x, y: y as number };
  if (t === "boat") return finite(at, 0, 1000) && finite(h, -1e4, 1e4) && finite(v, -50, 50) && typeof sail === "boolean" ? { t, id, at, ...place, h, v, sail } : null;
  if (t === "lamp") return LAMPS.includes(lamp as Lamp) && typeof on === "boolean" ? { t, id, ...place, lamp: lamp as Lamp, on } : null;
  if (t === "bump") return beast === null || BEASTS.includes(beast as Beast) ? { t, id, ...place, beast: beast as Beast | null } : null;
  return null;
}
