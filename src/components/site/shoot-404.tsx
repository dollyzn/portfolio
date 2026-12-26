"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const DIGITS = ["4", "0", "4"];

/** O 404 é o alvo. Quem não quiser atirar segue lendo a página. */
export function Shoot404() {
  const t = useTranslations("notFound");
  const [down, setDown] = useState<number[]>([]);
  const [time, setTime] = useState<number | null>(null);
  const start = useRef(0);

  const hit = (at: number, now: number) => {
    if (down.includes(at)) return;
    if (!down.length) start.current = now;
    const next = [...down, at];
    setDown(next);
    if (next.length === DIGITS.length) setTime(Math.round(now - start.current));
  };

  return (
    <div className="w-full">
      <div role="group" aria-label={t("targets")} className="flex cursor-crosshair gap-[0.06em] text-[clamp(7rem,24*var(--vw),17rem)] font-medium leading-[0.85] tracking-[-0.06em]">
        {DIGITS.map((digit, at) => (
          <button
            key={at}
            type="button"
            aria-label={t("shoot", { digit, number: at + 1 })}
            aria-disabled={down.includes(at)}
            onPointerDown={(event) => hit(at, event.timeStamp)}
            onClick={(event) => hit(at, event.timeStamp)}
            className={cn("cursor-crosshair select-none transition-[transform,opacity,color] duration-500 ease-out-expo hover:text-accent", down.includes(at) && "shot-down")}
          >
            {digit}
          </button>
        ))}
      </div>
      <p role="status" className="mt-9 min-h-7 font-mono text-soft">
        {time !== null && t("cleared", { time })}
      </p>
    </div>
  );
}
