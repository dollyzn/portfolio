/** Uma leitura do sensor: o tranco sem o peso, em m/s², e o giro, em graus por segundo. */
export type Move = { push: number; turn: number; at: number };
/** Meio virar de punho já basta: ninguém precisa de força. */
const PUSH = 5;
const TURN = 165;
/** Com a bola chegando, um gesto leve já é uma batida. Longe dela, o mesmo gesto é só se ajeitar. */
const NEAR = 0.68;
/** Uma batida só de cada vez, em segundos: o braço que volta não conta. */
const REST = 0.38;
/** O que não valeu como batida, como armar o braço, não pode calar a batida que vem logo depois. */
const AGAIN = 0.24;
/** A vibração do aviso sacode o próprio sensor. Enquanto ela dura, só o giro conta. */
const SHAKE = 0.1;

type Options = {
  /** A bola está ao alcance agora? */
  near?: () => boolean;
  /** Quando o aparelho vibrou pela última vez. */
  shaken?: () => number;
  /** Devolve se o movimento valeu alguma coisa no jogo. */
  onSwing?: (at: number) => boolean;
};
/**
 * Acha a batida no começo do movimento, e não no auge: é ali que a pessoa sente que bateu.
 * Tremor e andar não passam, porque a conta desconta o que já vinha se mexendo.
 */
export function createSwing({ near = () => false, shaken = () => -Infinity, onSwing = () => true }: Options = {}) {
  let calm = 0;
  let free = -Infinity;
  let armed = true;
  return ({ push, turn, at }: Move): boolean => {
    const force = Math.max(at - shaken() < SHAKE ? 0 : push / PUSH, turn / TURN);
    const over = force - Math.min(0.6, calm);
    calm += (Math.min(force, 1.2) - calm) * 0.06;
    if (!armed && force < 0.6 && at > free) armed = true;
    if (!armed || at <= free || over < (near() ? NEAR : 1)) return false;
    // Um gesto que não valeu deixa a raquete pronta, mesmo que o braço ainda não tenha parado.
    armed = !onSwing(at);
    free = at + (armed ? AGAIN : REST);
    return !armed;
  };
}
