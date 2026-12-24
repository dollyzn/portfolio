"use client";

import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { Engine, GameEvent, Snapshot } from "@/aim/engine";
import { finishRound, grant, SECRETS, timed, wasted, type RoundResult, type SecretId, type Won } from "@/aim/progress";
import { readProgress, saveFrame, updateProgress, useProgress } from "@/aim/store";
import { Loadout } from "@/components/aim/loadout";
import { AimFrame } from "@/components/home/aim-frame";
import { whenSettled } from "@/lib/morph";
import { cn } from "@/lib/utils";

type Finish = { result: RoundResult; won: Won; record: boolean };
const IDLE: Snapshot = { phase: "idle", hits: 0, misses: 0, left: 0, scoped: false };

export function AimTrainer() {
  const t = useTranslations("aim");
  const format = useFormatter();
  const progress = useProgress();
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine>(null);
  const verdict = useRef<HTMLHeadingElement>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);
  const hitMark = useRef<SVGSVGElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [now, setNow] = useState<Snapshot>(IDLE);
  const [finish, setFinish] = useState<Finish | null>(null);
  const [notice, setNotice] = useState<{ id: number; event: GameEvent } | null>(null);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let gone = false;
    // O Three.js só é baixado aqui: nenhuma outra página paga por ele.
    Promise.all([import("@/aim/engine"), whenSettled()])
      .then(([{ mountEngine }]) => {
        if (gone) return;
        engine.current = mountEngine(element, readProgress(), {
          onChange: setNow,
          onFrame: saveFrame,
          onHit: () => hitMark.current?.animate([{ opacity: 1, scale: 0.7 }, { opacity: 0, scale: 1.15 }], { duration: 220, easing: "ease-out" }),
          onEvent(event) {
            if (event in SECRETS) updateProgress((before) => grant(before, SECRETS[event as SecretId]).progress);
            setNotice((before) => ({ id: (before?.id ?? 0) + 1, event }));
          },
          onEnd(result) {
            let outcome: Finish | undefined;
            updateProgress((before) => {
              const { progress: after, won, record } = finishRound(before, result);
              outcome = { result, won, record };
              return after;
            });
            if (outcome) setFinish(outcome);
          },
        });
        Object.assign(element, { engine: engine.current });
        setState("ready");
      })
      .catch(() => {
        if (!gone) setState("failed");
      });
    return () => {
      gone = true;
      engine.current?.dispose();
      engine.current = null;
    };
  }, []);

  const { gun, world, skin, sound, sensitivity } = progress;
  useEffect(() => {
    if (state !== "ready") return;
    engine.current?.setGun(gun);
    engine.current?.setWorld(world);
    engine.current?.setSkin(skin);
    engine.current?.setSound(sound);
    engine.current?.setSensitivity(sensitivity);
  }, [state, gun, world, skin, sound, sensitivity]);

  useEffect(() => {
    if (now.phase === "end") verdict.current?.focus();
    // Só puxa o foco se ele ainda está na sala: quem abriu o console continua no console.
    if (now.phase === "paused" && [canvas.current, document.body].includes(document.activeElement as HTMLCanvasElement)) resumeButton.current?.focus();
  }, [now.phase]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const start = () => {
    setNotice(null);
    canvas.current?.focus();
    engine.current?.start();
  };
  const resume = () => {
    canvas.current?.focus();
    engine.current?.resume();
  };

  const playing = now.phase === "play";
  const paused = now.phase === "paused";
  const ended = now.phase === "end" && finish;
  const lost = ended && wasted(finish.result);
  const percent = (value: number) => format.number(value, { style: "percent" });
  const startButton = (label: string) => (
    <button type="button" onClick={start} className="button button-primary pointer-events-auto min-h-14 px-7.5">
      {label}
    </button>
  );

  const title = ({ won, record }: Finish) => {
    const items = [
      ...won.guns.map((id) => t(`guns.${id}.name`)),
      ...won.worlds.map((id) => t(`world.${id}.name`)),
      ...won.skins.map((id) => t(`skin.${id}.name`)),
    ];
    if (lost) return t("wasted");
    if (items.length) return t("won", { items: format.list(items) });
    return t(record ? "record" : "done");
  };
  const numbers = ({ gun, accuracy, avg, best }: RoundResult): [string, string][] => {
    const ms = (time: number | null) => (time === null ? "–" : t("ms", { time: Math.round(time) }));
    if (timed(gun)) return [[ms(avg), t("avg")], [ms(best), t("best")], [percent(accuracy), t("accuracy")]];
    if (gun === "smg") return [[percent(accuracy), t("onTarget")], [t("seconds", { time: format.number(best ?? 0, { maximumFractionDigits: 1 }) }), t("streak")]];
    return [[percent(accuracy), t("bullets")], [t("of20", { count: best ?? 0 }), t("mag")]];
  };

  return (
    <div className="flex flex-1 flex-col gap-4.5">
      <div className="flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2 pr-14">
        <h1 className="mr-auto text-2xl sm:text-[1.75rem]">{t("title")}</h1>
        <label className="hidden items-center gap-3 text-[0.9375rem] pointer-fine:flex">
          {t("sensitivity")}
          <input
            type="range"
            min={0.2}
            max={3}
            step={0.1}
            value={sensitivity}
            aria-valuetext={format.number(sensitivity)}
            onChange={(event) => {
              const value = Number(event.target.value);
              updateProgress((before) => ({ ...before, sensitivity: value }));
            }}
            className="h-11 w-28 accent-accent max-sm:w-20"
          />
          <output className="w-7 tabular-nums text-soft">{format.number(sensitivity, { minimumFractionDigits: 1 })}</output>
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[0.9375rem]">
          <input
            type="checkbox"
            checked={sound}
            onChange={(event) => {
              const value = event.target.checked;
              updateProgress((before) => ({ ...before, sound: value }));
            }}
            className="size-4.5 accent-accent"
          />
          {t("sound")}
        </label>
      </div>

      {/* O palco é escuro nos dois temas. */}
      <div className="dark relative min-h-[30rem] flex-1 overflow-hidden rounded-[1.25rem] bg-[#101318] text-ink">
        <AimFrame sizes="100vw" />
        <canvas
          ref={canvas}
          tabIndex={-1}
          role="img"
          aria-label={t("stage")}
          className={cn(
            "absolute inset-0 size-full outline-none transition-[opacity,filter] duration-500",
            state !== "ready" && "opacity-0",
            playing && "cursor-none touch-none",
            lost && "grayscale duration-1500",
          )}
        />
        {playing && (
          <>
            {now.scoped ? (
              // Luneta: um furo redondo no preto, com a cruz fina.
              <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full overflow-visible stroke-black">
                <path fillRule="evenodd" fill="#050608" stroke="none" d="M-900-900h1900v1900h-1900zM4 50a46 46 0 1 0 92 0a46 46 0 1 0-92 0" />
                <circle cx="50" cy="50" r="46" fill="none" strokeOpacity="0.45" strokeWidth="1.6" />
                <path strokeWidth="0.18" d="M4 50h92M50 4v92" />
                <path strokeWidth="0.7" d="M4 50h30M66 50h30M50 66v30" />
              </svg>
            ) : (
              <svg aria-hidden viewBox="0 0 30 30" className="pointer-events-none absolute left-1/2 top-1/2 size-7.5 -translate-1/2 stroke-white stroke-2 mix-blend-difference pointer-coarse:hidden">
                <path d="M15 3v7M15 20v7M3 15h7M20 15h7" />
              </svg>
            )}
            <svg ref={hitMark} aria-hidden viewBox="0 0 30 30" className="pointer-events-none absolute left-1/2 top-1/2 size-9 -translate-1/2 stroke-white stroke-[2.5] opacity-0 pointer-coarse:hidden">
              <path d="M5 5l6 6M25 5l-6 6M5 25l6-6M25 25l-6-6" />
            </svg>
          </>
        )}
        {(playing || paused) && (
          <p className="pointer-events-none absolute left-4 top-4 rounded-full bg-[#0c0e12cc] px-4 py-2 text-[0.9375rem] tabular-nums sm:left-6 sm:top-6">
            {t(`status.${gun}`, { hits: now.hits, misses: now.misses, left: now.left })}
          </p>
        )}
        {!playing && (
          <>
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-linear-to-t from-[#0c0e12f2] via-[#0c0e12b0] to-transparent sm:bg-linear-to-r sm:via-40% sm:to-65%" />
            <div className="pointer-events-none absolute inset-x-5 bottom-5 max-w-[30rem] sm:inset-x-12 sm:bottom-12">
              {paused ? (
                <>
                  <h2 className="text-[clamp(2rem,3.4vw,2.875rem)] tracking-[-0.04em]">{t("paused")}</h2>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <button ref={resumeButton} type="button" onClick={resume} className="button button-primary pointer-events-auto min-h-14 px-7.5">
                      {t("resume")}
                    </button>
                    <button type="button" onClick={start} className="button button-quiet pointer-events-auto min-h-14 px-7.5">
                      {t("restart")}
                    </button>
                  </div>
                </>
              ) : ended ? (
                <>
                  <h2 ref={verdict} tabIndex={-1} className={cn("text-[2rem] outline-none", lost && "wasted")}>
                    {title(finish)}
                  </h2>
                  <dl className="mb-6 mt-5 flex flex-wrap gap-x-9 gap-y-4">
                    {numbers(finish.result).map(([value, label]) => (
                      <div key={label} className="flex flex-col-reverse">
                        <dt className="text-[0.9375rem] text-soft">{label}</dt>
                        <dd className="text-4xl font-medium tracking-tight">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {startButton(t("again"))}
                </>
              ) : (
                <>
                  <h2 className="text-[clamp(2rem,3.4vw,2.875rem)] tracking-[-0.04em]">{t(`guns.${gun}.headline`)}</h2>
                  <p className="mb-6 mt-3.5 text-[#d3dae6]">
                    {t(`guns.${gun}.body`)}{" "}
                    <span className="pointer-coarse:hidden">
                      {gun === "sniper" && t("guns.sniper.scope")} {t("escape")}
                    </span>
                  </p>
                  {state === "ready" ? startButton(t("start")) : <p role="status">{t(state)}</p>}
                </>
              )}
            </div>
          </>
        )}
        <div role="status" className="pointer-events-none absolute inset-x-4 top-18 flex justify-center sm:top-6">
          {notice && (
            <p key={notice.id} className="notice max-w-[26rem] rounded-2xl bg-ink px-5 py-3 text-center text-[0.9375rem] font-medium leading-snug text-page">
              {t(`event.${notice.event}`)}
            </p>
          )}
        </div>
      </div>

      <Loadout />
    </div>
  );
}
