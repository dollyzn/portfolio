"use client";

import { useSyncExternalStore } from "react";
import { readSeason, subscribeSeason } from "./season";

/** A época no relógio de quem visita. No servidor não há como saber: começa sem festa. */
export const useSeason = () => useSyncExternalStore(subscribeSeason, readSeason, () => null);
