export type Seed = { x: number; y: number; z: number };

/** Pontos bem distribuídos em uma bola, na espiral do girassol. */
export const seedsOf = (count: number): Seed[] =>
  Array.from({ length: count }, (_, at) => {
    const y = 1 - ((at + 0.5) / count) * 2;
    const ring = Math.sqrt(1 - y * y);
    const turn = at * Math.PI * (3 - Math.sqrt(5));
    return { x: Math.cos(turn) * ring, y, z: Math.sin(turn) * ring };
  });

/** Quanto leva, em segundos, para a planta dar sementes outra vez. */
export const RIPE = 5.5;

const ease = (value: number) => {
  const at = Math.min(1, Math.max(0, value));
  return at * at * (3 - 2 * at);
};

/** Em que ponto está a flor `seconds` depois da última semente: botão, pétalas e bola, cada um de 0 a 1. */
export function headOf(seconds: number) {
  const at = seconds / RIPE;
  return {
    bud: ease(at / 0.16) * (1 - ease((at - 0.2) / 0.16)),
    petals: ease((at - 0.18) / 0.2) * (1 - ease((at - 0.56) / 0.16)),
    puff: ease((at - 0.68) / 0.32),
  };
}
