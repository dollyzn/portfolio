import { createEar, type Heard } from "./ear.ts";
import { compose, lengthOf, render } from "./song.ts";
import { fit, type Word } from "./words.ts";

const RATE = 16_000;

/**
 * O ouvido do grilo virtual é o mesmo do de verdade: ele escuta o canto, com o barulho do
 * campo por cima, e só sabe o que conseguiu entender. Com `gust`, um vento cobre quase todo o recado.
 */
export function createPal(roll: () => number = Math.random) {
  let last: Heard | null = null;
  const ear = createEar(RATE, (heard) => {
    // Um barulho depois do canto não apaga o que já foi entendido.
    if (heard.kind !== "call" && last?.kind !== "said") last = heard;
  });
  return {
    async hear(body: readonly number[], gust: boolean): Promise<Heard> {
      last = null;
      const notes = compose(body);
      const song = render(notes, RATE);
      const all = new Float32Array(Math.ceil((lengthOf(notes.length) + 2.9) * RATE));
      const wind = gust ? [0.6 + lengthOf(8) + 0.2, 0.6 + lengthOf(notes.length) - 0.1].map((second) => Math.round(second * RATE)) : [0, 0];
      for (let at = 0; at < all.length; at++) all[at] = (roll() - 0.5) * (at > wind[0] && at < wind[1] ? 9 : 0.03);
      song.forEach((value, at) => (all[at + Math.round(0.6 * RATE)] += value * (at + 0.6 * RATE > wind[0] && at + 0.6 * RATE < wind[1] ? 0.04 : 0.4)));
      for (let at = 0; at < all.length; at += 4096) {
        ear.feed(all.subarray(at, at + 4096));
        // Quem está na tela vem antes: o ouvido trabalha entre um quadro e outro.
        if (at % 16384 === 0) await new Promise((done) => setTimeout(done));
      }
      return last ?? { kind: "lost", clear: false };
    },
  };
}

/** O que o grilo virtual responde. Uma fala pronta ou umas poucas letras, na língua da página. */
export function replyTo(word: Word, words: { here: string; grass: string; wait: string; hm: string }, count: number): Word {
  if (word.kind === "text") return { kind: "text", text: count % 2 ? fit(`${word.text}?`) : words.hm };
  if (word.kind !== "ready") return { kind: "ready", which: "hi" };
  const { which } = word;
  if (which === "where") return { kind: "text", text: words.here };
  if (which === "come") return { kind: "ready", which: "going" };
  if (which === "hungry") return { kind: "text", text: words.grass };
  if (which === "going") return { kind: "text", text: words.wait };
  return { kind: "ready", which };
}
