import { createClock } from "./clock.ts";

/** Um passo é uma semicolcheia: quatro por tempo, dezesseis por compasso. */
export const BAR = 16;
export const stepSeconds = (bpm: number) => 15 / bpm;

type Options = {
  bpm: number;
  /** De 0 a 0,5: quanto as semicolcheias ímpares atrasam. É o que tira a batida da régua. */
  swing?: number;
  /** Chamado com antecedência, uma vez por passo, com a hora exata de cada um. */
  onStep(step: number, at: number): void;
};

/** A régua, sem relógio nenhum dentro: serve para o som e para os testes. */
export function createGrid(start: number, bpm: number, swing = 0) {
  let [origin, first, pace] = [start, 0, stepSeconds(bpm)];
  return {
    get bpm() {
      return 15 / pace;
    },
    /** A hora do passo, já com o balanço. */
    at: (step: number) => origin + (step - first) * pace + (step % 2 ? swing * pace : 0),
    /** Em que passo a música está nesta hora, com fração. */
    stepAt: (time: number) => first + (time - origin) / pace,
    /** Muda o andamento a partir de um passo, sem mexer no que já foi marcado. */
    turn(step: number, to: number) {
      origin += (step - first) * pace;
      [first, pace] = [step, stepSeconds(to)];
    },
  };
}

/** O compasso de quem toca música: marca cada passo no relógio da placa, fora do desenho. */
export function createTransport(audio: AudioContext, { bpm, swing, onStep }: Options) {
  const grid = createGrid(audio.currentTime + 0.12, bpm, swing);
  let next = 0;
  const clock = createClock(audio, (until, now) => {
    while (grid.at(next) < until) {
      // Depois de um engasgo longo, o que já passou não toca atropelado.
      if (grid.at(next) > now - 0.03) onStep(next, grid.at(next));
      next++;
    }
  });
  return {
    /** O passo que se ouve agora, contando o caminho até a caixa. */
    get heard() {
      return grid.stepAt(audio.currentTime - (audio.outputLatency || audio.baseLatency || 0));
    },
    get next() {
      return next;
    },
    get bpm() {
      return grid.bpm;
    },
    set bpm(to: number) {
      grid.turn(next, to);
    },
    at: grid.at,
    stop: clock.stop,
  };
}
export type Transport = ReturnType<typeof createTransport>;
