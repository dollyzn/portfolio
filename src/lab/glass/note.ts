/**
 * O bilhete, que viaja inteiro depois do # do endereço. Essa parte o navegador não manda
 * ao servidor. Quem abre recebe algo que qualquer pessoa pode ter escrito: tudo aqui
 * desconfia, tem limite e devolve vazio em vez de falhar.
 */
export type Point = { x: number; y: number };
/** As medidas são milésimos do lado menor da tela de quem escreveu, a partir do meio. */
export type Note = { text: string; strokes: Point[][] };

export const KEY = "bilhete";
export const LONGEST = 80;
/** Quanto cabe, em bytes. Em texto dá uns 1.900 caracteres: passa em qualquer conversa. */
export const ROOM = 1400;
const VERSION = 1;
const EDGE = 2400;
const MOST_STROKES = 240;

const clean = (text: string) => [...text.normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cs}]/gu, " ").replace(/\s+/g, " ").trim()].slice(0, LONGEST).join("");

/** Tira os pontos que não fazem falta: o traço continua igual e o link encolhe. */
export function thin(stroke: readonly Point[], slack = 3.2): Point[] {
  if (stroke.length < 3) return [...stroke];
  const keep = new Uint8Array(stroke.length);
  keep[0] = keep[stroke.length - 1] = 1;
  const jobs: [number, number][] = [[0, stroke.length - 1]];
  for (let job = jobs.pop(); job; job = jobs.pop()) {
    const [from, to] = job;
    const [a, b] = [stroke[from], stroke[to]];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    let [worst, spot] = [0, -1];
    for (let at = from + 1; at < to; at++) {
      const { x, y } = stroke[at];
      const part = long ? Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / long ** 2)) : 0;
      const away = Math.hypot(x - a.x - (b.x - a.x) * part, y - a.y - (b.y - a.y) * part);
      if (away > worst) [worst, spot] = [away, at];
    }
    if (worst <= slack) continue;
    keep[spot] = 1;
    jobs.push([from, spot], [spot, to]);
  }
  return stroke.filter((_, at) => keep[at]);
}

function bytesOf({ text, strokes }: Note) {
  const out = [VERSION];
  const number = (value: number) => {
    let left = value >>> 0;
    while (left > 127) {
      out.push((left & 127) | 128);
      left >>>= 7;
    }
    out.push(left);
  };
  /** Negativo e positivo perto de zero ficam curtos. */
  const signed = (value: number) => number(value < 0 ? -value * 2 - 1 : value * 2);
  const letters = new TextEncoder().encode(clean(text));
  number(letters.length);
  out.push(...letters);
  number(strokes.length);
  let [x, y] = [0, 0];
  for (const stroke of strokes) {
    number(stroke.length);
    for (const point of stroke) {
      const [nx, ny] = [point.x, point.y].map((value) => Math.round(Math.max(-EDGE, Math.min(EDGE, value)) / 2));
      signed(nx - x);
      signed(ny - y);
      [x, y] = [nx, ny];
    }
  }
  return Uint8Array.from(out);
}
export const sizeOf = (note: Note) => bytesOf(note).length;

/** O bilhete em letras que um endereço aceita. */
export const pack = (note: Note) => btoa(String.fromCharCode(...bytesOf(note))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

/** Vazio para qualquer coisa que não seja um bilhete inteiro e dentro dos limites. */
export function unpack(packed: string): Note | null {
  if (!packed || packed.length > ROOM * 1.34 + 8 || !/^[\w-]+$/.test(packed)) return null;
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(packed.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));
  } catch {
    return null;
  }
  let at = 0;
  let bad = false;
  const number = () => {
    let value = 0;
    for (let shift = 0; shift < 21; shift += 7) {
      if (at >= bytes.length) break;
      const byte = bytes[at++];
      value |= (byte & 127) << shift;
      if (byte < 128) return value;
    }
    bad = true;
    return 0;
  };
  const signed = () => {
    const value = number();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  };
  if (bytes[at++] !== VERSION) return null;
  const letters = number();
  if (bad || letters > LONGEST * 4 || at + letters > bytes.length) return null;
  let text: string;
  try {
    text = clean(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(at, at + letters)));
  } catch {
    return null;
  }
  at += letters;
  const count = number();
  if (bad || count > MOST_STROKES) return null;
  const strokes: Point[][] = [];
  let [x, y] = [0, 0];
  for (let turn = 0; turn < count; turn++) {
    const points = number();
    // Cada ponto gasta ao menos dois bytes: uma conta maior que o resto é mentira.
    if (bad || !points || points * 2 > bytes.length - at) return null;
    const stroke: Point[] = [];
    for (let index = 0; index < points; index++) {
      x += signed();
      y += signed();
      if (bad || Math.abs(x) > EDGE || Math.abs(y) > EDGE) return null;
      stroke.push({ x: x * 2, y: y * 2 });
    }
    strokes.push(stroke);
  }
  return at === bytes.length && (text || strokes.length) ? { text, strokes } : null;
}

/** O tamanho da letra e as linhas do texto digitado, nas medidas do bilhete. */
export function linesOf(text: string) {
  const size = text.length <= 12 ? 190 : text.length <= 30 ? 140 : 104;
  const wide = Math.floor(900 / (size * 0.47));
  const lines: string[] = [];
  for (const word of clean(text).split(" ")) {
    const last = lines.at(-1);
    if (last && `${last} ${word}`.length <= wide) lines[lines.length - 1] = `${last} ${word}`;
    // Uma palavra sem fim é cortada, para não sair do vidro.
    else for (let from = 0; from < word.length; from += wide) lines.push(word.slice(from, from + wide));
  }
  return { size, lines };
}
/** O meio do texto fica sempre aqui: sobra vidro embaixo para desenhar. */
export const TEXT_Y = -150;

/** A caixa que envolve tudo, para caber em outra tela. */
export function boxOf({ text, strokes }: Note) {
  const points = strokes.flat();
  const { size, lines } = linesOf(text);
  if (text) {
    const wide = (Math.max(...lines.map((line) => line.length)) * size * 0.47) / 2;
    const tall = (lines.length * size) / 2;
    points.push({ x: -wide, y: TEXT_Y - tall }, { x: wide, y: TEXT_Y + tall });
  }
  if (!points.length) return { x: 0, y: 0, width: 1, height: 1 };
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, y } of points) [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top };
}
