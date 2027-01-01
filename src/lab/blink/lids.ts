/** Quanto a pálpebra precisa descer, acima do normal da pessoa, para contar como piscada. */
const SHUT = 0.3;
const OPEN = 0.17;
/** Ninguém pisca duas vezes em menos que isto, em ms. */
const APART = 260;

/**
 * Percebe piscadas a partir do quanto cada olho está fechado, de 0 a 1. O normal
 * muda de pessoa para pessoa, com óculos e com quem olha para baixo: por isso a
 * conta é feita sobre o olho aberto de cada um, que ela aprende sozinha.
 */
export function createLids() {
  let rest: number | null = null;
  let shut = false;
  let last = -Infinity;
  let since = 0;
  let before = 0;
  return {
    /** De 0 a 1, para desenhar o olho da tela junto com o da pessoa. */
    closed: 0,
    /** `true` no instante em que os olhos se fecham. */
    see(left: number, right: number, at: number) {
      // Piscadela de um olho só não conta: vale o que fechou menos.
      const now = Math.min(left, right);
      const seconds = Math.min(0.2, (at - before) / 1000);
      before = at;
      rest ??= Math.min(now, 0.35);
      // Aberto, aprende rápido; se parece fechado, desconfia, mas aos poucos aceita: a pessoa pode ter abaixado os olhos.
      rest += (now - rest) * (1 - Math.exp(-seconds * (now < rest ? 6 : now - rest < OPEN ? 0.8 : 0.35)));
      this.closed = Math.min(1, Math.max(0, (now - rest) / (SHUT * 1.5)));
      if (shut) {
        // Muito tempo assim não é piscada: a pessoa está olhando para baixo.
        if (now - rest < OPEN || at - since > 1500) shut = false;
        return false;
      }
      if (now - rest < SHUT || at - last < APART) return false;
      shut = true;
      since = last = at;
      return true;
    },
  };
}
