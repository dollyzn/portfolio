"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Clock, Moon, Pause, Play, RotateCcw, Sun, Sunrise, Sunset, type LucideIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Slider } from "@/components/ui/slider";
import { dateOf, marksOf } from "@/island/plan";
import type { Island } from "@/island/scene";
import { hourOf, inkOn, skyAt } from "@/island/sky";
import { motionFlag } from "@/lib/flag";
import type { Contributions } from "@/lib/github/contributions";
import { whenSettled } from "@/lib/morph";
import { useReducedMotion } from "@/lib/pipo/use-awake";
import { renew } from "@/lib/renew";
import { cn } from "@/lib/utils";

/** As horas para espiar o céu. `null` é a de verdade. */
const HOURS = [
  { id: "now", hour: null, icon: Clock },
  { id: "sunrise", hour: 6.2, icon: Sunrise },
  { id: "noon", hour: 12, icon: Sun },
  { id: "sunset", hour: 17.75, icon: Sunset },
  { id: "night", hour: 19.9, icon: Moon },
] as const satisfies { id: string; hour: number | null; icon: LucideIcon }[];
const SPEEDS = [1, 2, 4];
/** Meia largura e altura do balão, com folga: a borda da tela não corta. */
const TIP_HALF = 118;
const TIP_TALL = 84;
const css = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

/** Um ano de código em barras. A raiz do número, para o dia cheio não achatar os outros. */
const barsOf = (counts: number[]) => {
  const most = Math.sqrt(Math.max(1, ...counts));
  return counts.map((count, day) => (count ? `M${day} 28v-${((Math.sqrt(count) / most) * 28).toFixed(1)}h.82V28z` : "")).join("");
};

/** O ano do GitHub em uma ilha de blocos, debaixo do céu da hora de quem está olhando. */
export function IslandDemo({ start, counts, children }: Pick<Contributions, "start" | "counts"> & { children: ReactNode }) {
  const t = useTranslations("demos.island");
  const home = useTranslations("home");
  const format = useFormatter();
  const last = counts.length - 1;
  const marks = useMemo(() => marksOf(start, counts), [start, counts]);
  const bars = useMemo(() => barsOf(counts), [counts]);
  const sums = useMemo(() => counts.reduce<number[]>((all, count) => [...all, (all.at(-1) ?? 0) + count], []), [counts]);

  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const balloon = useRef<HTMLDivElement>(null);
  const island = useRef<Island | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [{ day, playing }, setTime] = useState({ day: last, playing: false });
  const [speed, setSpeed] = useState(1);
  const [mark, setMark] = useState<number | null>(null);
  const [tip, setTip] = useState<number | null>(null);
  const [minute, setMinute] = useState<number | null>(null);
  const [picked, setPicked] = useState<(typeof HOURS)[number]["id"]>("now");

  const awake = useSyncExternalStore(motionFlag.subscribe, motionFlag.read, () => true);
  const reduced = useReducedMotion();
  const still = useRef(false);
  useLayoutEffect(() => {
    still.current = reduced || !awake;
  }, [awake, reduced]);

  /** Antes de o 3D chegar, o fundo já é o céu desta hora. */
  const paint = (hour: number) => {
    const sky = skyAt(hour);
    const node = root.current;
    if (!node) return;
    node.dataset.ink = inkOn(sky);
    node.style.setProperty("--sky", `linear-gradient(${css(sky.top)}, ${css(sky.middle)} 26%, ${css(sky.low)} 44%)`);
    setMinute(Math.floor(hour * 60 + 0.02));
  };
  const first = useEffectEvent(() => paint(hourOf(new Date())));
  useLayoutEffect(() => first(), []);

  const mount = useEffectEvent((scene: typeof import("@/island/scene")) => {
    if (!host.current) return;
    island.current = scene.mountIsland(host.current, {
      counts,
      marks,
      still: () => still.current,
      covered: () => controls.current?.offsetHeight ?? 0,
      on: {
        day: (next, running) => setTime({ day: next, playing: running }),
        hour: paint,
        tip(next) {
          setTip(next?.day ?? null);
          const node = balloon.current;
          if (!next || !node || !host.current) return;
          const x = Math.min(host.current.clientWidth - TIP_HALF, Math.max(TIP_HALF, next.x));
          node.style.translate = `calc(${x}px - 50%) calc(${Math.max(TIP_TALL, next.y - 14)}px - 100%)`;
        },
        lost: () => setState("failed"),
      },
    });
    setState("ready");
  });
  useEffect(() => {
    let left = false;
    void (async () => {
      try {
        // Baixa durante a abertura, e só monta depois dela: montar trava uns quadros.
        const [scene] = await Promise.all([import("@/island/scene"), whenSettled()]);
        if (!left) mount(scene);
      } catch (error) {
        await renew(error);
        if (!left) setState("failed");
      }
    })();
    return () => {
      left = true;
      island.current?.dispose();
      island.current = null;
    };
  }, []);

  const date = (at: number, year = true) => format.dateTime(dateOf(start, at), { day: "numeric", month: "long", year: year ? "numeric" : undefined, timeZone: "UTC" });
  const count = (at: number) => home("github.count", { count: counts[at] });
  const visit = (next: number | null) => {
    setMark(next);
    island.current?.visit(next);
  };
  const ended = !playing && day === last;
  const PlayIcon = playing ? Pause : ended ? RotateCcw : Play;
  const seen = marks.find((one) => one.day === tip);
  const ready = state === "ready";

  return (
    <div ref={root} className="island relative isolate h-full min-h-76 overflow-hidden" data-ink="dark">
      <div ref={host} role="img" aria-label={t("stage")} className={cn("absolute inset-0 touch-none transition-opacity duration-900", ready ? "cursor-grab opacity-100 active:cursor-grabbing" : "opacity-0")} />
      <div aria-hidden className="island-veil pointer-events-none absolute inset-x-0 top-0" />

      <div ref={balloon} aria-hidden className={cn("pointer-events-none absolute left-0 top-0 z-1 w-max rounded-xl bg-ink px-3 py-2 text-center leading-tight text-page transition-opacity duration-150", tip === null && "opacity-0")}>
        {tip !== null && (
          <>
            {seen && <p className="mb-0.5 text-sm font-semibold">{t(`marks.${seen.id}`, { value: seen.value })}</p>}
            <p className={cn("text-sm", !seen && "font-medium")}>{count(tip)}</p>
            <p className="mt-0.5 text-xs opacity-75">{date(tip)}</p>
          </>
        )}
      </div>

      <div className="pointer-events-none relative flex h-full min-h-76 flex-col justify-between gap-4 p-4 sm:p-7">
        <div className="island-text max-w-120 pt-13 lg:pt-0">
          {children}
          <p role="status" className={cn("mt-2", ready && "sr-only")}>
            {state === "loading" ? t("loading") : state === "failed" ? t("failed") : ""}
          </p>
        </div>

        {state !== "failed" && (
          <div ref={controls} className="grid grid-cols-1 gap-2.5">
            <div role="group" aria-label={t("works")} className="island-marks pointer-events-auto -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:-mx-7 sm:px-7">
              {marks.map(({ id, value, day: when }) => (
                <button
                  key={when}
                  type="button"
                  disabled={!ready}
                  aria-pressed={mark === when}
                  onClick={() => visit(mark === when ? null : when)}
                  className="island-chip min-h-11 flex-none rounded-full px-4 text-left text-[0.9375rem] sm:min-h-10"
                >
                  {t(`marks.${id}`, { value })} <span className="ml-1 text-sm opacity-70">{date(when, false)}</span>
                </button>
              ))}
            </div>
            <div className="pointer-events-auto flex flex-wrap items-center gap-x-1.5 rounded-3xl border bg-raised p-1.5 sm:gap-x-2.5">
              <p className="basis-full px-2.5 pt-1 text-sm text-soft tabular-nums">
                <strong className="font-medium text-ink">{t("total", { count: sums[day] })}</strong> {t("until", { date: date(day) })}
              </p>
              <button
                type="button"
                disabled={!ready}
                onClick={() => {
                  if (playing) return island.current?.pause();
                  if (ended) setMark(null);
                  island.current?.play();
                }}
                className="icon-button button-primary hover:bg-ink"
              >
                <PlayIcon aria-hidden className="size-4.5" />
                <span className="sr-only">{playing ? t("pause") : ended ? t("again") : t("play")}</span>
              </button>
              <div className="relative h-13 min-w-0 flex-1" style={{ "--gone": `${100 - (day / last) * 100}%` } as React.CSSProperties}>
                <svg aria-hidden viewBox={`0 0 ${counts.length} 28`} preserveAspectRatio="none" className="absolute inset-x-2.5 bottom-4.5 h-7 w-[calc(100%-1.25rem)]">
                  <path d={bars} className="fill-quiet opacity-45" />
                  <path d={bars} className="island-done fill-accent" />
                </svg>
                <Slider
                  aria-label={t("timeline")}
                  aria-valuetext={`${date(day, false)}: ${count(day)}`}
                  disabled={!ready}
                  value={day}
                  min={0}
                  max={last}
                  onChange={(next) => {
                    setMark(null);
                    island.current?.seek(next);
                  }}
                  className="absolute inset-x-0 bottom-0 h-7! w-full"
                />
              </div>
              <button
                type="button"
                disabled={!ready}
                aria-label={t("speed", { value: speed })}
                onClick={() => {
                  const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
                  setSpeed(next);
                  island.current?.speed(next);
                }}
                className="icon-button text-[0.9375rem] font-medium tabular-nums"
              >
                {speed}×
              </button>
            </div>
          </div>
        )}
      </div>

      <div role="group" aria-label={t("sky.label")} className="absolute left-3 top-3.5 flex items-center rounded-full border bg-raised p-1 sm:left-6 sm:top-5.5 lg:left-auto lg:right-20">
        <span className="min-w-13 px-2.5 text-center text-[0.9375rem] tabular-nums max-[22.5rem]:hidden">
          {minute !== null && format.dateTime(new Date(Date.UTC(2026, 0, 1, 0, minute)), { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" })}
        </span>
        {HOURS.map(({ id, hour, icon: Icon }) => (
          <button
            key={id}
            type="button"
            disabled={!ready}
            title={t(`sky.${id}`)}
            aria-pressed={picked === id}
            onClick={() => {
              setPicked(id);
              setMark(null);
              island.current?.visit(null);
              island.current?.setHour(hour);
            }}
            className="grid size-9 place-items-center rounded-full text-soft transition-colors duration-200 hover:text-ink aria-pressed:bg-ink aria-pressed:text-page"
          >
            <Icon aria-hidden className="size-4.5" />
            <span className="sr-only">{t(`sky.${id}`)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
