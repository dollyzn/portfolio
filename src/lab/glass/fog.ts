/** O vapor no vidro, em uma grade pequena. Sem desenho nenhum: serve à tela e aos testes. */
export const COLUMNS = 72;

export function createFog(rows: number) {
  const cells = new Float32Array(COLUMNS * rows);
  const bytes = new Uint8Array(COLUMNS * rows);
  return {
    rows,
    bytes,
    /** Ar quente em um ponto, de 0 a 1 na tela. `size` é o raio, na largura. */
    breathe(x: number, y: number, size: number, force: number) {
      const [cx, cy, reach] = [x * COLUMNS, y * rows, size * COLUMNS];
      for (let row = Math.max(0, Math.floor(cy - reach)); row <= Math.min(rows - 1, cy + reach); row++)
        for (let column = Math.max(0, Math.floor(cx - reach)); column <= Math.min(COLUMNS - 1, cx + reach); column++) {
          const near = 1 - Math.hypot(column + 0.5 - cx, row + 0.5 - cy) / reach;
          if (near <= 0) continue;
          const at = row * COLUMNS + column;
          // No meio do sopro embaça mais, e o vidro tem um limite.
          cells[at] = Math.min(1, cells[at] + near * (2 - near) * force);
        }
    },
    fill(value: number) {
      cells.fill(value);
    },
    /** Seca aos poucos, das beiradas para dentro. `half` é em quantos segundos cai à metade. */
    step(seconds: number, half: number) {
      const keep = 0.5 ** (seconds / half);
      for (let at = 0; at < cells.length; at++) {
        const value = cells[at];
        if (!value) continue;
        // O que está ralo some mais rápido: a mancha encolhe em vez de só desbotar.
        cells[at] = value < 0.01 ? 0 : value * keep - seconds * 0.012 * (1 - value);
      }
      for (let at = 0; at < cells.length; at++) bytes[at] = Math.max(0, cells[at]) * 255;
    },
    at: (x: number, y: number) => cells[Math.min(rows - 1, Math.max(0, Math.floor(y * rows))) * COLUMNS + Math.min(COLUMNS - 1, Math.max(0, Math.floor(x * COLUMNS)))],
  };
}
export type Fog = ReturnType<typeof createFog>;
