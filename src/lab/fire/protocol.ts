/**
 * O que a Fogueira e o serviço dizem um ao outro. Só existem gestos: não há campo nenhum onde
 * caiba um texto, um nome ou um desenho. Quem chega é um número sorteado, que muda a cada visita.
 */
export const FIRE_PATH = "/encontro/fogueira";
/** Quantos cabem em uma roda. */
export const RING = 10;
/** O maior recado que um aparelho pode mandar, em caracteres. */
export const LARGEST_GESTURE = 64;
/** Quanto uma lenha aquece, e em quanto tempo o calor cai à metade, em segundos. */
export const LOG_HEAT = 0.28;
export const HALF_LIFE = 75;
/** O fogo nunca apaga: no mínimo, sobra a brasa. */
export const EMBER = 0.32;
/** Um intervalo entre um gesto e outro, em ms: o aparelho segue o mesmo que o serviço cobra. */
export const PAUSE = { move: 140, glow: 700, blow: 900, log: 4000, note: 110 } as const;
export const NOTES = 10;

export type Kind = "glow" | "blow" | "log" | "note";
export const KINDS = ["glow", "blow", "log", "note"] as const;
/** Onde a faísca está: o giro em volta do fogo, de 0 a 359, e a distância, de 0, encostada, a 100. */
export type Place = { turn: number; far: number };
/** Do aparelho para o serviço: mudar de lugar ou fazer um gesto. Só a nota leva um número. */
export type Gesture = { do: "move"; turn: number; far: number } | { do: Kind; note?: number };
export type Spark = Place & { id: number };
/** Do serviço para o aparelho. */
export type News =
  /** A roda inteira, na chegada e quando duas rodas pequenas se juntam. `all` é quanta gente há em todas as fogueiras. */
  | { is: "ring"; me: number; sparks: Spark[]; heat: number; all: number }
  | { is: "come"; spark: Spark; all: number }
  | { is: "gone"; id: number; all: number }
  /** O que mudou desde o último aviso: lugares e gestos, cada um com o número de quem fez. */
  | { is: "beat"; moved: Spark[]; done: { id: number; kind: Kind; note: number }[]; heat?: number; /** Só quando mudou nas outras rodas. */ all?: number }
  /** Sem lugar, ou muito tempo sem nenhum gesto. */
  | { is: "no"; why: "full" | "idle" | "off" };

const whole = (value: unknown, low: number, high: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= low && value <= high;
const parse = (raw: string): Record<string, unknown> | null => {
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};
export function readGesture(raw: string): Gesture | null {
  if (raw.length > LARGEST_GESTURE) return null;
  const value = parse(raw);
  if (!value) return null;
  if (value.do === "move") return whole(value.turn, 0, 359) && whole(value.far, 0, 100) ? { do: "move", turn: value.turn, far: value.far } : null;
  if (value.do === "note") return whole(value.note, 0, NOTES - 1) ? { do: "note", note: value.note } : null;
  return value.do === "glow" || value.do === "blow" || value.do === "log" ? { do: value.do } : null;
}
const readSpark = (value: unknown): Spark | null => {
  const { id, turn, far } = (typeof value === "object" && value ? value : {}) as Record<string, unknown>;
  return whole(id, 1, 2 ** 31) && whole(turn, 0, 359) && whole(far, 0, 100) ? { id, turn, far } : null;
};
export function readNews(raw: string): News | null {
  const value = parse(raw);
  if (!value) return null;
  const { is, me, sparks, heat, all, spark, id, moved, done, why } = value;
  const warm = typeof heat === "number" && heat >= 0 && heat <= 1;
  if (is === "no") return why === "full" || why === "idle" || why === "off" ? { is, why } : null;
  if (is === "beat") {
    if (!Array.isArray(moved) || !Array.isArray(done) || moved.length > RING || done.length > 200) return null;
    const places = moved.map(readSpark);
    if (places.includes(null) || !done.every((one) => typeof one === "object" && one && whole(one.id, 1, 2 ** 31) && KINDS.includes(one.kind) && whole(one.note, 0, NOTES - 1))) return null;
    return { is, moved: places as Spark[], done: done as Extract<News, { is: "beat" }>["done"], ...(warm ? { heat } : {}), ...(whole(all, 0, 1e6) ? { all } : {}) };
  }
  if (!whole(all, 0, 1e6)) return null;
  if (is === "gone") return whole(id, 1, 2 ** 31) ? { is, id, all } : null;
  if (is === "come") {
    const one = readSpark(spark);
    return one && { is, spark: one, all };
  }
  if (is !== "ring" || !whole(me, 1, 2 ** 31) || !Array.isArray(sparks) || sparks.length > RING || !warm) return null;
  const list = sparks.map(readSpark);
  return list.includes(null) ? null : { is, me, sparks: list as Spark[], heat, all };
}
/** O calor de agora, a partir do que era há tantos segundos. */
export const coolOf = (heat: number, seconds: number) => EMBER + (heat - EMBER) * 0.5 ** (seconds / HALF_LIFE);
