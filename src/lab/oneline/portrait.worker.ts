import type { Drawings } from "./portrait";
import { sketchOf, STYLES, type Drawn } from "./sketch";
import { LOOKS, strokesOf } from "./strokes";
import { threadOf } from "./thread";
import { traitsOf, type Scene } from "./traits";
import { weigh, type Plate } from "./weigh";

export type Order = { kind: "face"; scene: Scene } | { kind: "thing"; plate: Plate };
const scope = self as unknown as { onmessage: ((event: MessageEvent<Order>) => void) | null; postMessage(drawn: Drawings): void };

function hatch(plate: Plate) {
  const weights = weigh(plate);
  return (look: keyof typeof LOOKS): Drawn => {
    const line = threadOf(strokesOf({ weights, light: plate.light, width: plate.width, height: plate.height }, LOOKS[look]), plate.width, plate.height);
    return { line, force: new Float32Array(line.length / 2).fill(0.65) };
  };
}

scope.onmessage = ({ data }) => {
  const make = data.kind === "face" ? ((traits) => (style: (typeof STYLES)[number]) => sketchOf(data.scene, traits, style))(traitsOf(data.scene)) : hatch(data.plate);
  scope.postMessage(Object.fromEntries(STYLES.map((style) => [style, make(style)])) as Drawings);
};
