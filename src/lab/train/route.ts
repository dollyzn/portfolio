/**
 * O caminho do trem. Cada trecho dura um número inteiro de compassos, para a paisagem
 * virar junto com a música. Uma semente basta para repetir a mesma viagem, e cada
 * viagem começa com outra.
 */
export const PLACES = ["fields", "forest", "village", "city", "coast", "river", "station", "tunnel", "works"] as const;
export type Place = (typeof PLACES)[number];
export type Stretch = { place: Place; from: number; bars: number; /** O que só às vezes aparece. */ rare: Rare | null };
export const RARES = ["train", "horses", "beam", "fires"] as const;
export type Rare = (typeof RARES)[number];

export const dice = (seed: number) => {
  let state = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
};
/** O que pode vir depois do quê. Túnel nunca sai em túnel, e a cidade avisa antes de chegar. */
const AFTER: Record<Place, readonly (readonly [Place, number])[]> = {
  fields: [["forest", 3], ["village", 3], ["river", 2], ["tunnel", 1], ["works", 1], ["coast", 1]],
  forest: [["fields", 2], ["tunnel", 3], ["river", 2], ["coast", 2]],
  village: [["fields", 2], ["station", 3], ["forest", 2], ["city", 1]],
  city: [["station", 3], ["river", 2], ["tunnel", 2], ["works", 2]],
  coast: [["village", 2], ["tunnel", 2], ["fields", 1], ["city", 2]],
  river: [["city", 2], ["forest", 2], ["fields", 2], ["village", 1]],
  station: [["city", 2], ["fields", 2], ["works", 1], ["tunnel", 1]],
  tunnel: [["coast", 3], ["city", 3], ["fields", 1], ["forest", 1]],
  works: [["city", 2], ["river", 1], ["fields", 2]],
};
const LONG: Record<Place, readonly number[]> = { fields: [8, 12], forest: [8, 12], village: [8], city: [12, 16], coast: [12, 16], river: [4], station: [4], tunnel: [4], works: [8] };
const RARELY: Partial<Record<Place, Rare>> = { fields: "horses", coast: "beam", forest: "fires", city: "train", village: "train" };
/** Os três primeiros lugares são combinados: em meio minuto a viagem já mostrou a que veio. */
const OPENING: readonly (readonly [Place, number])[] = [["fields", 8], ["village", 4], ["tunnel", 4]];

export function createRoute(seed: number) {
  const random = dice(seed);
  const way: Stretch[] = [];
  const extend = () => {
    const last = way[way.length - 1];
    const from = last ? last.from + last.bars : 0;
    const planned = OPENING[way.length];
    if (planned) return void way.push({ place: planned[0], from, bars: planned[1], rare: null });
    // O que passou há pouco não volta logo.
    const recent = way.slice(-3).map(({ place }) => place);
    const choices = AFTER[last.place].map(([place, weight]) => [place, recent.includes(place) ? weight * 0.15 : weight] as const);
    let ball = random() * choices.reduce((sum, [, weight]) => sum + weight, 0);
    const [place] = choices.find(([, weight]) => (ball -= weight) <= 0) ?? choices[0];
    const rare = RARELY[place];
    way.push({ place, from, bars: LONG[place][Math.floor(random() * LONG[place].length)], rare: rare && random() < 0.4 ? rare : null });
  };
  return {
    at(bar: number): Stretch {
      const wanted = Math.max(0, bar);
      while (!way.length || way[way.length - 1].from + way[way.length - 1].bars <= wanted) extend();
      return way.findLast(({ from }) => from <= wanted)!;
    },
  };
}
export type Route = ReturnType<typeof createRoute>;
