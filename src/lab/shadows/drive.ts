import type { Act } from "./beasts.ts";
import type { Beast } from "./hands.ts";
import type { Reading } from "./poses.ts";

const clamp = (value: number, from = 0, to = 1) => Math.max(from, Math.min(to, value));
const mean = (reading: Reading) => reading.up.reduce((sum, up) => sum + up, 0) / 4;

/**
 * Enquanto a pessoa segura a pose, ela é o bicho: cada dedo mexe uma parte dele. Vale a diferença
 * para a mão do momento em que ele nasceu, para servir a qualquer tamanho e jeito de mão.
 */
export function driveOf(beast: Beast, now: readonly Reading[], born: readonly Reading[]): Partial<Act> {
  const [one, other = one] = now;
  const [was, wasOther = was] = born;
  switch (beast) {
    case "rabbit":
      return { a: clamp((one.split - was.split) / 16, -1, 1), b: clamp((0.86 - one.up[1]) * 2.6) - clamp((0.86 - one.up[0]) * 2.6), open: clamp(((one.up[2] + one.up[3]) / 2 - 0.12) * 2.2), head: clamp((one.lean - was.lean) / 60, -0.4, 0.4) };
    case "bird":
      return { a: clamp((mean(one) - 0.66) * 3, -1, 1), open: clamp((one.pinch - 0.2) * 1.6) };
    case "ox":
      return { a: clamp((was.up[0] - one.up[0]) * 2.4 + (one.spread - was.spread) / 24, -1, 1), b: clamp((was.up[3] - one.up[3]) * 2.4 + (one.spread - was.spread) / 24, -1, 1), open: clamp(((one.up[1] + one.up[2]) / 2 - 0.12) * 2), head: clamp((one.lean - was.lean) / 50, -0.5, 0.6) };
    case "dog":
      return { open: clamp((one.spread - was.spread - 3) / 16 + clamp((0.9 - one.up[3]) * 1.6)), a: clamp(one.thumb * 1.5 - 0.2), wag: 0.8 };
    case "giraffe":
      return { a: clamp((was.up[0] - one.up[0]) * 2.6, -0.3, 1.4), open: clamp((one.up[1] - 0.15) * 1.8), head: clamp((Math.abs(one.lean) - Math.abs(was.lean)) / 70, -0.2, 0.5) };
    case "turtle":
      return { a: clamp(0.15 + (one.thumb - was.thumb) * 2.4 + (mean(one) - mean(was)) * 3, -1, 1), open: clamp((mean(one) - 0.35) * 2) };
    case "owl":
      return { a: clamp((mean(one) + mean(other) - 1.3) * 1.6 + (Math.abs(was.lean) + Math.abs(wasOther.lean) - Math.abs(one.lean) - Math.abs(other.lean)) / 50, -1, 1), head: clamp((one.heart.y - other.heart.y) / (one.palm * 1.4), -0.8, 0.8), open: clamp((one.pinch + other.pinch - 0.3) * 1.2) };
    case "crab":
      return { a: clamp((one.split - 5) / 20), b: clamp((other.split - 5) / 20), open: clamp((one.up[2] + other.up[2]) * 0.8 - 0.1) };
    case "snail": {
      const horns = one.up[0] + one.up[1] > other.up[0] + other.up[1] ? one : other;
      return { a: clamp(horns.up[0] * 2 - 1, -1, 1), b: clamp(horns.up[1] * 2 - 1, -1, 1), low: clamp((1.1 - horns.up[0] - horns.up[1]) * 0.9) };
    }
    case "whale":
      return { a: clamp((Math.abs(one.lean) - Math.abs(was.lean)) / 24 + (one.heart.y - other.heart.y - (was.heart.y - wasOther.heart.y)) / one.palm, -1, 1), open: clamp((0.95 - mean(other)) * 2.4), head: clamp((Math.abs(wasOther.lean) - Math.abs(other.lean)) / 40, -0.6, 0.6) };
  }
}

/** O mesmo, para quem usa cursor, toque ou teclado: o embalo do movimento e um botão fazem o papel dos dedos. */
export function driveByHand(beast: Beast, time: number, speed: { x: number; y: number }, squeeze: number): Partial<Act> {
  const sway = clamp(speed.y / 700, -1, 1);
  const open = Math.max(squeeze, Math.max(0, Math.sin(time * 2.1)) ** 6 * 0.5);
  const beat = Math.sin(time * (beast === "owl" ? 5 : 8));
  switch (beast) {
    case "bird":
    case "owl":
      return { a: clamp(beat * (0.55 + Math.abs(sway) * 0.45) + sway * 0.4, -1, 1), open, head: clamp(speed.x / 1600, -0.4, 0.4) };
    case "crab":
      return { a: clamp(open + Math.sin(time * 3) * 0.3), b: clamp(open + Math.cos(time * 2.6) * 0.3), open };
    case "snail":
      return { a: clamp(0.6 - squeeze * 1.6 + sway, -1, 1), b: clamp(0.6 - squeeze * 1.2 - sway, -1, 1), open: open * 0.5 };
    case "turtle":
      return { a: clamp(0.8 - Math.abs(speed.x) / 900 - squeeze * 0.2, -1, 1), open };
    case "giraffe":
      return { a: clamp(0.1 + squeeze * 0.9 + sway, -0.3, 1.2), open };
    case "whale":
      return { a: Math.sin(time * 1.7) * 0.8, open: squeeze, head: clamp(sway, -0.5, 0.5) };
    default:
      return { a: clamp(sway + squeeze * 0.5 + Math.sin(time * 1.4) * 0.12, -1, 1), b: clamp(-sway * 0.6, -1, 1), open, wag: 0.9 };
  }
}
