/** Desenha uma amostra inteira, do primeiro ao último instante. */
export type Recipe = (rate: number) => Float32Array | [Float32Array, Float32Array];

/**
 * Prepara sons de uma batida só, feitos por contas, sem prender a tela: depois de cada
 * um, quem desenha ganha a vez.
 */
export async function createBank<Key extends string>(recipes: Record<Key, Recipe>, { rate = 32000, onPart, live = () => true }: { rate?: number; onPart?(part: number): void; live?(): boolean } = {}) {
  const ready = {} as Record<Key, AudioBuffer>;
  const names = Object.keys(recipes) as Key[];
  let rested = performance.now();
  for (const [index, name] of names.entries()) {
    const made = recipes[name](rate);
    const sides = Array.isArray(made) ? made : [made];
    const buffer = new AudioBuffer({ numberOfChannels: sides.length, length: sides[0].length, sampleRate: rate });
    sides.forEach((side, at) => buffer.copyToChannel(side as Float32Array<ArrayBuffer>, at));
    ready[name] = buffer;
    onPart?.((index + 1) / names.length);
    if (performance.now() - rested < 12) continue;
    await new Promise((done) => setTimeout(done));
    rested = performance.now();
    if (!live()) break;
  }
  return ready;
}
