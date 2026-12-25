/** As festas de fim de ano: o que só aparece por poucos dias. */
export type Season = "natal" | "ano-novo";

/** De 1 a 27 de dezembro é Natal; de 28 de dezembro a 6 de janeiro, Ano-Novo. No relógio de quem visita. */
export function seasonAt(date: Date): Season | null {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 11) return day <= 27 ? "natal" : "ano-novo";
  return month === 0 && day <= 6 ? "ano-novo" : null;
}

const listeners = new Set<() => void>();
let chosen: Season | null = null;
let party = 0;

export const subscribeSeason = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** A época de hoje, ou a que a pessoa pediu no console. Fora das festas, não há o que escolher. */
export const readSeason = () => {
  const today = seasonAt(new Date());
  return today && (chosen ?? today);
};
/** Quantas vezes alguém comemorou nesta visita. */
export const readParty = () => party;

export function celebrate(season: Season) {
  if (!seasonAt(new Date())) return false;
  chosen = season;
  party++;
  listeners.forEach((listener) => listener());
  return true;
}
