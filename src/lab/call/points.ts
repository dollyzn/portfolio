import type { Spot } from "../oneline/face.ts";

/** Os pontos do contorno, do alto até onde a boca não mexe: dizem para onde a cabeça foi. */
export const FIRM = [10, 109, 338, 67, 297, 103, 332, 54, 284, 21, 251, 162, 389, 127, 356, 234, 454, 93, 323, 132, 361, 168, 6] as const;
const JAW = [58, 288, 172, 397, 136, 365, 150, 379, 149, 378, 176, 400, 148, 377, 152] as const;
const BROWS = [70, 63, 105, 66, 107, 46, 53, 52, 65, 55, 300, 293, 334, 296, 336, 276, 283, 282, 295, 285] as const;
/** De cada olho: a pálpebra de cima e a de baixo, do canto de fora ao de dentro. */
export const LIDS = [
  { up: [33, 161, 159, 157, 133], low: [33, 163, 145, 154, 133], iris: [468, 469, 471] },
  { up: [263, 388, 386, 384, 362], low: [263, 390, 374, 381, 362], iris: [473, 474, 476] },
] as const;
const NOSE = [197, 5, 4, 2, 48, 64, 98, 278, 294, 327] as const;
const MOUTH = [61, 291, 0, 37, 267, 40, 270, 17, 181, 405, 91, 321, 13, 14, 81, 311, 178, 402] as const;

/** Os únicos pontos que viajam: bastam para mexer o desenho, e são menos de um quarto dos que a câmera encontra. */
export const KEEP: readonly number[] = [...new Set<number>([...FIRM, ...JAW, ...BROWS, ...LIDS.flatMap(({ up, low, iris }) => [...up, ...low, ...iris]), ...NOSE, ...MOUTH])];
const PLACE = new Map(KEEP.map((index, at) => [index, at]));
/** Onde um ponto do rosto fica na lista dos que viajam. */
export const placeOf = (index: number) => PLACE.get(index)!;

/** O rosto na folha, na ordem de `KEEP`: x, y, x, y… */
export type Face = Float32Array;
export const pick = (at: (index: number) => Spot): Face => Float32Array.from(KEEP.flatMap((index) => [at(index).x, at(index).y]));

/** Um trinta e dois avos de ponto da folha: nem com lupa se vê o degrau. */
const FINE = 32;
const text = (bytes: Uint8Array) => {
  let out = "";
  for (let at = 0; at < bytes.length; at += 4096) out += String.fromCharCode(...bytes.subarray(at, at + 4096));
  return btoa(out);
};
export const bytesOf = (raw: unknown, most: number): Uint8Array<ArrayBuffer> | null => {
  if (typeof raw !== "string" || raw.length > (most * 4) / 3 + 4) return null;
  try {
    return Uint8Array.from(atob(raw), (one) => one.charCodeAt(0));
  } catch {
    return null;
  }
};

export function packFace(face: Face): string {
  const view = new DataView(new ArrayBuffer(face.length * 2));
  face.forEach((value, at) => view.setInt16(at * 2, Math.max(-32768, Math.min(32767, Math.round(value * FINE))), true));
  return text(new Uint8Array(view.buffer));
}
export function unpackFace(raw: unknown): Face | null {
  const bytes = bytesOf(raw, KEEP.length * 4);
  if (bytes?.length !== KEEP.length * 4) return null;
  const view = new DataView(bytes.buffer);
  return Float32Array.from({ length: KEEP.length * 2 }, (_, at) => view.getInt16(at * 2, true) / FINE);
}

/** O retrato parado: a linha inteira, a força da mão em cada ponto e o rosto de onde ela saiu. */
export type Portrait = { line: Float32Array; force: Float32Array; face: Face };
/** Quantos pontos cabem em um retrato, e em cada pedaço dele. */
export const LONGEST = 4000;
const PIECE = 520;
export const PIECES = Math.ceil(LONGEST / PIECE);

/** A linha em pedaços que cabem em um recado. Cada ponto leva cinco bytes. */
export function packLine({ line, force }: Portrait): string[] {
  const count = Math.min(LONGEST, force.length);
  return Array.from({ length: Math.ceil(count / PIECE) }, (_, part) => {
    const size = Math.min(PIECE, count - part * PIECE);
    const view = new DataView(new ArrayBuffer(size * 5));
    for (let at = 0; at < size; at++) {
      const from = part * PIECE + at;
      view.setInt16(at * 5, Math.round(line[from * 2] * FINE), true);
      view.setInt16(at * 5 + 2, Math.round(line[from * 2 + 1] * FINE), true);
      view.setUint8(at * 5 + 4, Math.max(0, Math.min(255, Math.round(force[from] * 100))));
    }
    return text(new Uint8Array(view.buffer));
  });
}
export function unpackLine(parts: readonly string[]): Omit<Portrait, "face"> | null {
  const all = parts.map((part) => bytesOf(part, PIECE * 5));
  if (!parts.length || parts.length > PIECES || all.some((one) => !one || one.length % 5)) return null;
  const [line, force]: [number[], number[]] = [[], []];
  for (const bytes of all) {
    const view = new DataView(bytes!.buffer);
    for (let at = 0; at < bytes!.length; at += 5) {
      line.push(view.getInt16(at, true) / FINE, view.getInt16(at + 2, true) / FINE);
      force.push(view.getUint8(at + 4) / 100);
    }
  }
  return force.length > 20 ? { line: Float32Array.from(line), force: Float32Array.from(force) } : null;
}

/** O mesmo rosto visto do outro lado da mesa: quem olha para a direita passa a olhar para a esquerda. */
export const turned = (points: Float32Array, width: number): Float32Array => points.map((value, at) => (at % 2 ? value : width - value));
