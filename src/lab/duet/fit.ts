import { STEP } from "./score.ts";

/** Quanto antes da hora a nota precisa estar marcada, em ms. */
const SPARE = 30;
/** As esperas que ainda soam no tempo: de uma semicolcheia até um compasso inteiro. */
const WAITS = [1, 2, 4, 8, 16] as const;
/** Por quanto tempo a rede precisa se comportar antes de a espera encurtar, em ms. */
const TRUST = 9000;

/**
 * Encaixa as notas do outro aparelho na batida. Cada uma vai para o passo mais perto de
 * onde foi tocada e espera sempre a mesma conta redonda de passos. Assim o ritmo do outro
 * chega inteiro, só que um pouco depois, e nunca entre um tempo e outro.
 */
export function createFit() {
  let wait: number = WAITS[0];
  let needs: { at: number; need: number }[] = [];
  const last = new Map<number, number>();
  return {
    get wait() {
      return wait;
    },
    /** `at` é quando a pessoa tocou, e `now`, agora, os dois no relógio comum. Devolve o passo. */
    place(key: number, at: number, now: number) {
      // Uma hora sem sentido vale como agora.
      const spot = Math.round((Math.abs(at - now) < 4000 ? at : now) / STEP);
      const need = Math.max(1, Math.ceil((now + SPARE - spot * STEP) / STEP));
      needs = [...needs.filter((one) => now - one.at < TRUST), { at: now, need }];
      const worst = Math.max(...needs.map((one) => one.need));
      const enough = WAITS.find((one) => one >= worst) ?? WAITS[WAITS.length - 1];
      // Cresce na hora. Para encurtar, a rede precisa ter ficado boa por um tempo.
      if (enough > wait || needs[0].at < now - TRUST * 0.8) wait = enough;
      // Duas batidas rápidas na mesma tecla não viram uma só.
      const step = Math.max(spot + Math.max(wait, need), (last.get(key) ?? -Infinity) + 1);
      // Uma nota muito adiante não trava a tecla para sempre.
      last.set(key, step);
      return step;
    },
    clear() {
      wait = WAITS[0];
      needs = [];
      last.clear();
    },
  };
}
