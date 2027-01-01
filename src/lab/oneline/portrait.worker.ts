import { facePieces } from "./face";
import type { Drawings } from "./portrait";
import { sketchOf, STYLES, type Drawn } from "./sketch";
import { LOOKS, strokesOf, type LookId, type Stroke } from "./strokes";
import { threadOf } from "./thread";
import { traitsOf, type Scene } from "./traits";
import { weigh, type Mark, type Plate } from "./weigh";

export type Order = { kind: "face"; scene: Scene } | { kind: "thing"; plate: Plate };
const scope = self as unknown as { onmessage: ((event: MessageEvent<Order>) => void) | null; postMessage(drawn: Drawings): void };

/** Segue a luz da foto, traço por traço. `pieces` são os que não podem faltar, e `marks`, onde olhar com mais cuidado. */
function hatch(plate: Plate, pieces: Stroke[] = [], marks: Mark[] = []) {
  const weights = weigh(plate, marks);
  return (look: LookId): Drawn => {
    const line = threadOf(strokesOf({ weights, light: plate.light, width: plate.width, height: plate.height }, LOOKS[look], pieces), plate.width, plate.height);
    return { line, force: new Float32Array(line.length / 2).fill(look === "full" ? 0.48 : 0.65) };
  };
}

/** O rosto pelo caminho da foto: olhos e boca primeiro, e o resto pela luz. */
function hatchFace({ width, height, light, face, parts }: Scene) {
  const at = (index: number) => face[index];
  const wide = Math.hypot(at(454).x - at(234).x, at(454).y - at(234).y);
  const spot = (a: number, b: number, far: number, loud: number): Mark => ({ x: (at(a).x + at(b).x) / 2, y: (at(a).y + at(b).y) / 2, far: wide * far, loud });
  const person = light.map((_, spot) => Math.min(1, parts.hair[spot] + parts.skin[spot] + parts.cloth[spot] + parts.other[spot]));
  const mask = person.reduce((sum, part) => sum + part, 0) > light.length * 0.06 ? person : null;
  return hatch({ width, height, light, mask }, facePieces(at), [spot(33, 133, 0.14, 1.5), spot(362, 263, 0.14, 1.5), spot(61, 291, 0.2, 1.3), spot(48, 278, 0.12, 1.2)]);
}

function versions(order: Order): Drawings {
  if (order.kind === "thing") {
    const make = hatch(order.plate);
    return { least: make("least"), loose: make("loose"), rich: make("rich"), full: make("full") };
  }
  const traits = traitsOf(order.scene);
  const [least, loose, rich] = STYLES.map((style) => sketchOf(order.scene, traits, style));
  return { least, loose, rich, full: hatchFace(order.scene)("full") };
}

scope.onmessage = ({ data }) => scope.postMessage(versions(data));
