/**
 * O que um grilo tem a dizer, em bytes que aguentam perder pedaços: um cabeçalho, a
 * mensagem, três bytes de conferência e a sobra que conserta os erros (Reed-Solomon).
 */
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let at = 0, value = 1; at < 255; at++) {
  EXP[at] = EXP[at + 255] = value;
  LOG[value] = at;
  value = (value << 1) ^ (value & 128 ? 0x11d : 0);
}
const times = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
const over = (a: number, b: number) => (a ? EXP[LOG[a] + 255 - LOG[b]] : 0);
/** O valor de um polinômio, com o coeficiente mais alto primeiro. */
const worth = (poly: readonly number[], x: number) => poly.reduce((sum, one) => times(sum, x) ^ one, 0);
const product = (a: readonly number[], b: readonly number[]) => {
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  a.forEach((one, i) => b.forEach((other, j) => (out[i + j] ^= times(one, other))));
  return out;
};

/** Junta `extra` bytes que permitem consertar até metade disso em erros, ou tudo em buracos conhecidos. */
export function protect(data: readonly number[], extra: number): number[] {
  let maker = [1];
  for (let at = 0; at < extra; at++) maker = product(maker, [1, EXP[at]]);
  const rest = [...data, ...new Array<number>(extra).fill(0)];
  for (let at = 0; at < data.length; at++) {
    const lead = rest[at];
    if (lead) for (let to = 1; to < maker.length; to++) rest[at + to] ^= times(maker[to], lead);
  }
  return [...data, ...rest.slice(data.length)];
}

/** Conserta, sabendo que os lugares em `holes` não são de confiança. Sem conserto possível, volta vazio. */
export function repair(got: readonly number[], extra: number, holes: readonly number[] = []): number[] | null {
  const size = got.length;
  if (holes.length > extra) return null;
  const fixed = [...got];
  for (const at of holes) fixed[at] = 0;
  const signs = Array.from({ length: extra }, (_, at) => worth(fixed, EXP[at]));
  if (signs.every((one) => !one)) return fixed.slice(0, size - extra);
  // Os polinômios daqui em diante têm o coeficiente mais baixo primeiro.
  let gaps = [1];
  for (const at of holes) gaps = product(gaps, [1, EXP[size - 1 - at]]);
  const seen = product(signs, gaps).slice(0, extra);
  // Berlekamp-Massey, só no que sobra depois dos buracos.
  let [errors, old] = [[1], [1]];
  for (let at = holes.length; at < extra; at++) {
    old = [0, ...old];
    let delta = 0;
    for (let to = 0; to < errors.length; to++) delta ^= times(errors[to], seen[at - to] ?? 0);
    if (!delta) continue;
    if (old.length > errors.length) {
      const next = old.map((one) => times(one, delta));
      old = errors.map((one) => over(one, delta));
      errors = next;
    }
    errors = Array.from({ length: Math.max(errors.length, old.length) }, (_, to) => (errors[to] ?? 0) ^ times(old[to] ?? 0, delta));
  }
  while (errors.length > 1 && !errors.at(-1)) errors.pop();
  if ((errors.length - 1) * 2 + holes.length > extra) return null;
  const finder = product(errors, gaps);
  const places = Array.from({ length: size }, (_, at) => at).filter((at) => !worth(finder.toReversed(), EXP[(255 - (size - 1 - at)) % 255]));
  if (places.length !== finder.length - 1) return null;
  const amount = product(signs, finder).slice(0, extra);
  const slope = finder.map((one, at) => (at % 2 ? one : 0)).slice(1);
  for (const at of places) {
    const [root, back] = [EXP[size - 1 - at], EXP[(255 - (size - 1 - at)) % 255]];
    const below = worth(slope.toReversed(), back);
    if (!below) return null;
    fixed[at] ^= times(root, over(worth(amount.toReversed(), back), below));
  }
  return Array.from({ length: extra }, (_, at) => worth(fixed, EXP[at])).every((one) => !one) ? fixed.slice(0, size - extra) : null;
}

/** Conferência de 24 bits: uma mensagem torta passa por certa uma vez em 16 milhões. */
export function check(data: readonly number[]): number {
  let sum = 0xb704ce;
  for (const one of data) {
    sum ^= one << 16;
    for (let bit = 0; bit < 8; bit++) sum = (sum << 1) ^ (sum & 0x800000 ? 0x1864cfb : 0);
  }
  return sum & 0xffffff;
}
