"use client";

import { useRef, useState, type PointerEvent } from "react";
import { ArrowUpRight } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { site } from "@/lib/site";
import type { Contributions } from "@/lib/github/contributions";

const TONES = ["var(--surface)", "var(--map-1)", "var(--map-2)", "var(--map-3)", "var(--map-4)"];
const DAY = 86_400_000;
/** Lado do quadradinho mais o espaço, em px. */
const CELL = 14;
const TIP_HALF = 92;

/** A semana é uma faixa de cores e a grade recorta os quadradinhos: um elemento por dia pesava em todo movimento da página. */
const strip = (week: string) => `linear-gradient(${[...week].map((level, row) => `${TONES[Number(level)]} ${row * CELL}px ${(row + 1) * CELL}px`).join(",")})`;

type Spot = { day: number; x: number; y: number; tip: number };

export function GithubMap({ start, levels, counts }: Contributions) {
  const t = useTranslations("home");
  const format = useFormatter();
  const grid = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const weeks = Array.from({ length: Math.ceil(levels.length / 7) }, (_, week) => levels.slice(week * 7, week * 7 + 7));

  // O dia sai da posição do cursor: um ouvinte só, e o cartão inteiro continua sendo o link.
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch" || !grid.current) return;
    const card = event.currentTarget.getBoundingClientRect();
    const map = grid.current.getBoundingClientRect();
    const visible = grid.current.parentElement!.getBoundingClientRect();
    const week = Math.floor((event.clientX - map.left) / CELL);
    const row = Math.floor((event.clientY - map.top) / CELL);
    const day = week * 7 + row;
    if (event.clientX < visible.left || week < 0 || week >= weeks.length || row < 0 || row > 6 || day >= counts.length) return setSpot(null);
    if (day === spot?.day) return;
    const x = map.left + week * CELL - card.left - event.currentTarget.clientLeft;
    const center = x + CELL / 2 - 1.5;
    setSpot({ day, x, y: map.top + row * CELL - card.top - event.currentTarget.clientTop, tip: Math.min(card.width - TIP_HALF, Math.max(TIP_HALF, center)) });
  };

  return (
    <article
      className="card group bento-wide rise z-3 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 overflow-visible! px-6 py-3.5"
      style={{ "--i": 10 } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setSpot(null)}
    >
      <div className="min-w-56 flex-1">
        <h2 className="text-lg tracking-tight">
          <a href={site.github} className="card-link">
            {t("github.title", { count: total })}
            <ArrowUpRight aria-hidden className="ml-1.5 inline size-4.5 -translate-x-1.5 translate-y-1 opacity-0 transition duration-400 ease-out-expo group-hover:translate-0 group-hover:opacity-100" />
          </a>
        </h2>
        <p className="mt-1 text-sm text-soft">{t("github.year")}</p>
      </div>
      {/* Alinhado à direita: quando falta espaço, somem os meses mais antigos. */}
      <div role="img" aria-label={t("github.map")} className="flex max-w-full justify-end overflow-hidden">
        <div ref={grid} className="map-grid flex flex-none">
          {weeks.map((week, at) => (
            <div key={at} className="week w-3.5" style={{ "--week": at, height: week.length * CELL, backgroundImage: strip(week) } as React.CSSProperties} />
          ))}
        </div>
      </div>
      {spot && (
        <div aria-hidden className="pointer-events-none absolute left-0 top-0 z-2">
          <span className="tip-move absolute size-[15px] rounded-[5px] border-2 border-ink" style={{ translate: `${spot.x - 2}px ${spot.y - 2}px` }} />
          <div className="tip-move absolute" style={{ translate: `${spot.tip}px ${spot.y - 10}px` }}>
            <div className="tip w-max -translate-x-1/2 -translate-y-full rounded-xl bg-ink px-3 py-2 text-center leading-tight text-page">
              <p className="text-sm font-medium">{t("github.count", { count: counts[spot.day] })}</p>
              <p className="mt-0.5 text-xs opacity-75">
                {format.dateTime(new Date(Date.parse(start) + spot.day * DAY), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
              </p>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
