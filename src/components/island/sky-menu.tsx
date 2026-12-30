"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Clock, Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, LocateFixed, MapPin, Moon, Sun, Sunrise, Sunset, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Kind } from "@/island/weather";
import { cn } from "@/lib/utils";

/** As horas para espiar, no dia do céu, que nasce às 6 e se põe às 18. `null` é a de verdade. */
export const HOURS = [
  { id: "now", hour: null, icon: Clock },
  { id: "sunrise", hour: 6.2, icon: Sunrise },
  { id: "noon", hour: 12, icon: Sun },
  { id: "sunset", hour: 17.75, icon: Sunset },
  { id: "night", hour: 19.9, icon: Moon },
] as const satisfies { id: string; hour: number | null; icon: LucideIcon }[];
export type HourId = (typeof HOURS)[number]["id"];
export type Where = "brasilia" | "asking" | "here";
export type Trouble = "denied" | "failed";

const ICONS: Record<Kind, LucideIcon> = { clear: Sun, partly: CloudSun, cloudy: Cloud, rain: CloudRain, storm: CloudLightning, snow: CloudSnow, fog: CloudFog };

type Props = {
  ready: boolean;
  /** "14:32", do lugar escolhido. */
  time: string | null;
  night: boolean;
  temperature: number | null;
  /** O tempo que está na cena, e o que a pessoa escolheu espiar. */
  kind: Kind | null;
  peek: Kind | null;
  hour: HourId;
  where: Where;
  /** O que deu errado na última vez que a pessoa pediu o clima de onde está. */
  trouble: Trouble | null;
  onHour(id: HourId): void;
  onPeek(kind: Kind | null): void;
  onBrasilia(): void;
  onHere(): void;
};

const option = "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-xs text-soft transition-colors duration-150 hover:bg-surface hover:text-ink aria-pressed:bg-ink aria-pressed:text-page";

/** O tempo de agora em um botão só; dentro dele, de onde vem e o que mais dá para ver. */
export function SkyMenu({ ready, time, night, temperature, kind, peek, hour, where, trouble, onHour, onPeek, onBrasilia, onHere }: Props) {
  const t = useTranslations("demos.island.sky");
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const shown = peek ?? kind;
  const Now = shown === "clear" && night ? Moon : shown ? ICONS[shown] : Clock;
  const here = where === "here";
  const place = t(here ? "yours" : "brasilia");

  return (
    <div
      ref={root}
      className="absolute left-3 top-3.5 z-2 sm:left-6 sm:top-5.5 lg:left-auto lg:right-20"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        // Este Esc fecha só o menu, e não a tela.
        event.preventDefault();
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        disabled={!ready}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 items-center gap-2 rounded-full border bg-raised px-4 text-[0.9375rem] tabular-nums transition-colors hover:border-quiet"
      >
        <Now aria-hidden className="size-4.5" />
        <span className="sr-only">{t("button")}: </span>
        {temperature !== null && !peek && <span className="font-medium">{temperature}°</span>}
        {shown && <span className="sr-only">{t(`kinds.${shown}`)}</span>}
        <span className="text-soft max-sm:hidden">{place}</span>
        <span className="text-soft">{time}</span>
        <ChevronDown aria-hidden className={cn("size-4 text-soft transition-transform duration-200", open && "rotate-180")} />
      </button>

      <div
        id={id}
        hidden={!open}
        className="island-pop absolute left-0 top-full mt-2 max-h-[calc(100svh-9rem)] w-[min(21rem,calc(100vw-5rem))] overflow-y-auto rounded-3xl border bg-raised p-3 lg:left-auto lg:right-0"
      >
        <div role="group" aria-label={t("where")} className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
          <button type="button" aria-pressed={where === "brasilia"} onClick={onBrasilia} className="island-tab">
            <MapPin aria-hidden className="size-4 flex-none max-[22.5rem]:hidden" />
            {t("brasilia")}
          </button>
          <button type="button" aria-pressed={where !== "brasilia"} aria-busy={where === "asking"} onClick={onHere} className="island-tab">
            <LocateFixed aria-hidden className={cn("size-4 flex-none max-[22.5rem]:hidden", where === "asking" && "motion-safe:animate-pulse")} />
            {t("here")}
          </button>
        </div>
        <p role="status" className={cn("px-1.5 text-sm text-soft", trouble && "pt-2")}>
          {trouble && t(trouble)}
          {/* A resposta costuma chegar em um instante: na tela, o texto só piscaria. O ícone já mostra a espera. */}
          {!trouble && where === "asking" && <span className="sr-only">{t("asking")}</span>}
        </p>

        <p id={`${id}h`} className="px-1.5 pb-1 pt-3 text-sm font-medium">
          {t("hour")}
        </p>
        <div role="group" aria-labelledby={`${id}h`} className="grid grid-cols-5 gap-0.5 max-[22.5rem]:grid-cols-3">
          {HOURS.map(({ id: one, icon: Icon }) => (
            <button key={one} type="button" aria-pressed={hour === one} onClick={() => onHour(one)} className={option}>
              <Icon aria-hidden className="size-4.5" />
              {t(`hours.${one}`)}
            </button>
          ))}
        </div>

        <p id={`${id}w`} className="px-1.5 pb-1 pt-3 text-sm font-medium">
          {t("weather")}
        </p>
        <div role="group" aria-labelledby={`${id}w`} className="grid grid-cols-4 gap-0.5 max-[22.5rem]:grid-cols-3">
          {[null, ...(Object.keys(ICONS) as Kind[])].map((one) => {
            const Icon = one ? ICONS[one] : Clock;
            return (
              <button key={one ?? "now"} type="button" aria-pressed={peek === one} onClick={() => onPeek(one)} className={option}>
                <Icon aria-hidden className="size-4.5" />
                {one ? t(`kinds.${one}`) : t("hours.now")}
              </button>
            );
          })}
        </div>

        <p className="px-1.5 pb-1 pt-3 text-xs text-pretty text-soft">
          {t("private")}{" "}
          <a href="https://open-meteo.com/" className="underline underline-offset-2">
            {t("source")}
          </a>
        </p>
      </div>
    </div>
  );
}
