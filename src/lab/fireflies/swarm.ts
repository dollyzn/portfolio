/** Um passo é uma semicolcheia a 120 batidas por minuto. Tudo aqui conta na hora comum da roda, em ms. */
export const STEP = 125;
export const BAR = 16;
/** De um brilho ao próximo. Um por segundo, e sempre suave: longe de qualquer pisca-pisca. */
export const PERIOD = 1000;
/** A força com que cada um puxa o outro para o mesmo ritmo, por segundo. */
const PULL = 0.34;
const TAU = Math.PI * 2;

/** O que basta saber de um vaga-lume para todos o verem igual: desde quando, e de quão fora do tempo, ele vem vindo. */
export type Fly = { since: number; /** De -π a π: quanto do brilho ele estava atrasado. */ start: number; /** O jeito de tocar a parte dele. */ twist: number };

/**
 * O quanto um vaga-lume está fora do tempo agora, em radianos. É a conta de Kuramoto,
 * usada para os de verdade: cada um se adianta ou se atrasa conforme o seno da distância
 * até o grupo. Para um contra a roda, ela tem resposta exata, e ninguém precisa combinar nada.
 */
export const driftOf = ({ since, start }: Fly, now: number) => 2 * Math.atan(Math.tan(start / 2) * Math.exp((-PULL * Math.max(0, now - since)) / 1000));
/** O mesmo, em ms. Na reta final, o resto some: ninguém ouve tão pouco. */
export const lateOf = (drift: number) => (Math.abs(drift) < 0.04 ? 0 : (drift / TAU) * PERIOD);

/** De 0 a 1, o quanto ele já acertou o passo. */
export function alignedOf(drift: number) {
  const part = Math.min(1, Math.max(0, (0.95 - Math.abs(drift)) / 0.78));
  return part * part * (3 - 2 * part);
}
/** A ordem do grupo, de 0 a 1: o tamanho da média de todos os ponteiros. */
export function orderOf(drifts: readonly number[]) {
  if (!drifts.length) return 1;
  const sum = (part: (drift: number) => number) => drifts.reduce((all, drift) => all + part(drift), 0) / drifts.length;
  return Math.hypot(sum(Math.cos), sum(Math.sin));
}

/** O brilho, de 0 a 1: acende em um quarto do tempo, apaga sem pressa, e nunca dá um salto. */
export function glowOf(now: number, drift: number, period = PERIOD) {
  const at = (((now / period - drift / TAU) % 1) + 1) % 1;
  // O pico cai em cima do tempo.
  const from = (at + 0.24) % 1;
  return from < 0.24 ? Math.sin((from / 0.24) * (Math.PI / 2)) ** 2 : Math.cos(Math.min(1, (from - 0.24) / 0.62) * (Math.PI / 2)) ** 2;
}

/** Espantado, ele sai do tempo para algum lado, e nunca fica exatamente do lado oposto, de onde não se volta. */
export const scare = (now: number, twist: number, luck = Math.random()): Fly => ({ since: now, start: (luck < 0.5 ? -1 : 1) * (1.7 + ((luck * 2) % 1) * 1.15), twist });

/**
 * O susto de todos. Se cada um sorteasse a direção, às vezes iriam todos para o mesmo lado e continuariam juntos:
 * aqui o lugar na roda decide, metade se atrasa e metade se adianta, cada um a seu tanto.
 */
export const scatter = (now: number, twist: number, seat: number, luck = Math.random()): Fly => scare(now, twist, (seat % 2) * 0.5 + ((Math.floor(seat / 2) * 0.37 + 0.02 + luck * 0.2) % 1) * 0.5);

/** As partes da música, da que mais faz falta à que menos faz. */
export const LAYERS = ["drums", "bass", "chords", "keys", "hats", "pad"] as const;
export type Layer = (typeof LAYERS)[number];
/** Quem toca o quê. Com menos gente, cada um toca mais, e a música é sempre a mesma. `turn` passa as partes adiante. */
export const partsOf = (count: number, seat: number, turn = 0): Layer[] => LAYERS.filter((_, at) => at % count === (((seat + turn) % count) + count) % count);
