/** O teto de verdade: até 0,7 passa igual, e daí em diante a onda se curva sem nunca chegar a 1. */
export const ceiling = (value: number) => {
  const size = Math.abs(value);
  return size <= 0.7 ? value : Math.sign(value) * (0.7 + 0.27 * Math.tanh((size - 0.7) / 0.27));
};
