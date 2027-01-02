import type { Point } from "../senses/reader";
import { SHEET } from "../oneline/frame.ts";
import { KEEP, placeOf, type Face } from "./points.ts";

const TURN = Math.PI * 2;
const ease = (hertz: number, seconds: number) => 1 - Math.exp(-TURN * hertz * seconds);
/** Parado, o ponto quase não sai do lugar; em movimento, ele solta. Em voltas por segundo, e por ponto da folha por segundo. */
const SLOW = 1.1;
const FREE = 0.055;

/** Tira o tremor da câmera sem atrasar o gesto. */
export function createCalm() {
  let now: Face | null = null;
  let speed: Float32Array | null = null;
  return {
    feed(raw: Face, seconds: number): Face {
      if (!now || !speed || seconds > 0.6) {
        [now, speed] = [raw.slice(), new Float32Array(raw.length / 2)];
        return now;
      }
      for (let at = 0; at < speed.length; at++) {
        const [dx, dy] = [raw[at * 2] - now[at * 2], raw[at * 2 + 1] - now[at * 2 + 1]];
        speed[at] += (Math.hypot(dx, dy) / Math.max(0.008, seconds) - speed[at]) * ease(3, seconds);
        const step = ease(SLOW + FREE * speed[at], seconds);
        now[at * 2] += dx * step;
        now[at * 2 + 1] += dy * step;
      }
      return now;
    },
    reset: () => void (now = null),
  };
}

const PAIR = new Map<number, number>();
// prettier-ignore
for (const [a, b] of [[109, 338], [67, 297], [103, 332], [54, 284], [21, 251], [162, 389], [127, 356], [234, 454], [93, 323], [132, 361], [58, 288], [172, 397], [136, 365], [150, 379], [149, 378], [176, 400], [148, 377], [70, 300], [63, 293], [105, 334], [66, 296], [107, 336], [46, 276], [53, 283], [52, 282], [65, 295], [55, 285], [33, 263], [161, 388], [159, 386], [157, 384], [133, 362], [163, 390], [145, 374], [154, 381], [468, 473], [469, 476], [471, 474], [48, 278], [64, 294], [98, 327], [61, 291], [37, 267], [40, 270], [181, 405], [91, 321], [81, 311], [178, 402]]) PAIR.set(a, b).set(b, a);
/** No espelho, o olho esquerdo vira o direito. */
export const twinOf = (index: number) => PAIR.get(index) ?? index;

/** Leva o rosto da imagem para a folha, espelhado. O enquadramento segue a pessoa devagar: um gesto rápido aparece inteiro, e quem muda de lugar volta para o meio. */
export function createFraming() {
  let at: { x: number; y: number; tall: number } | null = null;
  return {
    place(face: readonly Point[], width: number, height: number, seconds: number): Face {
      const [left, right, top, chin] = [face[234], face[454], face[10], face[152]];
      const tall = Math.max(Math.hypot((top.x - chin.x) * width, (top.y - chin.y) * height), Math.abs(right.x - left.x) * width * 1.2) * 2.4;
      const middle = { x: ((left.x + right.x) / 2) * width, y: ((top.y + chin.y) / 2) * height };
      if (!at || seconds > 1) at = { ...middle, tall };
      const slow = 1 - Math.exp(-seconds / 1.3);
      at.tall += (tall - at.tall) * slow;
      // Perto de sair da folha, ela corre atrás.
      for (const axis of ["x", "y"] as const) {
        const off = middle[axis] - at[axis];
        at[axis] += off * Math.max(slow, 1 - 1 / Math.max(1, Math.abs(off) / (at.tall * 0.13)));
      }
      const size = SHEET.height / at.tall;
      const out = new Float32Array(KEEP.length * 2);
      for (const index of KEEP) {
        const [from, to] = [face[twinOf(index)], placeOf(index) * 2];
        out[to] = SHEET.width / 2 - (from.x * width - at.x) * size;
        out[to + 1] = SHEET.height / 2 + (from.y * height - at.y) * size;
      }
      return out;
    },
    reset: () => void (at = null),
  };
}

const spot = (face: Face, index: number) => ({ x: face[placeOf(index) * 2], y: face[placeOf(index) * 2 + 1] });
const gap = (face: Face, a: number, b: number) => Math.hypot(spot(face, a).x - spot(face, b).x, spot(face, a).y - spot(face, b).y);

/** A largura da boca e o quanto os cantos estão acima do meio dela, em larguras entre os olhos. */
export function mouthOf(face: Face) {
  const eyes = gap(face, 33, 263) || 1;
  const [l, r, a, b] = [spot(face, 61), spot(face, 291), spot(face, 0), spot(face, 17)];
  const side = { x: (spot(face, 263).x - spot(face, 33).x) / eyes, y: (spot(face, 263).y - spot(face, 33).y) / eyes };
  const below = (one: { x: number; y: number }) => one.y * side.x - one.x * side.y;
  return { wide: gap(face, 61, 291) / eyes, lift: ((below(a) + below(b)) / 2 - (below(l) + below(r)) / 2) / eyes, gape: gap(face, 13, 14) / eyes };
}

/** O sorriso, de 0 a 1, medido a partir da boca de descanso de cada pessoa. */
export function createSmile() {
  let rest: { wide: number; lift: number } | null = null;
  let value = 0;
  return {
    feed(face: Face, seconds: number) {
      const { wide, lift } = mouthOf(face);
      rest ??= { wide, lift };
      const raw = (wide - rest.wide) * 3.4 + (lift - rest.lift) * 5;
      // Começou sorrindo: o descanso desce depressa. Subir, só bem devagar.
      const pace = raw < 0 ? 1.6 : raw < 0.35 ? 0.06 : 0.008;
      rest.wide += (wide - rest.wide) * (1 - Math.exp(-seconds * pace));
      rest.lift += (lift - rest.lift) * (1 - Math.exp(-seconds * pace));
      value += (Math.min(1, Math.max(0, raw)) - value) * (1 - Math.exp(-seconds * 9));
      return value;
    },
    reset: () => void ([rest, value] = [null, 0]),
  };
}

/** Dois sorrisos ao mesmo tempo, com folga para nenhum dos dois precisar ser perfeito. */
export function createTie() {
  let held = 0;
  let free = true;
  return {
    /** `true` no instante em que os dois se encontram. */
    feed(mine: number, theirs: number, seconds: number) {
      const both = Math.min(mine, theirs);
      if (both < 0.22) free = true;
      held = both > 0.42 ? held + seconds : 0;
      if (!free || held < 0.35) return false;
      free = false;
      return true;
    },
  };
}
