export type Grenade = "flash" | "smoke";

/** Meio a meio, mas a mesma nunca sai três vezes seguidas: sorteio puro repete tanto que parece quebrado. */
export function drawGrenade(last: readonly string[], chance = Math.random()): Grenade {
  const [before, latest] = last.slice(-2);
  if (latest && before === latest) return latest === "flash" ? "smoke" : "flash";
  return chance < 0.5 ? "flash" : "smoke";
}
