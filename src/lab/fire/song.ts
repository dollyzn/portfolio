/**
 * O piano da roda. Cada faísca é uma voz com poucas notas e uma volta de tamanho próprio:
 * as voltas não batem, e por isso a música nunca repete igual. Com uma pessoa ela quase respira;
 * com dez, vira uma conversa.
 */
export const BPM = 58;
/** Mi bemol maior sem as notas que brigam: qualquer par soa bem. */
const SCALE = [0, 2, 4, 7, 9];
const ROOT = 51;
/** Oito compassos: a mão esquerda, em semitons a partir da raiz. */
export const BASS = [0, 0, -3, -3, 5, 5, -5, -5] as const;
export type Part = { /** O tamanho da volta, em semicolcheias. */ loop: number; notes: readonly { at: number; note: number }[] };

const mixed = (id: number) => {
  let value = (id ^ (id >>> 15)) >>> 0;
  return () => (value = (value * 48271 + 11) % 2147483647) / 2147483647;
};
/** As voltas não têm divisor em comum com o compasso nem entre si. */
const LOOPS = [22, 26, 34, 38, 46, 28, 20];
export function partOf(id: number): Part {
  const next = mixed(id);
  const loop = LOOPS[Math.floor(next() * LOOPS.length)];
  const high = Math.floor(next() * 3);
  const first = Math.floor(next() * SCALE.length);
  const count = 2 + Math.floor(next() * 2);
  const from = Math.floor(next() * 10);
  return {
    loop,
    notes: Array.from({ length: count }, (_, at) => {
      const step = first + Math.floor(next() * 4) * (at ? 1 : 0);
      const note = ROOT + 12 * (high + Math.floor(step / SCALE.length)) + SCALE[step % SCALE.length];
      // Agudo demais deixa de ser calmo.
      return { at: (from + at * (2 + Math.floor(next() * 3)) * 2) % loop, note: note > 84 ? note - 12 : note };
    }),
  };
}
/** A nota que a pessoa toca, de 0 a 9: duas oitavas da mesma escala. */
export const noteOf = (at: number) => ROOT + 12 + 12 * Math.floor(at / SCALE.length) + SCALE[at % SCALE.length];
/** O que soa neste passo, para quem está na roda. `near` é o quanto cada um está perto do fogo, de 0 a 1. */
export function stepOf(step: number, sparks: readonly { id: number; near: number }[]) {
  const out: { id: number; note: number; force: number }[] = [];
  for (const { id, near } of sparks) {
    const { loop, notes } = partOf(id);
    for (const { at, note } of notes) if (step % loop === at) out.push({ id, note, force: (0.2 + near * 0.26) / Math.sqrt(1 + sparks.length * 0.12) });
  }
  return out;
}
export const bassOf = (step: number) => (step % 16 === 0 ? ROOT - 12 + BASS[(step / 16) % BASS.length] : null);
