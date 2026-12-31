import type { Said } from "./mood";

/**
 * A voz do gato é gravada: onze miados do mesmo gato e um ronronar, em domínio público
 * (`public/lab/gato/LICENCA.txt`). Passos, unhas e bufo são ruído moldado aqui.
 * Onde cada som começa e quanto dura, em segundos.
 */
export const TAPE = {
  beg: [0.06, 1.58],
  plea: [1.76, 1.6],
  plain: [3.48, 1.35],
  long: [4.95, 1.39],
  ask: [6.46, 0.98],
  call: [7.56, 0.93],
  chirp: [8.61, 1.28],
  trill: [10.01, 0.94],
  short: [11.07, 0.88],
  mew: [12.07, 0.92],
  tiny: [13.11, 0.98],
  purr: [14.21, 6.13],
} as const;
export type Take = Exclude<keyof typeof TAPE, "purr">;

type Voice = { takes: readonly Take[]; rate: readonly [number, number]; loud: number };
export const VOICES: Record<Extract<Said, "ask" | "content" | "grumble" | "yawn">, Voice> = {
  ask: { takes: ["beg", "plea", "plain", "ask", "call"], rate: [0.95, 1.05], loud: 1.05 },
  content: { takes: ["chirp", "trill", "short", "mew", "tiny"], rate: [0.97, 1.1], loud: 0.75 },
  grumble: { takes: ["long", "ask", "plain", "short"], rate: [0.76, 0.86], loud: 0.85 },
  yawn: { takes: ["long", "plea", "tiny"], rate: [0.7, 0.78], loud: 0.45 },
};

/** Escolhe sem repetir nenhuma das últimas tomadas. */
export function createPicker(random: () => number = Math.random, memory = 3) {
  let recent: Take[] = [];
  return (takes: readonly Take[]) => {
    const fresh = takes.filter((take) => !recent.includes(take));
    const pool = fresh.length ? fresh : takes.filter((take) => take !== recent[recent.length - 1]);
    const take = pool[Math.floor(random() * pool.length)];
    recent = [...recent, take].slice(-memory);
    return take;
  };
}

/** Atrás da porta: quantos pinos caíram diz quanto do som atravessa o aço. */
export const DOOR = [
  { cut: 620, gain: 0.75 },
  { cut: 1000, gain: 0.95 },
  { cut: 1800, gain: 1.15 },
] as const;
