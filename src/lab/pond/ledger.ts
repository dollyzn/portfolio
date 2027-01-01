/**
 * De quem é cada peixe. A regra: um dono por vez, e quem entrega só esquece o peixe
 * depois que o outro confirma. O número da travessia (`hop`) sobe a cada passagem, e por
 * ele se reconhece um recado repetido ou velho.
 */
type Holder = "mine" | "leaving" | "theirs";

export function createLedger(ids: number[], owner: boolean) {
  const book = new Map(ids.map((id) => [id, { holder: (owner ? "mine" : "theirs") as Holder, hop: 0 }]));
  const held = (holder: Holder) => [...book].filter(([, entry]) => entry.holder === holder).map(([id]) => id);
  return {
    held,
    /** O peixe começou a sair. Devolve o número da travessia, ou nada se ele não é meu. */
    pass(id: number) {
      const entry = book.get(id);
      if (entry?.holder !== "mine") return null;
      entry.holder = "leaving";
      return ++entry.hop;
    },
    /** Chegou um peixe. Só é novidade se a travessia for mais nova que a última conhecida. */
    arrive(id: number, hop: number) {
      const entry = book.get(id);
      if (!entry || entry.holder === "mine" || hop <= entry.hop) return false;
      Object.assign(entry, { holder: "mine", hop });
      return true;
    },
    /** O outro confirmou: agora o peixe é dele. */
    took(id: number, hop: number) {
      const entry = book.get(id);
      if (entry?.holder !== "leaving" || entry.hop !== hop) return false;
      entry.holder = "theirs";
      return true;
    },
    /** O outro saiu de vez: todos os que não estão aqui voltam. */
    reclaim() {
      const back = [...book].filter(([, entry]) => entry.holder !== "mine").map(([id]) => id);
      for (const id of back) book.get(id)!.holder = "mine";
      return back;
    },
  };
}
