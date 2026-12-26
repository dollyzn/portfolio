"use client";

import { useFormatter, useTranslations } from "next-intl";
import { rankOf, RARITY, SKIN_IDS, sortSkins, timed, type GunId, type Rarity } from "@/aim/progress";
import { useProgress } from "@/aim/store";
import { useSeason } from "@/lib/use-season";

export const TONE: Record<Rarity, string> = { comum: "#97a3b6", rara: "#5b9dff", epica: "#b98aff", secreta: "#ff7d6e", limitada: "#ffd24a" };

/** Toda skin que dá para ver hoje, já arrumada: as de festa só aparecem na época, ou para quem já ganhou. */
export function useSkins() {
  const season = useSeason();
  const progress = useProgress();
  const { owned, missing } = sortSkins(SKIN_IDS.filter((id) => season || RARITY[id] !== "limitada" || progress.open.includes(id)), progress);
  return { owned, missing, all: [...owned, ...missing] };
}

/** O melhor resultado com uma arma, por escrito. `null` para quem ainda não jogou com ela. */
export function useScore() {
  const t = useTranslations("aim");
  const format = useFormatter();
  const { records } = useProgress();
  return (gun: GunId) => {
    const value = records[gun];
    if (value === undefined) return null;
    return (timed(gun) ? t("ms", { time: Math.round(value) }) : format.number(value, { style: "percent" })).replace(" ", "\u00a0");
  };
}

/** A patente e o melhor resultado com uma arma, por escrito. `null` para quem ainda não jogou com ela. */
export function useRecord() {
  const t = useTranslations("aim");
  const score = useScore();
  const { records } = useProgress();
  return (gun: GunId) => {
    const value = records[gun];
    return value === undefined ? null : `${t(`rank.${rankOf(gun, value).id}`)}, ${score(gun)}`;
  };
}
