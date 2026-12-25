import type { HeldId } from "../progress";
import type { Detail, Gun } from "./kit";
import { buildKnife } from "./knife";
import { buildRifle, buildSmg, buildSniper } from "./long";
import { buildPistol } from "./pistol";

export type { Gun } from "./kit";
export const BUILD_GUN: Record<HeldId, (detail?: Detail) => Gun> = { pistol: buildPistol, smg: buildSmg, rifle: buildRifle, sniper: buildSniper, knife: buildKnife };
