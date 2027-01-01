import { BAR, HOME, KEYS, RESTS, type Half, type Stroke } from "./score.ts";

/** Os caminhos de acordes, um por compasso. */
const ROADS = [
  [4, 2, 5, 3],
  [2, 3, 4, 4],
  [0, 3, 5, 4],
  [2, 1, 0, 3],
] as const;
type Hit = readonly [step: number, long: number, force: number];
/** Como a mão esquerda acompanha, do mais quieto ao mais animado. */
const COMPS: readonly (readonly Hit[])[] = [
  [[0, 14, 0.42]],
  [[0, 5, 0.5], [10, 5, 0.4]],
  [[0, 3, 0.52], [6, 3, 0.44], [11, 4, 0.48]],
  [[0, 2, 0.52], [3, 2, 0.42], [6, 4, 0.5], [13, 2, 0.4]],
];
/** Os ritmos da melodia. */
const TUNES: readonly (readonly number[])[] = [
  [0, 3, 6, 8],
  [2, 4, 7, 10],
  [0, 2, 3, 6, 11],
  [4, 6, 8, 11, 14],
];
/** Depois de tanto silêncio seu, em passos, ele também para. */
export const SHY = BAR * 6;

export type Cue = Stroke & { /** Em passos. */ long: number };

/**
 * O parceiro de quem está só. Nos acordes, ele segura o caminho e abre espaço quando você
 * toca muito. Na melodia, faz uma frase, repete com uma mudança e cala para você responder.
 */
export function createPartner(half: Half, random: () => number = Math.random) {
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length) % list.length];
  let road: readonly number[] = ROADS[0];
  let tune = pick(TUNES);
  let line: number[] = [];
  let recent: number[] = [];
  let heard = -Infinity;
  const fresh = () => {
    tune = pick(TUNES);
    let at = 3 + Math.floor(random() * 4);
    line = tune.map(() => (at = Math.max(0, Math.min(KEYS.high.length - 1, at + pick([-2, -1, -1, 1, 1, 2])))));
  };
  fresh();
  /** Leva a nota para a mais perto que descansa no acorde. */
  const settle = (key: number, chord: number) => {
    const fits = (one: number) => KEYS.high[one] !== undefined && RESTS[chord].includes(KEYS.high[one][0] % 12);
    return [0, 1, -1, 2, -2].map((by) => key + by).find(fits) ?? key;
  };
  return {
    /** Você tocou: é disso que ele tira quanto falar. */
    hear(step: number) {
      heard = step;
      recent = [...recent.filter((one) => one > step - BAR * 2), step];
    },
    /** O que ele toca neste passo. `chord` é o acorde que está soando. */
    play(step: number, chord = HOME): Cue[] {
      if (step - heard > SHY) return [];
      const spot = step % BAR;
      const bar = Math.floor(step / BAR);
      const busy = recent.filter((one) => one > step - BAR * 2).length / 2;
      if (half === "low") {
        if (spot === 0 && bar % 8 === 0) road = pick(ROADS);
        const level = busy > 9 ? 0 : busy > 6 ? 1 : busy > 2.5 ? 2 : 3;
        const hit = COMPS[level].find(([at]) => at === spot);
        return hit ? [{ key: road[bar % road.length], long: hit[1], force: hit[2] }] : [];
      }
      if (spot === 0 && bar % 8 === 0) fresh();
      // Frase, frase mudada, silêncio, resposta curta.
      const turn = bar % 4;
      if (turn === 2) return [];
      const at = tune.indexOf(spot);
      if (at < 0 || (turn === 3 && at > 2) || (busy > 9 && at % 2)) return [];
      const key = Math.max(0, Math.min(KEYS.high.length - 1, line[at] + (turn === 1 && at === tune.length - 1 ? 2 : turn === 3 ? -1 : 0)));
      return [{ key: spot % 4 === 0 || at === tune.length - 1 ? settle(key, chord) : key, long: at === tune.length - 1 ? 6 : 2, force: 0.4 + (spot % 4 === 0 ? 0.12 : 0) + random() * 0.06 }];
    },
  };
}
export type Partner = ReturnType<typeof createPartner>;
