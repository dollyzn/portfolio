import { check } from "./code.ts";

/** As falas prontas: viaja só o número, e cada grilo fala na língua de quem está com ele. */
export const READY = ["hi", "where", "come", "hungry", "love", "shh", "going", "night"] as const;
export type Ready = (typeof READY)[number];

/** Sessenta e quatro sinais, seis bits cada. O primeiro é o fim. */
const LETTERS = "\0 abcdefghijklmnopqrstuvwxyz0123456789áàâãéêíóôõúç.,!?-:()'\"/+♥";
/** O máximo de letras em uma mensagem escrita. */
export const MOST = 14;

export type Word =
  | { kind: "ready"; which: Ready }
  | { kind: "text"; text: string }
  /** Não entendi, canta de novo. */
  | { kind: "ask" }
  /** Entendi. `of` é a marca da mensagem entendida. */
  | { kind: "got"; of: number };
const KINDS = ["ready", "text", "ask", "got"] as const;

/** Só o que cabe no alfabeto do grilo: o resto some, e maiúscula vira minúscula. */
export const fit = (text: string) =>
  [...text.normalize("NFC").toLocaleLowerCase("pt-BR").replaceAll("❤", "♥").replaceAll("’", "'").replaceAll("…", "...")]
    .filter((one) => one !== "\0" && LETTERS.includes(one))
    .slice(0, MOST)
    .join("");

/** `who` é o grilo que canta, de 0 a 7, e `turn` muda a cada mensagem nova. */
export function write(word: Word, who: number, turn: number): number[] {
  const head = (KINDS.indexOf(word.kind) << 6) | ((who & 7) << 3) | (turn & 7);
  if (word.kind === "ready") return [head, READY.indexOf(word.which)];
  if (word.kind === "got") return [head, word.of];
  if (word.kind === "ask") return [head, 0];
  const bits = [...fit(word.text)].flatMap((one) => [5, 4, 3, 2, 1, 0].map((bit) => (LETTERS.indexOf(one) >> bit) & 1));
  const bytes = Array.from({ length: Math.ceil(bits.length / 8) }, (_, at) => bits.slice(at * 8, at * 8 + 8).reduce((sum, bit, place) => sum | (bit << (7 - place)), 0));
  // Um texto curtinho não pode ter o tamanho de uma fala pronta.
  return [head, ...bytes, ...new Array<number>(Math.max(0, 2 - bytes.length)).fill(0)];
}

export function read(body: readonly number[]): { word: Word; who: number; turn: number } | null {
  const [head, ...rest] = body;
  const kind = KINDS[head >> 6];
  const from = { who: (head >> 3) & 7, turn: head & 7 };
  if (kind === "ready") return READY[rest[0]] ? { word: { kind, which: READY[rest[0]] }, ...from } : null;
  if (kind === "got") return { word: { kind, of: rest[0] }, ...from };
  if (kind === "ask") return { word: { kind }, ...from };
  const bits = rest.flatMap((one) => [7, 6, 5, 4, 3, 2, 1, 0].map((bit) => (one >> bit) & 1));
  let text = "";
  for (let at = 0; at + 6 <= bits.length; at += 6) {
    const place = bits.slice(at, at + 6).reduce((sum, bit) => sum * 2 + bit, 0);
    if (!place) break;
    text += LETTERS[place];
  }
  return text ? { word: { kind, text }, ...from } : null;
}

/** A marca de uma mensagem, para quem cantou saber que foi aquela que o outro entendeu. */
export const markOf = (body: readonly number[]) => {
  let last = body.length;
  while (last > 2 && !body[last - 1]) last--;
  return check(body.slice(0, last)) & 255;
};
