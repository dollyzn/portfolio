"use client";

import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import type { Engine, Snapshot } from "@/aim/engine";
import { finishRound, SKIN_IDS, type RoundResult, type SkinId } from "@/aim/progress";
import { saveFrame, updateProgress, useProgress } from "@/aim/store";
import { AimFrame } from "@/components/home/aim-frame";
import { whenSettled } from "@/lib/morph";
import { cn } from "@/lib/utils";

const SWATCH: Record<SkinId, string> = {
  grafite: "linear-gradient(135deg, #6d7480, #2b2f36)",
  eletrico: "repeating-linear-gradient(45deg, #1f5fd0 0 6px, #6fb0ff 6px 10px)",
  precisao: "repeating-radial-gradient(circle, #eef1f5 0 4px, #2f6fd6 4px 6px)",
  mar: "linear-gradient(135deg, #031a3a, #0a7f93 60%, #5ff2dc)",
  terminal: "repeating-linear-gradient(0deg, #0b110c 0 4px, #7dff9a 4px 6px)",
  pastel: "linear-gradient(180deg, #ffdc5e 0 30%, #d98d2e 30%)",
};
const GUNS = ["pistol", "smg", "rifle", "sniper"] as const;

type Finish = { result: RoundResult; won: SkinId[] };

export function AimTrainer() {
  const t = useTranslations("aim");
  const format = useFormatter();
  const progress = useProgress();
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine>(null);
  const verdict = useRef<HTMLHeadingElement>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [now, setNow] = useState<Snapshot>({ phase: "idle", hits: 0, misses: 0 });
  const [finish, setFinish] = useState<Finish | null>(null);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let gone = false;
    // O Three.js só é baixado aqui: nenhuma outra página paga por ele.
    Promise.all([import("@/aim/engine"), whenSettled()])
      .then(([{ mountEngine }]) => {
        if (gone) return;
        engine.current = mountEngine(element, {
          onChange: setNow,
          onFrame: saveFrame,
          onEnd(result) {
            let won: SkinId[] = [];
            updateProgress((before) => {
              const after = finishRound(before, result);
              won = after.won;
              return after.progress;
            });
            setFinish({ result, won });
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

  const { skin, sound, sensitivity } = progress;
  useEffect(() => {
    if (state !== "ready") return;
    engine.current?.setSkin(skin);
    engine.current?.setSound(sound);
    engine.current?.setSensitivity(sensitivity);
  }, [state, skin, sound, sensitivity]);

  useEffect(() => {
    if (now.phase === "end") verdict.current?.focus();
    // Só puxa o foco se ele ainda está na sala: quem abriu o console continua no console.
    if (now.phase === "paused" && [canvas.current, document.body].includes(document.activeElement as HTMLCanvasElement)) resumeButton.current?.focus();
  }, [now.phase]);

  const start = () => {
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
  const ms = (time: number) => t("ms", { time: Math.round(time) });
  const startButton = (label: string) => (
    <button type="button" onClick={start} className="button button-primary pointer-events-auto min-h-14 px-7.5">
      {label}
    </button>
  );

  return (
    <div className="flex flex-1 flex-col gap-4.5">
      <div className="flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2 pr-14">
        <h1 className="text-2xl sm:text-[1.75rem]">{t("title")}</h1>
        <p className="mr-auto tabular-nums text-soft">{(playing || paused) && t("status", { hits: now.hits, misses: now.misses })}</p>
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
            className="h-11 w-28 accent-accent"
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

      {/* A sala é escura nos dois temas. */}
      <div className="dark relative min-h-[30rem] flex-1 overflow-hidden rounded-[1.25rem] bg-[#101318] text-ink">
        <AimFrame sizes="100vw" />
        <canvas
          ref={canvas}
          tabIndex={-1}
          role="img"
          aria-label={t("stage")}
          className={cn("absolute inset-0 size-full outline-none transition-opacity duration-500", state !== "ready" && "opacity-0", playing && "cursor-none touch-none")}
        />
        {playing ? (
          <svg aria-hidden viewBox="0 0 30 30" className="pointer-events-none absolute left-1/2 top-1/2 size-7.5 -translate-1/2 stroke-white stroke-2 pointer-coarse:hidden">
            <path d="M15 3v7M15 20v7M3 15h7M20 15h7" />
          </svg>
        ) : (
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
                  <h2 ref={verdict} tabIndex={-1} className="text-[2rem] outline-none">
                    {finish.won.length
                      ? t("won", { count: finish.won.length, skins: format.list(finish.won.map((id) => t(`skin.${id}.name`))) })
                      : t("done")}
                  </h2>
                  <dl className="mb-6 mt-5 flex flex-wrap gap-x-9 gap-y-4">
                    {[
                      [ms(finish.result.avg), t("avg")],
                      [ms(finish.result.best), t("best")],
                      [format.number(finish.result.accuracy, { style: "percent" }), t("accuracy")],
                    ].map(([value, label]) => (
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
                  <h2 className="text-[clamp(2rem,3.4vw,2.875rem)] tracking-[-0.04em]">{t("headline")}</h2>
                  <p className="mb-6 mt-3.5 text-[#d3dae6]">
                    {t("body")} <span className="pointer-coarse:hidden">{t("escape")}</span>
                    {progress.best !== null && <span className="mt-1 block">{t("record", { time: Math.round(progress.best) })}</span>}
                  </p>
                  {state === "ready" ? startButton(t("start")) : <p role="status">{t(state)}</p>}
                </>
              )}
            </div>
          </>
        )}
      </div>

      <div className="grid gap-x-7 gap-y-5 lg:grid-cols-[2fr_3fr]">
        <section aria-labelledby="armas">
          <h2 id="armas" className="mb-2.5 text-base tracking-normal text-soft">
            {t("weapons")}
          </h2>
          <ul className="grid grid-cols-2 gap-2">
            {GUNS.map((gun) => (
              <li key={gun} className={cn("flex min-h-15.5 flex-col justify-center rounded-2xl px-4 py-2.5", gun === "pistol" ? "bg-accent/20" : "bg-surface")}>
                <span className="text-base font-medium leading-snug">{t(`guns.${gun}.name`)}</span>
                <span className="text-sm leading-snug text-soft">{gun === "smg" && progress.smg ? t("guns.smg.soon") : t(`guns.${gun}.note`)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="skins">
          <h2 id="skins" className="mb-2.5 text-base tracking-normal text-soft">
            {t("skins")}
          </h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {SKIN_IDS.map((id) => {
              const open = progress.open.includes(id);
              const inUse = id === skin;
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={inUse}
                    aria-disabled={!open}
                    onClick={() => open && updateProgress((before) => ({ ...before, skin: id }))}
                    className={cn(
                      "flex h-full min-h-15.5 w-full items-center gap-3 rounded-2xl border-2 bg-surface px-3 py-2 text-left",
                      inUse ? "border-accent" : "border-transparent",
                      open ? "hover:border-accent/60" : "cursor-not-allowed!",
                    )}
                  >
                    <span aria-hidden className="grid size-8.5 flex-none place-items-center rounded-[0.625rem] text-white" style={{ background: SWATCH[id] }}>
                      {!open && (
                        <span className="grid size-full place-items-center rounded-[inherit] bg-black/55">
                          <Lock className="size-3.5" />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 leading-snug">
                      <span className="block text-base font-medium">
                        {t(`skin.${id}.name`)}
                        {!open && <span className="sr-only">, {t("locked")}</span>}
                      </span>
                      <span className="block text-sm text-soft">{inUse ? t("inUse") : open ? t("unlocked") : t(`skin.${id}.how`)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
