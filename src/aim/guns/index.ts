import type { GunId } from "../progress";
import type { Gun } from "./kit";
import { buildRifle, buildSmg, buildSniper } from "./long";
import { buildPistol } from "./pistol";

export type { Gun } from "./kit";
export const BUILD_GUN: Record<GunId, () => Gun> = { pistol: buildPistol, smg: buildSmg, rifle: buildRifle, sniper: buildSniper };
