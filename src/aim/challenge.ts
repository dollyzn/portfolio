/** O desafio do dia: a mesma sequência de alvos para todo mundo, e o link para chamar alguém. Sem DOM, para dar para testar. */
export type Dare = { day: string; time: number | null };

const two = (value: number) => String(value).padStart(2, "0");
export const dayOf = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** O dia vira um número, e o número vira um sorteio que se repete igual em qualquer máquina. */
export function dice(day: string) {
  let state = 2166136261;
  for (const letter of day) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const isDay = (text: string) => {
  const [, year, month, day] = /^(20\d\d)-(\d\d)-(\d\d)$/.exec(text)?.map(Number) ?? [];
  return year !== undefined && dayOf(new Date(year, month - 1, day)) === text;
};

export const dareQuery = ({ day, time }: Dare) => `?desafio=${day}${time === null ? "" : `&tempo=${Math.round(time)}`}`;

/** O endereço pode ter sido editado: o que não fizer sentido é ignorado. */
export function parseDare(query: string): Dare | null {
  const params = new URLSearchParams(query);
  const day = params.get("desafio") ?? "";
  if (!isDay(day)) return null;
  const time = Number(params.get("tempo"));
  return { day, time: Number.isInteger(time) && time >= 100 && time <= 9999 ? time : null };
}
