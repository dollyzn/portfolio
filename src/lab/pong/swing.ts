/** Uma leitura do sensor: o tranco sem o peso, em m/s², e o giro, em graus por segundo. */
export type Move = { push: number; turn: number; at: number };
/** Meio virar de punho já basta: ninguém precisa de força. */
const PUSH = 5.5;
const TURN = 190;
/** Uma batida só de cada vez, em segundos: o braço que volta não conta. */
const REST = 0.38;

/**
 * Acha a batida no começo do movimento, e não no auge: é ali que a pessoa sente que bateu.
 * Tremor e andar não passam, porque a conta desconta o que já vinha se mexendo.
 */
export function createSwing() {
  let calm = 0;
  let last = -Infinity;
  let armed = true;
  return ({ push, turn, at }: Move): boolean => {
    const force = Math.max(push / PUSH, turn / TURN);
    const over = force - Math.min(0.6, calm);
    calm += (Math.min(force, 1.2) - calm) * 0.06;
    if (!armed && force < 0.55 && at - last > REST) armed = true;
    if (!armed || over < 1) return false;
    armed = false;
    last = at;
    return true;
  };
}
