/** Doze colunas por fileira. Com tudo à mostra, os destaques inteiros quebram o passo. */
const PATTERN = [[7, 5], [4, 4, 4], [12], [5, 7], [4, 4, 4], [12], [7, 5], [5, 7]];
const FEW: Record<number, number[]> = { 1: [12], 2: [7, 5], 3: [7, 5, 12], 4: [7, 5, 5, 7], 5: [7, 5, 4, 4, 4], 6: [7, 5, 12, 4, 4, 4] };

/** Quanto cada cartão ocupa, sem deixar buraco na última fileira. */
export function spansOf(count: number): number[] {
  if (FEW[count]) return FEW[count];
  const spans: number[] = [];
  for (let row = 0; spans.length < count; row++) {
    const next = PATTERN[row % PATTERN.length];
    const left = count - spans.length;
    spans.push(...(next.length <= left ? next : FEW[left]));
  }
  return spans;
}
