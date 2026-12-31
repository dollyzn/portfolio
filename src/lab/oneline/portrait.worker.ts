import { LOOKS, strokesOf, type LookId, type Stroke } from "./strokes";
import { threadOf } from "./thread";
import { weigh, type Mark, type Plate } from "./weigh";

export type Order = { plate: Plate; pieces: Stroke[]; marks: Mark[]; look: LookId };
const scope = self as unknown as { onmessage: ((event: MessageEvent<Order>) => void) | null; postMessage(line: Float32Array): void };

scope.onmessage = ({ data: { plate, pieces, marks, look } }) => {
  const weights = weigh(plate, marks);
  scope.postMessage(threadOf(strokesOf({ weights, light: plate.light, width: plate.width, height: plate.height }, LOOKS[look], pieces), plate.width, plate.height));
};
