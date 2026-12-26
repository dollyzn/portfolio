import type { WorldId } from "../progress";
import { buildBlocks } from "./blocks";
import { buildCity } from "./city";
import { buildRange } from "./range";
import { buildRoom } from "./room";
import { buildSea } from "./sea";
import { buildStation } from "./station";
import type { World, WorldContext } from "./world";

export { disposeTree, type World, type WorldEvent } from "./world";
export const BUILD_WORLD: Record<WorldId, (context: WorldContext) => World> = { sala: buildRoom, mar: buildSea, blocos: buildBlocks, cidade: buildCity, pista: buildRange, estacao: buildStation };
