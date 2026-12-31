"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { SENSE_ICONS } from "@/components/lab/sense-icons";
import { useRouter } from "@/i18n/navigation";
import { EXPERIMENTS, sensesOf, type ExperimentId, type SenseId } from "@/lab/experiments";
import { spansOf } from "@/lab/rows";
import { lookAround, surpriseOf } from "@/lab/surprise";
import { ENOUGH, trailStore, usedOf } from "@/lab/trail";

const Keepsakes = dynamic(() => import("./keepsakes"), { ssr: false });
const FILTERS = ["all", "camera", "microphone", "motion", "location", "none"] as const;
type Filter = (typeof FILTERS)[number];

/** Quem abre um experimento e volta encontra o filtro onde deixou. */
let kept: Filter = "all";

/** Os cartões vêm prontos do servidor; aqui só se escolhe quais aparecem e quais se mexem. */
export function Gallery({ cards, titles }: { cards: Record<ExperimentId, ReactNode>; titles: Record<ExperimentId, string> }) {
  const t = useTranslations("lab");
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>(kept);
  const list = useRef<HTMLUListElement>(null);
  const trail = useSyncExternalStore(trailStore.subscribe, trailStore.read, trailStore.none);
  const used = useMemo(() => usedOf(trail), [trail]);
  const shown = EXPERIMENTS.filter((one) => filter === "all" || (sensesOf(one) as SenseId[]).includes(filter));
  const spans = spansOf(shown.length);

  useEffect(() => {
    const watch = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => target.toggleAttribute("data-live", isIntersecting)), { rootMargin: "40px" });
    list.current?.querySelectorAll(".lab-poster").forEach((poster) => watch.observe(poster));
    return () => watch.disconnect();
  }, [filter]);

  const surprise = async () => {
    const id = surpriseOf(trailStore.read(), await lookAround());
    router.push(EXPERIMENTS.find((one) => one.id === id)!.path, { scroll: false });
  };
  return (
    <>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
        <button type="button" onClick={() => void surprise()} className="button button-primary">
          <Sparkles aria-hidden className="size-5" />
          {t("gallery.surprise")}
        </button>
        <div role="group" aria-label={t("gallery.filter")} className="lab-filter">
          {FILTERS.map((one) => {
            const Icon = one === "all" || one === "none" ? null : SENSE_ICONS[one];
            return (
              <button
                key={one}
                type="button"
                aria-pressed={filter === one}
                onClick={() => {
                  kept = one;
                  setFilter(one);
                }}
                className="flex items-center gap-2"
              >
                {Icon && <Icon aria-hidden className="size-4" />}
                {one === "all" ? t("gallery.all") : one === "none" ? t("noSense") : t(`senses.${one}.name`)}
              </button>
            );
          })}
        </div>
      </div>
      <p role="status" className="sr-only">
        {t("gallery.count", { count: shown.length })}
      </p>
      {used.length >= ENOUGH && <Keepsakes used={used} titles={titles} />}
      <ul ref={list} className="lab-gallery mt-10">
        {shown.map(({ id }, at) => (
          <li key={id} data-span={spans[at]} style={{ "--span": spans[at] } as CSSProperties} className="lab-item group relative">
            {cards[id]}
          </li>
        ))}
      </ul>
    </>
  );
}
