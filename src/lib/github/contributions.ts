/** Um ano de contribuições: um dígito de nível (0 a 4) e uma contagem por dia, em ordem. */
export type Contributions = { start: string; levels: string; counts: number[] };

const attribute = (tag: string, name: string) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];

/**
 * Lê o calendário público do perfil (o mesmo HTML que o GitHub mostra a
 * qualquer visitante), então não precisa de token. Devolve null se o formato mudar.
 */
export function parseContributions(html: string): Contributions | null {
  const counts = new Map<string, number>();
  for (const [, tag, text] of html.matchAll(/<tool-tip([^>]*)>([^<]*)<\/tool-tip>/g)) {
    const day = attribute(tag, "for");
    if (day) counts.set(day, Number(text.match(/^\s*([\d,]+) contribution/)?.[1].replaceAll(",", "") ?? 0));
  }
  const days = [...html.matchAll(/<td([^>]*data-date=[^>]*)>/g)]
    .map(([, tag]) => ({ date: attribute(tag, "data-date") ?? "", level: attribute(tag, "data-level") ?? "0", id: attribute(tag, "id") ?? "" }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 300 || counts.size < days.length || days.some((day) => !/^[0-4]$/.test(day.level))) return null;
  return {
    start: days[0].date,
    levels: days.map((day) => day.level).join(""),
    counts: days.map((day) => counts.get(day.id) ?? 0),
  };
}
