"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { PipoStage } from "@/components/pipo/pipo-stage";
import { usePathname } from "@/i18n/navigation";
import { LOOP, readingTime, STILL, type Place } from "@/lib/pipo/story";
import { useAwake, useReducedMotion } from "@/lib/pipo/use-awake";

const PLACES: Place[] = ["stock", "menu"];

/** O Pipo no cartão da home: a cena anda sozinha e recomeça. Para fora da vista, com a pausa e com uma tela aberta. */
export function PipoCard() {
  const t = useTranslations("demos.pipo");
  const ref = useRef<HTMLDivElement>(null);
  const home = usePathname() === "/";
  const awake = useAwake(ref) && home;
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  const beat = LOOP[reduced ? STILL : at];

  useEffect(() => {
    if (!awake) return;
    const { ms, line } = LOOP[at];
    const timer = setTimeout(() => setAt((at + 1) % LOOP.length), ms ?? readingTime(line ? t(`lines.${line}`) : ""));
    return () => clearTimeout(timer);
  }, [awake, at, t]);

  return (
    <div ref={ref} className="h-full px-3 pt-3 sm:px-4 sm:pt-4">
      <p className="sr-only">{t("scene")}</p>
      <div aria-hidden className="h-full">
        <PipoStage beat={beat} places={PLACES} awake={awake} compact />
      </div>
    </div>
  );
}
