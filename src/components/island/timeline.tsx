"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChartNoAxesColumn, ChevronDown, Pause, Play, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

const SPEEDS = [1, 2, 4];
/** O mouse que só passa por cima, a caminho de outra coisa, não abre nada. */
const PAUSE = 130;

/** Um ano de código em barras. A raiz do número, para o dia cheio não achatar os outros. */
const barsOf = (counts: number[]) => {
  const most = Math.sqrt(Math.max(1, ...counts));
  return counts.map((count, day) => (count ? `M${day} 28v-${((Math.sqrt(count) / most) * 28).toFixed(1)}h.82V28z` : "")).join("");
};

type Props = {
  counts: number[];
  day: number;
  playing: boolean;
  ready: boolean;
  /** "30 de dezembro" e "4 contribuições". */
  date: string;
  count: string;
  onPlay(): void;
  onPause(): void;
  onSeek(day: number): void;
  onPace(value: number): void;
};

/** Aberta enquanto o filme passa. Depois vira um botão, que abre no mouse ou no clique. */
export function Timeline({ counts, day, playing, ready, date, count, onPlay, onPause, onSeek, onPace }: Props) {
  const t = useTranslations("demos.island");
  const last = counts.length - 1;
  const bars = useMemo(() => barsOf(counts), [counts]);
  /** `null`: ela decide sozinha. */
  const [pinned, setPinned] = useState<boolean | null>(null);
  const [near, setNear] = useState(false);
  const [speed, setSpeed] = useState(1);
  const waiting = useRef(0);
  useEffect(() => () => clearTimeout(waiting.current), []);
  const slide = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const open = near || (pinned ?? playing);
  const ended = !playing && day === last;
  const Icon = playing ? Pause : ended ? RotateCcw : Play;

  return (
    <div className="flex h-14 items-end">
      <div
        data-open={open || undefined}
        className="island-time pointer-events-auto relative overflow-hidden rounded-[1.75rem] border bg-raised"
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") waiting.current = window.setTimeout(() => setNear(true), PAUSE);
        }}
        onPointerLeave={() => {
          clearTimeout(waiting.current);
          setNear(false);
        }}
      >
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            if (playing) {
              setPinned(true);
              return onPause();
            }
            setPinned(null);
            onPlay();
          }}
          className="icon-button button-primary absolute! bottom-1.5 left-1.5 z-1 hover:bg-ink"
        >
          <Icon aria-hidden className="size-4.5" />
          <span className="sr-only">{playing ? t("pause") : ended ? t("again") : t("play")}</span>
        </button>

        <button
          ref={opener}
          type="button"
          disabled={!ready}
          aria-expanded={open}
          inert={open}
          onClick={() => {
            // Este botão some ao abrir: o foco vai para o que apareceu no lugar.
            flushSync(() => setPinned(true));
            slide.current?.querySelector("input")?.focus({ preventScroll: true });
          }}
          className={cn("absolute bottom-1.5 left-13 flex h-11 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[0.9375rem] transition-opacity duration-200", open ? "opacity-0" : "opacity-100 delay-150")}
        >
          <ChartNoAxesColumn aria-hidden className="size-4.5" />
          {t("openTimeline")}
        </button>

        <div ref={slide} inert={!open} className={cn("absolute inset-y-0 left-13 right-1.5 transition-opacity duration-200", open ? "opacity-100 delay-150" : "opacity-0")}>
          <p className="absolute left-2.5 right-3 top-2 truncate text-sm text-soft tabular-nums">
            <strong className="font-medium text-ink">{date}</strong> {count}
          </p>
          <div className="absolute bottom-1.5 left-0 right-12 h-11 sm:right-23" style={{ "--gone": `${100 - (day / last) * 100}%` } as React.CSSProperties}>
            <svg aria-hidden viewBox={`0 0 ${counts.length} 28`} preserveAspectRatio="none" className="absolute inset-x-2.5 bottom-3.5 h-6.5 w-[calc(100%-1.25rem)]">
              <path d={bars} className="fill-quiet opacity-45" />
              <path d={bars} className="island-done fill-accent" />
            </svg>
            <Slider
              aria-label={t("timeline")}
              aria-valuetext={`${date}: ${count}`}
              disabled={!ready}
              value={day}
              min={0}
              max={last}
              onChange={(next) => {
                setPinned(true);
                onSeek(next);
              }}
              className="absolute inset-x-0 bottom-0 h-7! w-full"
            />
          </div>
          <div className="absolute bottom-1.5 right-0 flex">
            <button
              type="button"
              disabled={!ready}
              aria-label={t("speed", { value: speed })}
              onClick={() => {
                const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
                setSpeed(next);
                onPace(next);
              }}
              className="icon-button text-[0.9375rem] font-medium tabular-nums max-sm:hidden"
            >
              {speed}×
            </button>
            <button
              type="button"
              onClick={() => {
                clearTimeout(waiting.current);
                flushSync(() => {
                  setNear(false);
                  setPinned(false);
                });
                opener.current?.focus({ preventScroll: true });
              }}
              className="icon-button"
            >
              <ChevronDown aria-hidden className="size-4.5" />
              <span className="sr-only">{t("closeTimeline")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
