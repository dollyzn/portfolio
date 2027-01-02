import type { ExperimentId } from "./experiments";

/**
 * A visita de três minutos, para quem tem pouco tempo: cinco que começam sem pedir nada e mostram
 * coisas diferentes. Som e desenho, câmera com alternativa, física, mundo em 3D e vários aparelhos.
 */
export const TOUR = ["vinyl", "shadows", "domino", "train", "fireflies"] as const satisfies readonly ExperimentId[];
/** O que vem no endereço enquanto a visita dura: assim dá para mandar o link dela para alguém. */
export const VISIT = "visita";
const ears = new Set<() => void>();
export const visit = {
  read: () => new URLSearchParams(location.search).has(VISIT),
  subscribe(ear: () => void) {
    ears.add(ear);
    return () => void ears.delete(ear);
  },
  /** Sai da visita e fica no experimento, sem recomeçar o que está acontecendo nele. */
  leave() {
    history.replaceState(null, "", location.pathname);
    ears.forEach((ear) => ear());
  },
};

export type Stop = (typeof TOUR)[number];
export const stopOf = (id: ExperimentId) => (TOUR as readonly ExperimentId[]).indexOf(id);
