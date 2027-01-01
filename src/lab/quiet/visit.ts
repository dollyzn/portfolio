/** Quem aparece, quando, e o que o movimento faz com tudo isso. Só contas. */
export const BEASTS = ["butterflies", "frog", "kiskadee", "capybara", "heron", "caiman", "pups", "toucan", "anteater", "fireflies", "jaguar"] as const;
export type BeastId = (typeof BEASTS)[number];

/** Quantos segundos de sossego cada um espera. Quanto mais raro, mais tarde. */
export const SHY: Record<BeastId, number> = { butterflies: 1.5, frog: 5, kiskadee: 10, capybara: 18, heron: 28, caiman: 39, pups: 51, toucan: 65, anteater: 80, fireflies: 98, jaguar: 120 };
/** Quanto leva para chegar e para fugir, em segundos. */
const COME: Record<BeastId, number> = { butterflies: 2.5, frog: 0.5, kiskadee: 1.6, capybara: 5, heron: 4.5, caiman: 6, pups: 6, toucan: 2, anteater: 16, fireflies: 5, jaguar: 7 };
const FLEE = 0.75;
/** Depois do susto, quanto o movimento ainda é perdoado: a mão que para não assusta duas vezes. */
export const CALM = 0.9;
/** Tremida da mesa ou do sensor não é movimento, em pixels. */
export const TREMOR = 4;

export type Here = { id: BeastId; /** De 0, escondido, a 1, no lugar. */ part: number; /** Está indo embora. */ away: boolean; /** Há quanto tempo chegou, em segundos. */ since: number };

export function createVisit() {
  let patience = 0;
  let best = 0;
  let rest = 0;
  const here = new Map<BeastId, Here>();
  return {
    /** Passou um instante sem ninguém mexer. Devolve quem acabou de aparecer. */
    step(seconds: number): BeastId[] {
      for (const one of here.values()) {
        if (one.away) {
          one.part -= seconds / FLEE;
          if (one.part <= 0) here.delete(one.id);
        } else {
          one.part = Math.min(1, one.part + seconds / COME[one.id]);
          one.since += seconds;
        }
      }
      if (rest > 0) {
        rest -= seconds;
        return [];
      }
      patience += seconds;
      best = Math.max(best, patience);
      // Quem ainda está fugindo termina de fugir antes de voltar.
      const come = BEASTS.filter((id) => patience >= SHY[id] && !here.has(id));
      for (const id of come) here.set(id, { id, part: 0, away: false, since: 0 });
      return come;
    },
    /** Alguém se mexeu. Devolve quem fugiu agora. */
    scare(): BeastId[] {
      const gone = [...here.values()].filter(({ away }) => !away);
      for (const one of gone) one.away = true;
      patience = 0;
      rest = CALM;
      return gone.map(({ id }) => id);
    },
    get here() {
      return [...here.values()];
    },
    get patience() {
      return patience;
    },
    get best() {
      return best;
    },
    /** Quem vem a seguir, e quanto falta dele, de 0 a 1. */
    get next() {
      const at = BEASTS.findIndex((id) => patience < SHY[id]);
      if (at < 0) return null;
      const from = at ? SHY[BEASTS[at - 1]] : 0;
      return { at, part: (patience - from) / (SHY[BEASTS[at]] - from) };
    },
  };
}
export type Visit = ReturnType<typeof createVisit>;

/** As tintas da gravura: no começo só a preta, e cada uma entra no seu tempo. De 0 a 1. */
export const INKS = { leaf: [2, 16], water: [14, 34], sun: [34, 62], night: [92, 120] } as const;
export const inkAt = (name: keyof typeof INKS, patience: number) => {
  const [from, to] = INKS[name];
  const part = Math.min(1, Math.max(0, (patience - from) / (to - from)));
  return part * part * (3 - 2 * part);
};
