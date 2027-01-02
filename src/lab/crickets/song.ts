import { check, protect, repair } from "./code.ts";

/** Os três tamanhos de canto: bytes da mensagem e bytes de conserto. */
export const SIZES = [
  { body: 2, extra: 8 },
  { body: 7, extra: 10 },
  { body: 12, extra: 12 },
] as const;
export type Size = (typeof SIZES)[number];
/** Bytes de conferência em cada canto. */
const SUM = 3;
export const notesOf = ({ body, extra }: Size) => (body + SUM + extra) * 2;

/** Duas famílias de dezesseis notas, alternadas: o eco de uma nunca se confunde com a seguinte. */
export const NOTES = 32;
const LOW = 2500;
const GAP = 92;
export const pitch = (note: number) => LOW + note * GAP;

/** Quanto dura cada nota, e de quanto em quanto tempo nasce outra, em segundos. Quatro delas fazem um cricri. */
export const ON = 0.055;
const STEP = 0.075;
export const GROUP = 4;
const REST = 0.05;
/** Quando começa a nota `at`. */
export const startOf = (at: number) => at * STEP + Math.floor(at / GROUP) * REST;
export const lengthOf = (notes: number) => startOf(notes - 1) + ON;

/** O chamado: dois cricris que nunca mudam, para quem escuta achar o começo. */
export const CALL = [4, 17, 10, 29, 24, 9, 20, 3] as const;

/** Embaralha, para que letras repetidas não virem uma nota repetida. */
const mask = (at: number) => ((at * 167 + 91) ^ (at * at * 29)) & 255;

/** As notas de uma mensagem: o chamado e, depois dele, meio byte em cada uma. */
export function compose(body: readonly number[]): number[] {
  const size = SIZES.find((one) => body.length <= one.body);
  if (!size) throw new RangeError("mensagem comprida demais");
  const full = [...body, ...new Array<number>(size.body - body.length).fill(0)];
  const sum = check([size.body, ...full]);
  const all = protect([...full, sum >> 16, (sum >> 8) & 255, sum & 255], size.extra).map((one, at) => one ^ mask(at));
  return [...CALL, ...all.flatMap((one) => [one >> 4, one & 15]).map((half, at) => half * 2 + (at % 2))];
}

/**
 * Lê a mensagem pela força de cada nota: `power[n][k]` é o quanto soou o valor `k` na posição `n`.
 * Só devolve alguma coisa se a conferência bater. Na dúvida, volta vazio.
 */
export function decipher(power: readonly (readonly number[])[], size: Size): number[] | null {
  const count = notesOf(size) / 2;
  const read = power.slice(0, count * 2).map((row) => {
    const [second, best] = row.map((_, at) => at).sort((a, b) => row[a] - row[b]).slice(-2);
    return { best, sure: (row[best] + 1e-12) / (row[second] + 1e-12) };
  });
  const sure = (at: number) => Math.min(read[at * 2].sure, read[at * 2 + 1].sure);
  const got = Array.from({ length: count }, (_, at) => ((read[at * 2].best << 4) | read[at * 2 + 1].best) ^ mask(at));
  const shaky = got.map((_, at) => at).sort((a, b) => sure(a) - sure(b));
  // Saber onde está o erro vale o dobro: as notas menos claras viram buracos, de duas em duas.
  for (let holes = 0; holes < size.extra; holes += 2) {
    const fixed = repair(got, size.extra, shaky.slice(0, holes));
    if (!fixed) continue;
    const body = fixed.slice(0, size.body);
    const [a, b, c] = fixed.slice(size.body);
    if (check([size.body, ...body]) === ((a << 16) | (b << 8) | c)) return body;
  }
  return null;
}

/** O som do canto, amostra por amostra. */
export function render(notes: readonly number[], rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil((lengthOf(notes.length) + 0.01) * rate));
  const long = Math.round(ON * rate);
  notes.forEach((note, at) => {
    const from = Math.round(startOf(at) * rate);
    const turn = (2 * Math.PI * pitch(note)) / rate;
    for (let n = 0; n < long; n++) {
      // A asa raspa: entra depressa, sem estalo, e some.
      const shape = Math.min(1, n / long / 0.16, (1 - n / long) / 0.3);
      out[from + n] = Math.sin(turn * n) * shape * shape * (3 - 2 * shape);
    }
  });
  return out;
}
