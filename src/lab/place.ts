import type { ExperimentId } from "./experiments.ts";

/** O último experimento aberto, para a galeria voltar com ele na tela. Vale uma vez: quem chega pela home começa do alto. */
let last: ExperimentId | null = null;
export const place = {
  leave: (id: ExperimentId) => void (last = id),
  read: () => last,
  clear: () => void (last = null),
};

/** Quanto rolar para um cartão ficar no meio da tela, ou com o topo à mostra quando ele é maior do que ela. */
export function scrollFor(card: { top: number; height: number }, view: { top: number; height: number }, scrolled: number) {
  const spare = Math.max(16, (view.height - card.height) / 2);
  return Math.max(0, scrolled + card.top - view.top - spare);
}
