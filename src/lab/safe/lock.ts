/** Quantas marcas tem o botão, e quantos números tem o segredo. */
export const NOTCHES = 60;
export const PINS = 3;
/** Parado em cima do número por este tempo, em segundos, o pino cai. */
const DWELL = 0.42;
/** Acima disto, em marcas por segundo, os cliques se misturam e não contam nada. */
const FAST = 45;
/** O ritmo é o dos últimos instantes, em segundos: um empurrão só não é pressa. */
const WINDOW = 0.16;
/** Onde o segredo começa, em marcas a partir do zero: longe o bastante para o som crescer antes. */
const NEAR = 13;

export type Click = { notch: number; /** De 0 a 1: perto do número certo o clique é mais fundo. */ force: number };

const wrap = (value: number) => ((value % NOTCHES) + NOTCHES) % NOTCHES;
export const distance = (a: number, b: number) => {
  const gap = Math.abs(wrap(a) - wrap(b));
  return Math.min(gap, NOTCHES - gap);
};
/** Cada marca tem um tantinho de folga própria: aço nenhum é perfeito. */
const grit = (notch: number) => (Math.sin(notch * 12.9898) * 43758.5453) % 1;
export const forceAt = (notch: number, target: number) => {
  const away = distance(notch, target);
  return away === 0 ? 1 : Math.min(0.86, 0.1 + 0.78 / (1 + (away / 2.6) ** 2) + Math.abs(grit(notch)) * 0.07);
};

export function createLock(random: () => number = Math.random) {
  const code: number[] = [NEAR];
  while (code.length < PINS) {
    let next = Math.floor(random() * NOTCHES);
    // Perto demais de outro, anda até achar lugar.
    while (distance(next, 0) <= 2 || code.some((other) => distance(other, next) < 11)) next = wrap(next + 1);
    code.push(next);
  }
  let position = 0;
  let pace = 0;
  let still = 0;
  let fallen = 0;
  let moved = false;
  return {
    code,
    get position() {
      return position;
    },
    get fallen() {
      return fallen;
    },
    get open() {
      return fallen === PINS;
    },
    /** Gira por tantas marcas e devolve os cliques do caminho. */
    turn(by: number): Click[] {
      if (fallen === PINS || !by) return [];
      const from = position;
      position += by;
      pace += Math.abs(by) / WINDOW;
      const clicks: Click[] = [];
      const step = Math.sign(by);
      // Um clique por marca cruzada, na ordem.
      for (let notch = step > 0 ? Math.floor(from + 0.5) + 1 : Math.ceil(from - 0.5) - 1; step > 0 ? notch <= Math.floor(position + 0.5) : notch >= Math.ceil(position - 0.5); notch += step)
        clicks.push({ notch: wrap(notch), force: pace > FAST ? 0.12 : forceAt(notch, code[fallen]) });
      // O tremor da mão não conta como giro: só trocar de marca recomeça a espera.
      if (clicks.length) [still, moved] = [0, true];
      return clicks.slice(-6);
    },
    /** Chamar a cada quadro. Verdadeiro no instante em que um pino cai. */
    tick(seconds: number) {
      pace *= Math.exp(-seconds / WINDOW);
      if (fallen === PINS || !moved || wrap(Math.round(position)) !== code[fallen]) return false;
      still += seconds;
      if (still < DWELL) return false;
      fallen++;
      [still, moved] = [0, false];
      return true;
    },
  };
}
export type Lock = ReturnType<typeof createLock>;
