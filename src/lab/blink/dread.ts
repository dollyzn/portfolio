import type { Scene } from "./story";

/** Uma cena da versão com susto: `tell` é o texto que a descreve, e `hush` pede silêncio. */
export type Beat = Scene & { tell: string; hush?: boolean };
/**
 * Como o susto chega: ao abrir os olhos, depois de tudo parecer ter voltado ao
 * começo, ou enquanto a pessoa segura os olhos abertos achando que assim está a salvo.
 */
export const FRIGHTS = ["open", "return", "stare"] as const;
export type Fright = { beats: Beat[]; kind: (typeof FRIGHTS)[number]; /** Só para quem encara: quantos segundos até ele vir. */ wait: number };

const ROAD: readonly Beat[] = [
  { tell: "far", place: "field", near: 0.62, lit: ["right"], bird: true },
  { tell: "gone", place: "field", near: 0.62, lit: ["attic"], bird: false },
  { tell: "first", place: "field", near: 1.25, lit: ["attic"], posts: true, other: 0 },
  { tell: "closer", place: "field", near: 1.25, lit: ["attic"], posts: true, other: 1 },
  { tell: "dark", place: "field", near: 1.25, lit: [], posts: true },
  { tell: "beside", place: "field", near: 2.3, lit: ["left"], posts: true, other: 2 },
  { tell: "open", place: "field", near: 2.3, lit: ["door"], posts: true },
  { tell: "behind", place: "field", near: 4.6, lit: ["door"], other: 3 },
  { tell: "room", place: "room", lamp: true, picture: "house" },
  { tell: "seat", place: "room", lamp: true, picture: "room", out: true, cup: true, hush: true },
  { tell: "window", place: "room", lamp: true, picture: "room", out: true, cup: true, other: "window" },
  { tell: "nobody", place: "room", lamp: true, picture: "empty", out: true, cup: true, hush: true },
  { tell: "corner", place: "room", lamp: false, picture: "empty", out: true, cup: true, other: "corner", hush: true },
];
/** O começo de novo, só que sem luz e sem vento. */
const AGAIN: Beat = { tell: "again", place: "field", near: 0.62, lit: [], bird: false, hush: true };
/** As que podem faltar sem a história perder o pé. */
const LOOSE = new Set(["closer", "dark", "open", "seat", "nobody"]);
/** Em quais cenas ele pode vir: nunca antes de a pessoa saber que não está sozinha. */
const SOONEST = 5;

/** Sorteia o caminho e o momento. `last` é o susto anterior, para o próximo nunca chegar do mesmo jeito. */
export function planFright(roll: () => number, last?: Pick<Fright, "kind"> & { at: number }): Fright {
  const kinds = FRIGHTS.filter((kind) => kind !== last?.kind);
  const kind = kinds[Math.floor(roll() * kinds.length)];
  const road = ROAD.filter(({ tell }) => !LOOSE.has(tell) || roll() > 0.4);
  let size = SOONEST + Math.floor(roll() * (road.length - SOONEST + 1));
  // Duas vezes no mesmo passo daria para contar.
  if (size === last?.at) size = size > SOONEST ? size - 1 : size + 1;
  const beats = road.slice(0, size);
  if (kind === "return") beats.push(AGAIN);
  // Entre uma cena e a próxima sempre muda alguma coisa que se vê.
  return { beats, kind, wait: 4.5 + roll() * 5 };
}
/** De 0 a 1, o quanto a cena aperta. */
export const tensionAt = ({ beats }: Fright, at: number) => Math.min(1, at / Math.max(1, beats.length - 1));
