"use client";

import { useEffect, useEffectEvent, useRef, useMemo, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "@wrksz/themes/client";
import { Maximize, Minimize, Radio } from "lucide-react";
import { createCheat } from "@/aim/cheat";
import type { Engine, GameEvent, Snapshot, View } from "@/aim/engine";
import type { Track } from "@/aim/music";
import { finishRound, grant, grantAll, GUN_IDS, outfitOf, rankOf, scoreOf, SECRETS, wasted, WORLD_IDS, type SecretId, type SkinId } from "@/aim/progress";
import { dayOf, parseDare } from "@/aim/challenge";
import { LENS } from "@/aim/sens";
import { readProgress, saveFrame, updateProgress, useProgress } from "@/aim/store";
import { Arsenal } from "@/components/aim/arsenal";
import { useSkins } from "@/components/aim/collection";
import { Hud } from "@/components/aim/hud";
import { Maps } from "@/components/aim/maps";
import { PlayView, type Finish } from "@/components/aim/play-view";
import { Settings } from "@/components/aim/settings";
import { Key, Tabs, VIEWS } from "@/components/aim/tabs";
import { AimFrame } from "@/components/home/aim-frame";
import { lookName, lookOf } from "@/lib/look";
import { whenSettled } from "@/lib/morph";
import { renew } from "@/lib/renew";
import { readSeason } from "@/lib/season";
import { useSeason } from "@/lib/use-season";
import { cn } from "@/lib/utils";

const IDLE: Snapshot = { phase: "idle", hits: 0, misses: 0, left: 0, scoped: false, stars: 0, blade: false };
const cheat = createCheat();
const KONAMI = "ArrowUp,ArrowUp,ArrowDown,ArrowDown,ArrowLeft,ArrowRight,ArrowLeft,ArrowRight,b,a";

const watchFullscreen = (listener: () => void) => {
  document.addEventListener("fullscreenchange", listener);
  return () => document.removeEventListener("fullscreenchange", listener);
};
const on = (event: KeyboardEvent, selector: string) => event.target instanceof Element && event.target.closest(selector) !== null;

/** Para o que não muda enquanto a página está aberta. */
const untouched = () => () => {};

/** O jogo inteiro: a sala 3D ao fundo e, por cima, o menu ou o que aparece durante a rodada. */
export function AimTrainer() {
  const t = useTranslations("aim");
  const locale = useLocale();
  const progress = useProgress();
  const season = useSeason();
  const { all: skins } = useSkins();
  const night = useTheme().resolvedTheme === "dark";
  // O iPhone não deixa um site ocupar a tela toda.
  const canFill = useSyncExternalStore(watchFullscreen, () => document.fullscreenEnabled === true, () => false);
  const filled = useSyncExternalStore(watchFullscreen, () => document.fullscreenElement !== null, () => false);
  const today = useSyncExternalStore(untouched, () => dayOf(new Date()), () => null);
  const query = useSyncExternalStore(untouched, () => location.search, () => "");
  const dare = useMemo(() => parseDare(query), [query]);
  /** O desafio que está sendo jogado, para o "de novo" repetir o mesmo. */
  const round = useRef<string | undefined>(undefined);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const verdict = useRef<HTMLHeadingElement>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);
  const hitMark = useRef<SVGSVGElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState<Snapshot>(IDLE);
  const [view, setView] = useState<View>("jogar");
  const [trying, setTrying] = useState<SkinId | null>(null);
  /** O arsenal mostra a faca no lugar da arma. */
  const [knife, setKnife] = useState(false);
  const [finish, setFinish] = useState<Finish | null>(null);
  const [notice, setNotice] = useState<{ id: number; event: GameEvent } | null>(null);
  const [radio, setRadio] = useState<{ id: number; track: Track } | null>(null);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let mounted: Engine | undefined;
    let gone = false;
    // O Three.js só é baixado aqui: nenhuma outra página paga por ele.
    Promise.all([import("@/aim/engine"), whenSettled()])
      .then(async ([{ mountEngine }]) => {
        if (gone) return;
        mounted = mountEngine(element, { ...readProgress(), outfit: outfitOf(readProgress()), season: readSeason(), night: document.documentElement.classList.contains("dark") }, {
          onTrack: (track) => setRadio((before) => ({ id: (before?.id ?? 0) + 1, track })),
          onChange(next) {
            setNow(next);
            // Começou, pausou ou acabou: o menu volta para a aba Jogar.
            if (next.phase !== "idle") setView((before) => (next.phase === "paused" && before !== "jogar" ? before : "jogar"));
          },
          onFrame: saveFrame,
          onHit: () => hitMark.current?.animate([{ opacity: 1, scale: 0.7 }, { opacity: 0, scale: 1.15 }], { duration: 220, easing: "ease-out" }),
          onEvent(event) {
            if (event === "trapaca") updateProgress(grantAll);
            if (event in SECRETS) updateProgress((before) => grant(before, SECRETS[event as SecretId]).progress);
            setNotice((before) => ({ id: (before?.id ?? 0) + 1, event }));
          },
          onEnd(result) {
            let outcome: Finish | undefined;
            updateProgress((before) => {
              const { progress: after, won, record } = finishRound(before, result);
              const [score, old] = [scoreOf(result), before.records[result.gun]];
              const promoted = record && score !== null && old !== undefined && rankOf(result.gun, score).level > rankOf(result.gun, old).level;
              outcome = { result, won, record, promoted };
              return after;
            });
            if (outcome) setFinish(outcome);
          },
        });
        await mounted.ready;
        if (gone) return;
        Object.assign(element, { engine: mounted });
        setEngine(mounted);
      })
      .catch(async (error: unknown) => {
        // Pode ser só um arquivo da versão anterior do site: aí a página recarrega.
        await renew(error);
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      mounted?.dispose();
      setEngine(null);
    };
  }, []);

  const { gun, world, skin, outfit: worn, knife: owned, sound, music, soundVolume, musicVolume, vibration, sensitivity, sensGame, sameLens, crosshair } = progress;
  const outfit = useMemo(() => outfitOf({ skin, outfit: worn }), [skin, worn]);
  const lens = sameLens && sensGame !== "treino" ? LENS[sensGame] : null;
  useEffect(() => {
    engine?.setGun(gun);
    engine?.setWorld(world);
    // A que está sendo provada só aparece na arma aberta no arsenal.
    engine?.setOutfit({ ...outfit, ...(trying && { [knife ? "knife" : gun]: trying }) });
    engine?.setSeason(season);
    engine?.setNight(night);
    engine?.setKnife(owned);
    engine?.setView(view, knife);
  }, [engine, gun, world, outfit, trying, season, night, view, knife, owned]);
  useEffect(() => {
    engine?.setSound(sound);
    engine?.setMusic(music);
    engine?.setVolume(soundVolume, musicVolume);
    engine?.setVibration(vibration);
    engine?.setSensitivity(sensitivity, lens);
  }, [engine, sound, music, soundVolume, musicVolume, vibration, sensitivity, lens]);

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
  useEffect(() => {
    if (!radio) return;
    const timer = setTimeout(() => setRadio(null), 4500);
    return () => clearTimeout(timer);
  }, [radio]);

  const go = (next: View) => {
    engine?.tick();
    setTrying(null);
    setKnife(false);
    setView(next);
  };
  const start = (day?: string) => {
    round.current = day;
    setNotice(null);
    setTrying(null);
    setKnife(false);
    setView("jogar");
    canvas.current?.focus();
    engine?.start(day);
    // O desafio do dia é sempre com a pistola, a única arma que todo mundo tem.
    if (day) updateProgress((before) => ({ ...before, gun: "pistol" }));
  };
  const restart = () => start(round.current);
  const resume = () => {
    canvas.current?.focus();
    engine?.resume();
  };
  const fill = () => {
    // Se o navegador negar, tudo segue no tamanho normal.
    void (document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen())?.catch(() => {});
  };

  const playing = now.phase === "play";
  const paused = now.phase === "paused";
  const ended = now.phase === "end" ? finish : null;
  const state = failed ? "failed" : engine ? "ready" : "loading";

  /** Um código para quem está sendo procurado. */
  const whisper = (letter: string) => {
    if (now.stars === 3 && (playing || paused) && cheat(letter, performance.now())) engine?.reveal("trapaca");
  };
  const keys = useRef<string[]>([]);
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || document.querySelector("dialog[open]") || on(event, "input:not([type=checkbox], [type=radio]), textarea, select")) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.current = [...keys.current, key].slice(-10);
    if (keys.current.join() === KONAMI) engine?.reveal("konami");
    if (key.length === 1) whisper(key);
    // F no CS2, Y no Valorant. Fora da rodada, F é a tela cheia.
    if (playing && (key === "f" || key === "y")) return engine?.inspect();
    if (key === "f" && canFill) return fill();
    if (playing) return void (/^\d$/.test(key) && engine?.press(key));
    const step = { q: -1, e: 1 }[key];
    if (step) go(VIEWS[(VIEWS.indexOf(view) + step + VIEWS.length) % VIEWS.length]);
    if (key === "Enter" && view === "jogar" && engine && !on(event, "a, button, input")) (paused ? resume : ended ? restart : () => start(dare?.day))();
  });
  useEffect(() => {
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const look = notice && lookOf(notice.event);
  // Mais a faca.
  const total = GUN_IDS.length + WORLD_IDS.length + skins.length + 1;
  const collected = progress.guns.length + progress.worlds.length + progress.open.length + Number(owned);

  return (
    <div ref={stage} data-playing={playing || undefined} className="dark relative flex h-full flex-col overflow-clip bg-[#0b0d11] text-ink">
      <AimFrame sizes="100vw" />
      <canvas
        ref={canvas}
        tabIndex={-1}
        role="img"
        aria-label={t("stage")}
        className={cn(
          "absolute inset-0 size-full outline-none transition-[opacity,filter] duration-500",
          !engine && "opacity-0",
          playing && "cursor-none touch-none",
          !playing && view === "arsenal" && "cursor-grab touch-none active:cursor-grabbing",
          ended && wasted(ended.result) && "grayscale duration-1500",
        )}
      />
      {playing ? (
        <>
          <h1 className="sr-only">{t("title")}</h1>
          <Hud gun={gun} now={now} look={crosshair} hitMark={hitMark} onPause={() => engine?.pause()} onInspect={() => engine?.inspect()} onKnife={owned ? () => engine?.toggleKnife() : null} />
        </>
      ) : (
        <>
          <div aria-hidden data-view={view} className="game-shade pointer-events-none absolute inset-0" />
          <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col">
            <header className="flex min-h-16 items-center gap-5 pl-5 pr-16 sm:pl-8 sm:pr-20 wide:border-b wide:border-white/10 wide:bg-[#0b0d11b3]">
              <h1 className="flex-1 whitespace-nowrap text-lg tracking-[-0.02em] sm:text-xl">{t("title")}</h1>
              <div className="pointer-events-auto flex items-center gap-3 tall:hidden wide:max-lg:[&>kbd]:hidden">
                <Key>Q</Key>
                <Tabs view={view} news={progress.fresh.length > 0} onChange={go} />
                <Key>E</Key>
              </div>
              <div className="pointer-events-auto flex flex-1 items-center justify-end gap-4">
                <div className="flex items-center gap-3 max-sm:hidden wide:max-[72rem]:hidden">
                  <span id="colecao" className="whitespace-nowrap text-[0.9375rem] text-soft">
                    {collected === total ? t("collectionDone") : t("collection", { owned: collected, total })}
                  </span>
                  <div role="progressbar" aria-labelledby="colecao" aria-valuemin={0} aria-valuemax={total} aria-valuenow={collected} className="h-1.5 w-24 overflow-hidden rounded-full bg-white/15 xl:w-36">
                    <div className={cn("h-full rounded-full transition-[width] duration-700 ease-out-expo", collected === total ? "bg-[#ffd24a]" : "bg-accent")} style={{ width: `${(collected / total) * 100}%` }} />
                  </div>
                </div>
                {canFill && (
                  <button type="button" onClick={fill} aria-keyshortcuts="F" title={`${t(filled ? "shrink" : "fill")} (F)`} className="icon-button hover:bg-white/10!">
                    {filled ? <Minimize aria-hidden className="size-4.5" /> : <Maximize aria-hidden className="size-4.5" />}
                    <span className="sr-only">{t(filled ? "shrink" : "fill")}</span>
                  </button>
                )}
              </div>
            </header>

            <div
              key={view}
              id="menu-do-jogo"
              role="tabpanel"
              aria-label={t(`menu.${view}`)}
              className="game-enter flex min-h-0 flex-1 gap-5 px-4 pb-4 pt-3 tall:flex-col tall:gap-3 sm:px-8 sm:pb-8 sm:pt-6"
            >
              {view === "jogar" && <PlayView engine={engine} state={state} finish={ended} paused={paused} wanted={now.stars === 3} onLetter={whisper} verdict={verdict} resumeButton={resumeButton} today={today} dare={dare} onStart={start} onRestart={restart} onResume={resume} onView={go} />}
              {view === "arsenal" && <Arsenal engine={engine} trying={trying} onTry={setTrying} knife={knife} onKnife={setKnife} />}
              {view === "cenarios" && <Maps engine={engine} />}
              {view === "ajustes" && <Settings fullscreen={canFill ? { on: filled, toggle: fill } : null} />}
            </div>

            <div className="pointer-events-auto flex border-t border-white/10 bg-[#0b0d11eb] pb-[env(safe-area-inset-bottom)] wide:hidden">
              <Tabs view={view} news={progress.fresh.length > 0} onChange={go} />
            </div>
          </div>
        </>
      )}
      {radio && (
        <p key={radio.id} className={cn("notice pointer-events-none absolute flex items-center gap-2.5 rounded-lg bg-[#0b0d11e0] px-4 py-2.5 text-[0.9375rem]", playing ? "bottom-16 left-6 max-sm:bottom-6 max-sm:left-4" : "right-5 top-20 sm:right-8")}>
          <Radio aria-hidden className="size-4.5 text-accent" />
          {t(`radio.${radio.track}`)}
        </p>
      )}
      <div role="status" className={cn("pointer-events-none absolute inset-x-4 top-32 flex justify-center", now.stars > 0 ? "sm:top-30" : "sm:top-24", ended && "max-sm:hidden")}>
        {notice && (
          <p key={notice.id} className="notice max-w-[26rem] rounded-lg bg-ink px-5 py-3 text-center font-medium leading-snug text-page">
            {t(`event.${notice.event}`)}
            {look && <span className="mt-1.5 block text-[0.9375rem] font-normal">{t("lookOpen", { command: `${t("lookCommand")} ${lookName(look, locale)}` })}</span>}
          </p>
        )}
      </div>
    </div>
  );
}
