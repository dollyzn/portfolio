import type { GunId } from "../progress";
import type { Detail, Gun } from "./kit";
import { buildRifle, buildSmg, buildSniper } from "./long";
import { buildPistol } from "./pistol";

export type { Gun } from "./kit";
export const BUILD_GUN: Record<GunId, (detail?: Detail) => Gun> = { pistol: buildPistol, smg: buildSmg, rifle: buildRifle, sniper: buildSniper };
