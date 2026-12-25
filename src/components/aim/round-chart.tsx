"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { scoreOf, timed, type RoundResult } from "@/aim/progress";
import { cn } from "@/lib/utils";

/** A rodada em barras, na ordem em que aconteceu, com a média tracejada. */
export function RoundChart({ result }: { result: RoundResult }) {
  const t = useTranslations("aim");
  const format = useFormatter();
  const [over, setOver] = useState<number | null>(null);
  const { gun, series } = result;
  const inTime = timed(gun);
  const average = scoreOf(result);
  const top = inTime ? Math.max(1, ...series.map((value) => value ?? 0)) : 1;
  const written = (value: number | null) => (value === null ? t("chart.lost") : inTime ? t("ms", { time: Math.round(value) }) : format.number(value, { style: "percent" }));
  const line = (value: number | null, at: number) => `${t(`chart.${gun}.item`, { number: at + 1 })}: ${written(value)}`;

  return (
    <figure className="pointer-events-auto mb-6 max-w-[26rem]">
      <figcaption className="mb-2 flex flex-wrap justify-between gap-x-4 whitespace-nowrap text-sm text-soft">
        <span>{t(`chart.${gun}.title`)}</span>
        <span aria-hidden className="flex items-center gap-2 tabular-nums text-ink">
          {over !== null ? (
            line(series[over], over)
          ) : average !== null ? (
            <>
              <span className="w-5 border-t-[1.5px] border-dashed border-white/70" />
              {t("chart.average", { value: written(average) })}
            </>
          ) : null}
        </span>
      </figcaption>
      <div aria-hidden onPointerLeave={() => setOver(null)} className="relative flex h-16 border-b border-[#ffffff40]">
        {series.map((value, at) => (
          <div key={at} onPointerEnter={() => setOver(at)} onPointerDown={() => setOver(at)} className="flex h-full max-w-6.5 flex-1 items-end px-px">
            <span
              className={cn("bar w-full rounded-t-sm", value === null ? "bg-quiet" : "bg-accent", over !== null && over !== at && "opacity-45")}
              style={{ height: value === null ? 3 : `${Math.max(4, (value / top) * 100)}%`, animationDelay: `${at * 18}ms` }}
            />
          </div>
        ))}
        {average !== null && (
          <div className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-white/70" style={{ bottom: `${Math.min(1, average / top) * 100}%` }} />
        )}
      </div>
      <ol className="sr-only">
        {series.map((value, at) => (
          <li key={at}>{line(value, at)}</li>
        ))}
      </ol>
    </figure>
  );
}
