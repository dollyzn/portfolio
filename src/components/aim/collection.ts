"use client";

import { useFormatter, useTranslations } from "next-intl";
import { rankOf, RARITY, SKIN_IDS, timed, type GunId, type Rarity } from "@/aim/progress";
import { useProgress } from "@/aim/store";
import { useSeason } from "@/lib/use-season";

export const TONE: Record<Rarity, string> = { comum: "#97a3b6", rara: "#5b9dff", epica: "#b98aff", secreta: "#ff7d6e", limitada: "#ffd24a" };

/** Toda skin que dá para ver hoje: as de festa só aparecem na época, ou para quem já ganhou. */
export function useSkins() {
  const season = useSeason();
  const { open } = useProgress();
  return SKIN_IDS.filter((id) => season || RARITY[id] !== "limitada" || open.includes(id));
}

/** A patente e o melhor resultado com uma arma, por escrito. `null` para quem ainda não jogou com ela. */
export function useRecord() {
  const t = useTranslations("aim");
  const format = useFormatter();
  const { records } = useProgress();
  return (gun: GunId) => {
    const value = records[gun];
    if (value === undefined) return null;
    const written = timed(gun) ? t("ms", { time: Math.round(value) }) : format.number(value, { style: "percent" });
    return `${t(`rank.${rankOf(gun, value).id}`)}, ${written.replace(" ", "\u00a0")}`;
  };
}
