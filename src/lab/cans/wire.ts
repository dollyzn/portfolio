/** O fio: quanto está esticado, e o que passa por ele. Os tempos são em segundos. */
import { LEVELS } from "./voice.ts";

/** Quanto uma onda leva de uma lata à outra. */
export const TRAVEL = 1.1;
/** Onde a lata descansa antes de alguém puxar. */
export const REST = 0.3;
/** O papagaio segura a lata dele com essa força. */
export const PERCH = 0.5;

const clamp = (value: number) => Math.max(0, Math.min(1, value));
/** Os dois puxam: um sozinho deixa o fio quase esticado, e os dois juntos, esticado. */
export const tautOf = (mine: number, theirs: number) => clamp((mine + theirs) * 0.62);
/** Frouxo, o fio só leva o grave, e baixo. Esticado, leva a voz inteira. */
export const clarityOf = (taut: number) => ({ cutoff: 430 * (7600 / 430) ** (clamp(taut) ** 1.1), volume: 0.5 + 0.5 * clamp(taut) });

export type End = "near" | "far";
export type Wave = { from: End; /** Quando sai da lata. */ at: number; long: number; level(seconds: number): number; kind: "voice" | "knock" };

/** O volume da fala em qualquer instante dela. `pace` apressa a passagem. */
export function voiceWave(from: End, at: number, levels: readonly number[], pace = 1): Wave {
  return {
    from,
    at,
    long: levels.length / LEVELS / pace,
    kind: "voice",
    level(seconds) {
      const place = seconds * pace * LEVELS;
      const left = Math.floor(place);
      if (left < 0 || left >= levels.length) return 0;
      return levels[left] + ((levels[left + 1] ?? 0) - levels[left]) * (place - left);
    },
  };
}
export const knockWave = (from: End, at: number, force = 1): Wave => ({ from, at, long: 0.22, kind: "knock", level: (seconds) => (seconds < 0 || seconds > 0.22 ? 0 : force * Math.sin((seconds / 0.22) * Math.PI)) });

/**
 * O tamanho da onda em um ponto do fio, com `along` indo de 0, na minha lata, a 1, na
 * outra. Frouxo, o fio come a onda pelo caminho, mas ela nunca some de vez.
 */
export function swingAt(wave: Wave, along: number, now: number, taut: number) {
  const gone = wave.from === "near" ? along : 1 - along;
  return wave.level(now - wave.at - gone * TRAVEL) * (1 - gone * 0.62 * (1 - clamp(taut)));
}
export const arrives = (wave: Wave) => wave.at + TRAVEL;
export const isOver = (wave: Wave, now: number) => now > wave.at + TRAVEL + wave.long + 0.1;

/** As batidas de quem está sozinho: depois de uma pausa, o papagaio devolve o mesmo ritmo. */
export function createRhythm(pause = 0.85, most = 12) {
  let knocks: number[] = [];
  return {
    add: (now: number) => void (knocks.length < most && knocks.push(now)),
    /** As batidas da resposta, contadas a partir de zero, ou vazio se ainda não é hora. */
    answer(now: number): number[] | null {
      if (!knocks.length || now - knocks[knocks.length - 1] < pause) return null;
      const told = knocks.map((at) => at - knocks[0]);
      knocks = [];
      // Uma batida só volta em dobro: ele quer conversa.
      return told.length === 1 ? [0, 0.2] : told;
    },
    clear: () => void (knocks = []),
  };
}
