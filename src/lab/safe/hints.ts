import type { Throat } from "./throat";

export const HINTS = ["scratch", "rumble", "call"] as const;
export type Hint = (typeof HINTS)[number];

/** Espera entre um sinal e outro, em segundos, conforme os números já achados. */
const WAIT = [
  [6, 9],
  [5, 7.5],
  [3.8, 6],
] as const;
/** Depois de um clique, o silêncio que o gato respeita antes de dar sinal. */
const PAUSE = 0.9;
/** Quem gira sem parar também ouve, uma hora, por baixo dos cliques. */
const LATE = 5;

/**
 * Quem está lá dentro dá sinal de vida enquanto a pessoa procura o número. Cada pino que cai
 * traz um som novo, mais perto. Nenhum sinal depende do número certo: a pista é só o clique.
 */
export function createHints(random: () => number = Math.random) {
  const waitFor = (pins: number) => {
    const [low, high] = WAIT[Math.min(pins, WAIT.length - 1)];
    return low + random() * (high - low);
  };
  let due = 2.2;
  let calm = 0;
  let last: Hint | null = null;
  return {
    clicked: () => void (calm = 0),
    /** Um pino caiu: a resposta de dentro vem logo depois do baque. */
    fell: () => void ((due = 0), (calm = PAUSE - 1.1)),
    tick(seconds: number, pins: number): Hint | null {
      calm += seconds;
      due -= seconds;
      if (due > 0 || (calm < PAUSE && due > -LATE)) return null;
      due = waitFor(pins);
      const known = HINTS.slice(0, Math.min(pins, 2) + 1);
      // O sinal mais novo vem primeiro; depois eles se alternam.
      const newest = known[known.length - 1];
      const rest = known.filter((hint) => hint !== last);
      last = last !== newest && (last === null || random() < 0.6) ? newest : (rest[Math.floor(random() * rest.length)] ?? newest);
      return last;
    },
  };
}

export function sound(throat: Throat, hint: Hint, pins: number) {
  if (hint === "scratch") throat.scratch(0.7 + pins * 0.15);
  else if (hint === "call") throat.say(pins > 1 ? "ask" : "content", 0.9);
  else throat.purr(0.8);
}
