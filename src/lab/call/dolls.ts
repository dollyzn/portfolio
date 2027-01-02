import { nobody, type Spot } from "../oneline/face.ts";
import { SHEET } from "../oneline/frame.ts";
import { sketchOf } from "../oneline/sketch.ts";
import { frameOfHead, type Crown, type Traits } from "../oneline/traits.ts";
import { LIDS, pick, type Face, type Portrait } from "./points.ts";

/** Os rostos de quem está sem câmera. Não são de ninguém. */
export const DOLLS = ["curls", "beanie", "glasses", "short"] as const;
export type Doll = (typeof DOLLS)[number];

/** O que dá para pedir a um rosto desenhado. Giros em radianos; o resto, de 0 a 1, e o sorriso de -1 a 1. */
export type Mood = { yaw: number; pitch: number; roll: number; smile: number; gape: number; /** Cada olho, da esquerda para a direita. */ shut: readonly [number, number]; brow: number; /** Para onde olha, de -1 a 1. */ look: Spot };
export const CALM: Mood = { yaw: 0, pitch: 0, roll: 0, smile: 0.15, gape: 0, shut: [0, 0], brow: 0, look: { x: 0, y: 0 } };

const SIZE = 8.7;
const CENTER = { x: SHEET.width / 2, y: 196 };
const BROWS = new Set([70, 63, 105, 66, 107, 46, 53, 52, 65, 55, 300, 293, 334, 296, 336, 276, 283, 282, 295, 285]);
const mix = (a: number, b: number, part: number) => a + (b - a) * part;

/** Um rosto desenhado com esta cara, na folha. */
export function finderOf({ yaw, pitch, roll, smile, gape, shut, brow, look }: Mood) {
  const [one, other] = shut.map((eye) => nobody({ yaw, pitch, smile, gape, shut: eye }));
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  const irises = new Map<number, { eye: 0 | 1; rim: -1 | 0 | 1 }>([[468, { eye: 0, rim: 0 }], [469, { eye: 0, rim: 1 }], [471, { eye: 0, rim: -1 }], [473, { eye: 1, rim: 0 }], [474, { eye: 1, rim: 1 }], [476, { eye: 1, rim: -1 }]]);
  const read = (index: number): Spot => {
    const iris = irises.get(index);
    if (iris) {
      const [outer, , top, , inner] = LIDS[iris.eye].up.map(read);
      const low = read(LIDS[iris.eye].low[2]);
      const wide = Math.hypot(outer.x - inner.x, outer.y - inner.y);
      const middle = { x: (outer.x + inner.x) / 2, y: (outer.y + inner.y) / 2 };
      return { x: middle.x + (look.x * 0.2 + iris.rim * 0.2) * wide, y: mix(middle.y, (top.y + low.y) / 2, 0.8) + look.y * 0.07 * wide };
    }
    const spot = (index < 249 || index === 468 ? one : other)(index);
    return BROWS.has(index) ? { x: spot.x, y: spot.y - brow * 0.75 } : spot;
  };
  return (index: number): Spot => {
    const { x, y } = read(index);
    // A cabeça cai a partir do pescoço, e não do nariz.
    const [dx, dy] = [x, y - 11];
    return { x: CENTER.x + (dx * c - dy * s) * SIZE, y: CENTER.y + (dx * s + dy * c + 11) * SIZE };
  };
}
export const faceOf = (mood: Mood): Face => pick(finderOf(mood));

const around = (from: number, to: number, shape: (angle: number) => readonly [inner: number, outer: number]) => {
  const angles = Array.from({ length: 61 }, (_, at) => from + ((to - from) * at) / 60);
  const reach = angles.map(shape);
  return { angles, inner: reach.map(([inner]) => inner), outer: reach.map(([, outer]) => outer) };
};
/** De onde o cabelo sai e até onde vai, em larguras de rosto, medido do meio dele. */
const scalp = (angle: number) => 0.43 + 0.09 * Math.min(1, Math.abs(angle) / 1.5) ** 2;

function traitsOf(doll: Doll, face: readonly Spot[]): Traits {
  const { size, from } = frameOfHead(face);
  const crown = (from: number, to: number, out: (angle: number) => number, more: Partial<Crown> = {}): Crown => ({ kind: "hair", curl: 0.2, ...around(from, to, (angle) => [scalp(angle) * size, (scalp(angle) + out(angle)) * size]), ...more });
  const chin = face[152];
  const base: Traits = {
    crown: crown(-1.5, 1.5, () => 0.2),
    under: null,
    glasses: null,
    beard: { lip: 0, chin: 0, rough: 1, long: 0 },
    ears: [true, true],
    locks: [null, null],
    neck: { left: from(chin, -0.26, -0.16), right: from(chin, 0.26, -0.16) },
    shoulders: { left: [from(chin, -0.36, -0.28), from(chin, -0.7, -0.37), from(chin, -1, -0.5), from(chin, -1.12, -0.66)], right: [from(chin, 0.36, -0.28), from(chin, 0.7, -0.37), from(chin, 1, -0.5), from(chin, 1.12, -0.66)] },
  };
  if (doll === "curls") return { ...base, ears: [false, false], crown: crown(-1.9, 1.9, (angle) => 0.36 + 0.05 * Math.cos(angle * 2), { curl: 0.85 }) };
  if (doll === "beanie") return { ...base, crown: crown(-1.42, 1.42, (angle) => 0.2 + 0.1 * Math.cos(angle), { kind: "hat", weave: "ribs" }), beard: { lip: 0.8, chin: 0.9, rough: 4, long: 0.13 } };
  if (doll === "glasses") {
    const lens = (which: 0 | 1) => {
      const [outer, , top, , inner] = LIDS[which].up.map((index) => face[index]);
      const wide = Math.hypot(outer.x - inner.x, outer.y - inner.y);
      const middle = { x: (outer.x + inner.x) / 2, y: (outer.y + inner.y) / 2 + (top.y - outer.y) * 0.1 };
      return Array.from({ length: 24 }, (_, at) => ({ x: middle.x + Math.cos((at / 24) * Math.PI * 2) * wide * 0.86, y: middle.y + Math.sin((at / 24) * Math.PI * 2) * wide * 0.78 }));
    };
    return { ...base, ears: [false, false], glasses: [lens(0), lens(1)], crown: crown(-2.35, 2.35, (angle) => 0.15 + 0.06 * Math.cos(angle) + 0.12 * Math.max(0, Math.abs(angle) - 1.5)) };
  }
  return { ...base, crown: crown(-1.35, 1.35, (angle) => 0.14 + 0.13 * Math.exp(-(((angle - 0.35) / 0.6) ** 2))) };
}

/** O desenho parado de um deles, pronto para virar marionete. */
export function dollOf(doll: Doll): Portrait {
  // Desenhado de boca aberta, ele ganha os dois lábios: fechada, as duas linhas viram uma.
  const at = finderOf({ ...CALM, yaw: 0.1, smile: 0.1, gape: 0.35 });
  const face = new Proxy([] as Spot[], { get: (_, index) => (typeof index === "string" && /^\d+$/.test(index) ? at(Number(index)) : undefined) });
  const { line, force } = sketchOf({ face, width: SHEET.width }, traitsOf(doll, face), "loose");
  return { ...thin({ line, force }), face: pick(at) };
}

/** Um ponto a cada três: o pincel arredonda o resto. */
export function thin({ line, force }: { line: Float32Array; force: Float32Array }, step = 3) {
  const count = Math.ceil(force.length / step);
  return { line: Float32Array.from({ length: count * 2 }, (_, at) => line[(at >> 1) * step * 2 + (at % 2)]), force: Float32Array.from({ length: count }, (_, at) => force[at * step]) };
}
