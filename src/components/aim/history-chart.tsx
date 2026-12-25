"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { timed, type GunId } from "@/aim/progress";

/** As últimas rodadas com esta arma, da mais antiga à de agora. */
export function HistoryChart({ gun, rounds }: { gun: GunId; rounds: number[] }) {
  const t = useTranslations("aim");
  const format = useFormatter();
  const [over, setOver] = useState<number | null>(null);
  const written = (value: number) => (timed(gun) ? t("ms", { time: Math.round(value) }) : format.number(value, { style: "percent" }));
  const low = Math.min(...rounds);
  const high = Math.max(...rounds);
  const room = (high - low || high || 1) * 0.12;
  const spots = rounds.map((value, at) => ({ x: (at / Math.max(1, rounds.length - 1)) * 100, y: 100 - ((value - low + room) / (high - low + room * 2)) * 100 }));
  const at = over ?? rounds.length - 1;

  return (
    <>
      <p aria-hidden className="mb-2 flex flex-wrap justify-between gap-x-4 whitespace-nowrap text-sm text-soft">
        <span>{t(timed(gun) ? "history.less" : "history.more")}</span>
        <span className="tabular-nums text-ink">{over === null ? t("history.now", { value: written(rounds[at]) }) : t("history.item", { number: at + 1, value: written(rounds[at]) })}</span>
      </p>
      <div aria-hidden onPointerLeave={() => setOver(null)} className="relative h-16 border-b border-[#ffffff40]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <polyline points={spots.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute size-2.5 -translate-1/2 rounded-full bg-accent ring-2 ring-[#0b0d11]" style={{ left: `${spots[at].x}%`, top: `${spots[at].y}%` }} />
        <div className="absolute inset-0 flex">
          {rounds.map((_, index) => (
            <span key={index} onPointerEnter={() => setOver(index)} onPointerDown={() => setOver(index)} className="h-full flex-1" />
          ))}
        </div>
      </div>
      <ol className="sr-only">
        {rounds.map((value, index) => (
          <li key={index}>{t("history.item", { number: index + 1, value: written(value) })}</li>
        ))}
      </ol>
    </>
  );
}
