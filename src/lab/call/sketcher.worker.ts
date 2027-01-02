import type { Spot } from "../oneline/face.ts";
import { sketchOf } from "../oneline/sketch.ts";
import { traitsOf, type Scene } from "../oneline/traits.ts";
import { thin } from "./dolls.ts";
import { pick, type Portrait } from "./points.ts";

const scope = self as unknown as { onmessage: ((event: MessageEvent<Scene>) => void) | null; postMessage(made: Portrait): void };

/** O que desce quando a boca abre. */
const LOWER = [14, 178, 402, 87, 317, 88, 318, 95, 324, 17, 181, 405, 84, 314, 91, 321, 18, 146, 375];

/** A mesma pessoa, com a boca entreaberta: o desenho ganha os dois lábios, e fechada eles viram uma linha só. */
function ajar(face: readonly Spot[]): Spot[] {
  const [top, chin] = [face[10], face[152]];
  const down = { x: (chin.x - top.x) * 0.05, y: (chin.y - top.y) * 0.05 };
  const open = Math.hypot(face[13].x - face[14].x, face[13].y - face[14].y) / Math.hypot(chin.x - top.x, chin.y - top.y);
  const out = [...face];
  if (open < 0.05) for (const index of LOWER) out[index] = { x: face[index].x + down.x, y: face[index].y + down.y };
  return out;
}

scope.onmessage = ({ data }) => {
  const traits = traitsOf(data);
  const face = ajar(data.face);
  scope.postMessage({ ...thin(sketchOf({ face, width: data.width }, traits, "loose")), face: pick((index) => face[index]) });
};
