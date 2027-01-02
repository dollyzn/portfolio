import type { Stroke } from "./strokes.ts";
import { even, round } from "./thread.ts";

export type Spot = { x: number; y: number };
export type Finder = (index: number) => Spot;

/**
 * Um rosto de ninguém, para receber quem chega: os pontos do modelo canônico do
 * MediaPipe, em três dimensões. y cresce para baixo.
 */
// prettier-ignore
const NOBODY: Record<number, readonly [x: number, y: number, z: number]> = {0: [0.0, 3.4, 6.0], 1: [0.0, 1.1, 7.5], 2: [0.0, 2.1, 6.1], 4: [0.0, 0.5, 7.6], 5: [0.0, -0.4, 7.2], 6: [0.0, -2.5, 5.8], 7: [-4.3, -2.6, 3.3], 10: [0.0, -8.3, 4.5], 13: [0.0, 4.0, 5.2], 17: [0.0, 5.4, 5.5], 21: [-7.1, -5.4, 0.1], 33: [-4.4, -2.7, 3.2], 37: [-0.7, 3.3, 5.9], 39: [-1.4, 3.5, 5.5], 40: [-1.9, 3.8, 5.0], 48: [-1.6, 0.9, 5.8], 54: [-6.3, -6.6, 1.4], 58: [-6.7, 4.8, -1.7], 61: [-2.5, 4.3, 4.3], 63: [-5.0, -4.8, 3.8], 64: [-1.6, 1.3, 5.5], 66: [-2.8, -5.1, 5.0], 67: [-3.5, -8.0, 3.7], 70: [-5.7, -4.3, 2.8], 78: [-2.2, 4.3, 4.0], 80: [-1.5, 4.0, 4.6], 81: [-1.0, 4.0, 4.9], 82: [-0.5, 4.0, 5.1], 84: [-0.7, 5.3, 5.4], 91: [-1.8, 4.8, 4.8], 93: [-7.5, 1.0, -2.4], 97: [-0.6, 2.0, 5.9], 98: [-1.4, 1.7, 5.2], 103: [-5.1, -7.5, 2.7], 105: [-4.0, -5.1, 4.5], 107: [-1.4, -5.0, 5.3], 109: [-1.9, -8.2, 4.3], 127: [-7.7, -2.4, -2.0], 132: [-7.3, 2.9, -2.3], 133: [-1.9, -2.6, 3.8], 136: [-5.1, 7.2, 0.7], 144: [-3.7, -2.4, 3.6], 145: [-3.2, -2.3, 3.8], 146: [-2.2, 4.6, 4.5], 148: [-1.3, 9.3, 4.1], 149: [-3.2, 8.5, 2.8], 150: [-4.1, 8.0, 1.9], 152: [0.0, 9.4, 4.3], 153: [-2.7, -2.3, 3.8], 154: [-2.3, -2.4, 3.7], 155: [-2.0, -2.5, 3.7], 157: [-2.3, -2.9, 3.8], 158: [-2.7, -3.0, 3.9], 159: [-3.2, -3.0, 3.9], 160: [-3.7, -2.9, 3.7], 161: [-4.0, -2.9, 3.5], 162: [-7.6, -4.1, -1.0], 163: [-4.0, -2.5, 3.4], 168: [0.0, -3.3, 5.2], 172: [-5.9, 6.2, -0.6], 173: [-2.0, -2.7, 3.7], 176: [-2.3, 9.0, 3.6], 181: [-1.3, 5.1, 5.2], 185: [-2.3, 4.1, 4.6], 191: [-1.8, 4.1, 4.2], 195: [0.0, -1.1, 6.8], 197: [0.0, -1.7, 6.3], 234: [-7.7, -0.7, -2.4], 246: [-4.3, -2.8, 3.3], 249: [4.3, -2.6, 3.3], 251: [7.1, -5.4, 0.1], 263: [4.4, -2.7, 3.2], 267: [0.7, 3.3, 5.9], 269: [1.4, 3.5, 5.5], 270: [1.9, 3.8, 5.0], 278: [1.6, 0.9, 5.8], 284: [6.3, -6.6, 1.4], 288: [6.7, 4.8, -1.7], 291: [2.5, 4.3, 4.3], 293: [5.0, -4.8, 3.8], 294: [1.6, 1.3, 5.5], 296: [2.8, -5.1, 5.0], 297: [3.5, -8.0, 3.7], 300: [5.7, -4.3, 2.8], 308: [2.2, 4.3, 4.0], 310: [1.5, 4.0, 4.6], 311: [1.0, 4.0, 4.9], 312: [0.5, 4.0, 5.1], 314: [0.7, 5.3, 5.4], 321: [1.8, 4.8, 4.8], 323: [7.5, 1.0, -2.4], 326: [0.6, 2.0, 5.9], 327: [1.4, 1.7, 5.2], 332: [5.1, -7.5, 2.7], 334: [4.0, -5.1, 4.5], 336: [1.4, -5.0, 5.3], 338: [1.9, -8.2, 4.3], 356: [7.7, -2.4, -2.0], 361: [7.3, 2.9, -2.3], 362: [1.9, -2.6, 3.8], 365: [5.1, 7.2, 0.7], 373: [3.7, -2.4, 3.6], 374: [3.2, -2.3, 3.8], 375: [2.2, 4.6, 4.5], 377: [1.3, 9.3, 4.1], 378: [3.2, 8.5, 2.8], 379: [4.1, 8.0, 1.9], 380: [2.7, -2.3, 3.8], 381: [2.3, -2.4, 3.7], 382: [2.0, -2.5, 3.7], 384: [2.3, -2.9, 3.8], 385: [2.7, -3.0, 3.9], 386: [3.2, -3.0, 3.9], 387: [3.7, -2.9, 3.7], 388: [4.0, -2.9, 3.5], 389: [7.6, -4.1, -1.0], 390: [4.0, -2.5, 3.4], 397: [5.9, 6.2, -0.6], 398: [2.0, -2.7, 3.7], 400: [2.3, 9.0, 3.6], 405: [1.3, 5.1, 5.2], 409: [2.3, 4.1, 4.6], 415: [1.8, 4.1, 4.2], 454: [7.7, -0.7, -2.4], 466: [4.3, -2.8, 3.3], 3: [-0.5, -1.0, 6.6], 14: [0.0, 4.5, 5.4], 18: [0.0, 6.1, 5.1], 46: [-5.3, -3.9, 3.4], 52: [-3.7, -4.5, 4.6], 53: [-4.6, -4.3, 4.0], 55: [-1.2, -4.1, 5.1], 65: [-2.6, -4.5, 4.9], 178: [-1.1, 4.5, 5.1], 193: [-0.8, -3.2, 4.9], 196: [-0.5, -1.6, 6.1], 212: [-3.7, 4.5, 3.7], 214: [-4.6, 4.7, 3.0], 248: [0.5, -1.0, 6.6], 276: [5.3, -3.9, 3.4], 282: [3.7, -4.5, 4.6], 283: [4.6, -4.3, 4.0], 285: [1.2, -4.1, 5.1], 295: [2.6, -4.5, 4.9], 402: [1.1, 4.5, 5.1], 417: [0.8, -3.2, 4.9], 419: [0.5, -1.6, 6.1], 432: [3.7, 4.5, 3.7], 434: [4.6, 4.7, 3.0]};

const JAW = [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454];
const BROWS = [[70, 63, 105, 66, 107], [336, 296, 334, 293, 300]] as const;
/** Cada olho começa no canto de dentro e dá a volta. */
const EYES = [[133, 173, 157, 158, 159, 160, 161, 246, 33, 7, 163, 144, 145, 153, 154, 155, 133], [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382, 362]] as const;
const LIDS = [[173, 157, 158, 159, 160, 161, 246], [398, 384, 385, 386, 387, 388, 466]] as const;
const UNDER = [[155, 154, 153, 145, 144, 163, 7], [382, 381, 380, 374, 373, 390, 249]] as const;
const HAIR = [251, 284, 332, 297, 338, 10, 109, 67, 103, 54, 21, 162];
const LIPS = { up: [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291], middle: [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308], low: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291] };
const NOSTRILS = [48, 64, 98, 97, 2, 326, 327, 294, 278];

const curve = (spots: readonly Spot[], step: number, reach: number) => round(even(spots.flatMap(({ x, y }) => [x, y]), step), reach, 2);
const middleOf = (spots: readonly Spot[]) => ({ x: spots.reduce((sum, { x }) => sum + x, 0) / spots.length, y: spots.reduce((sum, { y }) => sum + y, 0) / spots.length });
const spin = (center: Spot, far: number, turns: number, from = 0): Spot[] => Array.from({ length: Math.round(turns * 9) }, (_, at) => ({ x: center.x + Math.cos(from + (at / 9) * Math.PI * 2) * far, y: center.y + Math.sin(from + (at / 9) * Math.PI * 2) * far }));

/** Os traços do rosto que o retrato tem que ter, venha a foto como vier. */
export function facePieces(at: Finder): Stroke[] {
  const eyes = EYES.map((eye) => eye.map(at));
  const line = (spots: readonly Spot[]) => curve(spots, 1.25, 1);
  return [
    ...eyes.map((eye) => line(eye)),
    ...eyes.flatMap((eye) => {
      const [center, open] = [middleOf(eye), Math.abs(eye[4].y - eye[12].y)];
      // Olho fechado não tem pupila.
      return open > 2.4 ? [line(spin(center, Math.max(1, open * 0.3), 2))] : [];
    }),
    ...BROWS.map((brow) => line(brow.map(at))),
    line(NOSTRILS.map(at)),
    ...Object.values(LIPS).map((lip) => line(lip.map(at))),
    line(JAW.map(at)),
  ].filter((stroke) => stroke.length > 8);
}

/** Um rosto inteiro em uma linha, na ordem em que uma mão o faria. Leve o bastante para refazer a cada quadro. */
export function faceLine(at: Finder, { curls = 0, sway = 0 } = {}): Float32Array {
  const [left, right, chin, top] = [at(234), at(454), at(152), at(10)];
  const wide = Math.hypot(right.x - left.x, right.y - left.y);
  const up = { x: (top.x - chin.x) / (Math.hypot(top.x - chin.x, top.y - chin.y) || 1), y: (top.y - chin.y) / (Math.hypot(top.x - chin.x, top.y - chin.y) || 1) };
  const pupil = (which: 0 | 1) => {
    const eye = EYES[which].map(at);
    const open = Math.hypot(eye[4].x - eye[12].x, eye[4].y - eye[12].y);
    return open > wide * 0.028 ? spin(middleOf(eye), open * 0.34, 2.2, which ? Math.PI : 0) : [];
  };
  const hair: Spot[] = HAIR.flatMap((index, turn) => {
    const spot = at(index);
    const part = turn / (HAIR.length - 1);
    const lift = wide * (0.05 + 0.2 * Math.sin(part * Math.PI));
    const base = { x: spot.x + up.x * lift, y: spot.y + up.y * lift };
    if (!curls) return [base];
    const far = wide * (0.088 + 0.026 * Math.sin(turn * 2.3)) * curls;
    const center = { x: base.x + up.x * far * 0.6, y: base.y + up.y * far * 0.6 };
    // Um cacho de mão: a volta abre no caminho e nunca fecha em círculo.
    return spin(center, far, 1.4, Math.PI * (0.5 - part) + Math.sin(sway + turn) * 0.25).map(({ x, y }, at) => {
      const swell = 0.62 + at * 0.055 + 0.1 * Math.sin(at * 1.1 + turn * 1.7);
      return { x: center.x + (x - center.x) * swell, y: center.y + (y - center.y) * swell };
    });
  });
  const go = (...indexes: number[]) => indexes.map(at);
  return curve(
    [
      ...go(...JAW),
      ...go(356, 389),
      ...hair,
      ...go(127),
      // Sobrancelha e olho de um lado, a ponte do nariz, e o outro lado.
      ...go(...BROWS[0]),
      ...EYES[0].map(at),
      ...pupil(0),
      ...go(133, 168),
      ...go(...BROWS[1]),
      ...go(263),
      ...[...EYES[1].slice(8), ...EYES[1].slice(1, 9)].map(at),
      ...pupil(1),
      ...go(362, 6, 197, 195, 5, 4),
      ...go(278, 294, 327, 326, 2, 97, 98, 64, 48, 98, 97, 2),
      ...go(0, 267, 269, 270, 409, 291),
      ...go(...LIPS.middle.toReversed()),
      ...go(...LIPS.low),
      ...go(375, 321, 405, 314, 17),
    ],
    wide * 0.012,
    2,
  );
}

/** O rosto de ninguém, virado para um lado. `yaw` e `pitch` em radianos; `shut` fecha os olhos; `smile` vai de -1 a 1. */
export function nobody({ yaw, pitch, shut = 0, smile = 0, gape = 0 }: { yaw: number; pitch: number; shut?: number; smile?: number; gape?: number }): Finder {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  const lids = new Map<number, number>();
  LIDS.forEach((lid, side) => lid.forEach((index, at) => lids.set(index, UNDER[side][at])));
  return (index) => {
    let [x, y, z] = NOBODY[index];
    const under = lids.get(index);
    // Olhos um pouco mais abertos que os do modelo, que quase dormem.
    if (under !== undefined) y += -0.3 + (NOBODY[under][1] - y + 0.3) * shut;
    // A boca puxa pelos cantos, e o queixo desce com o espanto.
    const mouth = Math.exp(-(((y - 4) / 1.9) ** 2)) * Math.min(1, Math.abs(x) / 2.4);
    y -= mouth * smile * 0.95;
    x += Math.sign(x) * mouth * smile * 0.35;
    if (y > 4.1 && z > 2) y += gape * Math.min(1, (y - 4.1) / 0.8) * 1.5;
    [x, z] = [x * cy + z * sy, z * cy - x * sy];
    [y, z] = [y * cp - z * sp, z * cp + y * sp];
    // Um pouco de perspectiva: o nariz chega mais perto do que as orelhas.
    const near = 30 / (30 - z);
    return { x: x * near, y: y * near };
  };
}
