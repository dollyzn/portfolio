"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { EyeClosed, RotateCcw } from "lucide-react";
import { IM_Fell_English } from "next/font/google";
import { useFormatter, useTranslations } from "next-intl";
import { BlinkScene } from "@/components/lab/blink-scene";
import { Controls } from "@/components/lab/experiment";
import { SenseCard } from "@/components/lab/stage";
import { useSense } from "@/components/lab/use-sense";
import { useStill } from "@/components/lab/use-tone";
import { paintFace } from "@/lab/blink/face";
import { found } from "@/lab/blink/found";
import { createHush } from "@/lab/blink/hush";
import { createLids } from "@/lab/blink/lids";
import { createWalk, ENDS, HELD, paceOf, SCARES, type Beat, type End, type Version } from "@/lab/blink/path";
import { STORY } from "@/lab/blink/story";
import { openWatcher } from "@/lab/senses/watcher";
import { createSpeaker } from "@/lab/audio/speaker";
import { trailStore } from "@/lab/trail";
import { cn } from "@/lib/utils";

const fell = IM_Fell_English({ subsets: ["latin"], style: ["normal", "italic"], weight: "400", preload: false });

/** O tempo da pálpebra da tela, em ms: desce, a cena muda no escuro, e sobe. */
const DOWN = 170;
const DARK = 110;
/** Depois da última piscada, o quanto a cena fica sozinha antes das palavras. */
const SILENCE = 4200;
/** Quanto o rosto fica, e quanto a tela fica preta depois dele. */
const FACE = 1250;
const BLACK = 1700;

const face = (node: HTMLCanvasElement | null) => {
  if (node) paintFace(node);
};

export default function BlinkLab() {
  const t = useTranslations("lab.items.blink");
  const format = useFormatter();
  const still = useStill();
  /** Quem prefere menos movimento começa na calma, sem precisar escolher. */
  const [mode, setMode] = useState<"asking" | Version>(still ? "calm" : "asking");
  const walk = useRef(createWalk("calm"));
  const [beat, setBeat] = useState<Beat>(() => createWalk("calm").beat);
  const [fright, setFright] = useState<"here" | "gone" | null>(null);
  /** As cenas da vez anterior: a próxima procura outro caminho. */
  const known = useRef<readonly string[]>([]);
  const [at, setAt] = useState(0);
  const [over, setOver] = useState<End | null>(null);
  const [shut, setShut] = useState(false);
  const kept = useSyncExternalStore(found.subscribe, found.read, () => "");
  /** O maior tempo de olhos abertos, em segundos. */
  const [best, setBest] = useState(0);
  const now = useRef({ since: 0, before: 9, closing: 0, again: false, best: 0, ending: 0, staring: 0, done: false });
  const eye = useRef<SVGSVGElement>(null);
  const hush = useRef<ReturnType<typeof createHush> | null>(null);

  useEffect(() => {
    const speaker = createSpeaker(0.9);
    const state = now.current;
    const sounds = createHush(speaker);
    hush.current = sounds;
    state.since = performance.now();
    return () => {
      clearTimeout(state.closing);
      clearTimeout(state.ending);
      clearTimeout(state.staring);
      sounds.stop();
      speaker.stop();
    };
  }, []);

  const finish = (end: End) => {
    found.keep(end);
    trailStore.mark("blink", 2);
    setBest(now.current.best);
    setOver(end);
  };
  /** Alguém chega: o rosto, o som e, depois, o escuro. Acontece uma vez só por história. */
  const scare = (end: End) => {
    const state = now.current;
    clearTimeout(state.staring);
    state.done = true;
    setFright("here");
    hush.current?.fright();
    navigator.vibrate?.(220);
    state.ending = window.setTimeout(() => {
      setFright("gone");
      state.ending = window.setTimeout(() => {
        setFright(null);
        finish(end);
      }, BLACK);
    }, FACE);
  };
  /** Uma piscada. Quem chama garante que ninguém está vendo. */
  const turn = () => {
    const state = now.current;
    const road = walk.current;
    if (mode === "asking" || state.done) return;
    const time = performance.now();
    const open = (time - state.since) / 1000;
    if (road.steps > 0) state.best = Math.max(state.best, open);
    const pace = paceOf(open, state.before);
    [state.since, state.before] = [time, open];
    clearTimeout(state.staring);
    const { end } = road.blink(pace);
    if (end && SCARES.includes(end)) return scare(end);
    const next = road.beat;
    setBeat(next);
    setAt(road.steps);
    if (mode === "fright") hush.current?.dread(next, road.steps, road.tension);
    else hush.current?.blink(road.steps, next);
    if (end) {
      state.done = true;
      hush.current?.end(end);
      state.ending = window.setTimeout(() => finish(end), SILENCE);
      return;
    }
    const { wait } = road;
    // Perto demais, encarar também acaba. De longe, quem segura os olhos ouve que deu certo.
    state.staring = window.setTimeout(() => !document.hidden && (wait ? scare("stare") : hush.current?.settle()), (wait ?? HELD) * 1000);
  };
  const camera = useSense(
    (opening) => {
      const lids = createLids();
      return openWatcher("eyes", opening, ([eyes], when) => {
        if (!eyes) return;
        const blinked = lids.see(eyes[0].x, eyes[0].y, when);
        eye.current?.style.setProperty("--lid", lids.closed.toFixed(2));
        if (blinked) turn();
      });
    },
    { onStart: () => (now.current.since = performance.now()) },
  );
  const watched = camera.state === "on";

  const press = () => {
    const state = now.current;
    if (mode === "asking" || state.done) return;
    // Duas vezes seguidas também é um jeito de piscar: a segunda espera o olho abrir.
    if (state.closing) return void (state.again = true);
    hush.current?.wake(walk.current.beat);
    setShut(true);
    state.closing = window.setTimeout(() => {
      turn();
      state.closing = window.setTimeout(() => {
        setShut(false);
        // O olho precisa terminar de abrir antes de fechar de novo: a tela nunca pisca rápido.
        state.closing = window.setTimeout(() => {
          state.closing = 0;
          if (state.again) pressed.current();
          state.again = false;
        }, 420);
      }, DARK);
    }, DOWN);
  };
  const pressed = useRef(press);
  useEffect(() => void (pressed.current = press));
  /** Do começo, em uma das versões. */
  const begin = (next: Version) => {
    const state = now.current;
    clearTimeout(state.ending);
    clearTimeout(state.staring);
    Object.assign(state, { best: 0, since: performance.now(), before: 9, done: false, again: false });
    if (next === "fright") known.current = mode === "fright" ? walk.current.seen : known.current;
    const road = createWalk(next, Math.random, known.current);
    walk.current = road;
    setMode(next);
    setBeat(road.beat);
    setAt(0);
    setOver(null);
    setFright(null);
    hush.current?.calm();
    hush.current?.wake(road.beat);
    if (next === "fright") hush.current?.dread(road.beat, 0, 0);
    else if (mode !== "asking") hush.current?.blink(0, road.beat);
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== " " || event.repeat || (event.target as Element).closest("button, a, input")) return;
    event.preventDefault();
    press();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, []);

  const scary = mode === "fright";
  const ends = ENDS[scary ? "fright" : "calm"];
  const have = found.listOf(kept).filter((end) => (ends as readonly End[]).includes(end));
  // Uma pista por vez, para um fim que ainda não apareceu.
  const missing = ends.find((end) => !have.includes(end) && end !== over);
  return (
    <>
      <div role="img" aria-label={t("scene")} className="lab-stage" data-scene={at} data-tell={beat.tell} data-words={mode === "asking" || !!over || undefined} data-end={over ?? undefined}>
        <BlinkScene scene={mode === "asking" ? STORY[0] : beat} />
      </div>
      <div aria-hidden className="lab-blink-lids" data-shut={shut || undefined} />
      <p role="status" className="sr-only">
        {fright ? t("fright.here") : scary ? t(`dread.${beat.tell as "far"}`) : [t(`story.${beat.tell as "0"}`), beat.season && t(`air.${beat.season}`), beat.dawn && t(`air.dawn${beat.dawn}`)].filter(Boolean).join(" ")}
      </p>
      {/* O rosto é pintado no começo, escondido: na hora, ele não pode atrasar nem um quadro. */}
      {scary && (
        <div aria-hidden className="lab-blink-fright" data-now={fright ?? undefined}>
          <canvas ref={face} />
        </div>
      )}
      {mode === "asking" && (
        <div className="lab-blink-ask">
          <div>
            <p className={cn(fell.className, "text-[clamp(1.75rem,1.2rem+2.2vw,2.75rem)] italic leading-[1.05]")}>{t("fright.title")}</p>
            <p className="mt-3 text-[1.0625rem] leading-snug text-soft">{t("fright.warning")}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => begin("fright")} className={cn("button", still ? "button-quiet" : "button-primary")}>
                {t("fright.yes")}
              </button>
              <button type="button" onClick={() => begin("calm")} className={cn("button", still ? "button-primary" : "button-quiet")}>
                {t("fright.no")}
              </button>
            </div>
          </div>
        </div>
      )}
      {at === 0 && mode !== "asking" && !over && <p className={cn(fell.className, "lab-blink-title italic")}>{t("title")}</p>}
      {over && (
        <div className={cn(fell.className, "lab-blink-end")}>
          <p className="text-[clamp(2rem,1.2rem+3.4vw,4.25rem)] italic leading-[1.02] tracking-[-0.01em]">{t(`ends.${over}`)}</p>
          {best > 0 && <p className="mt-4 text-[1.1875rem]">{t("best", { seconds: format.number(best, { maximumFractionDigits: 1 }) })}</p>}
          <p className="mt-5 flex items-center gap-2.5 font-sans text-[0.9375rem]">
            {ends.map((end) => (
              <svg key={end} aria-hidden viewBox="0 0 40 24" className={cn("h-4 w-7", have.includes(end) ? "text-[#ffc566]" : "opacity-60")}>
                <path d={have.includes(end) ? "M2 12Q20-6 38 12 20 30 2 12zM20 7a5 5 0 1 0 .1 0z" : "M2 10Q20 26 38 10M8 15l-3 4M20 18v5M32 15l3 4"} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              </svg>
            ))}
            <span>{t("found", { count: have.length, all: ends.length })}</span>
          </p>
          <p className="mt-2 max-w-[34ch] text-[1.1875rem] italic">{missing ? t(`tips.${missing}`) : t("foundAll")}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2 font-sans">
            <button type="button" onClick={() => begin(scary ? "fright" : "calm")} className="button bg-[#f3eee2] text-[#1b1e23]">
              <RotateCcw aria-hidden className="size-4.5" />
              {t("again")}
            </button>
            <button type="button" onClick={() => (scary ? begin("calm") : setMode("asking"))} className="button border border-[#f3eee2]/50 text-[#f3eee2]">
              {t(scary ? "fright.no" : "fright.other")}
            </button>
          </div>
        </div>
      )}
      <Controls>
        {/* Dá para sair da tensão a qualquer hora, sem sair da página. */}
        {!over && !fright && mode !== "asking" && (
          <button type="button" onClick={() => (scary ? begin("calm") : setMode("asking"))} className="button border border-line bg-raised text-[0.9375rem] hover:border-quiet">
            {t(scary ? "fright.no" : "fright.other")}
          </button>
        )}
        {watched ? (
          <span className="flex min-h-12 items-center gap-2.5 rounded-full bg-raised px-4 text-[0.9375rem]">
            {/* O olho da tela fecha junto com o da pessoa: assim dá para ver que está funcionando. */}
            <svg ref={eye} aria-hidden viewBox="0 0 40 24" className="lab-blink-eye h-6 w-10">
              <path d="M2 12Q20-6 38 12 20 30 2 12z" />
              <circle cx="20" cy="12" r="5.500" />
              <path d="M2 12Q20-6 38 12 20-6 2 12z" className="lab-blink-lid" />
            </svg>
            {t("watching")}
          </span>
        ) : (
          !over &&
          mode !== "asking" && (
            <button type="button" onClick={press} className="button button-quiet text-[0.9375rem]">
              <EyeClosed aria-hidden className="size-4.5" />
              {t("blink")}
            </button>
          )
        )}
        <SenseCard
          id="camera"
          sense={{
            ...camera,
            start() {
              hush.current?.wake(beat);
              camera.start();
            },
          }}
          why={t("why")}
          privacy={t("privacy")}
          without={t("without")}
          folded={at > 0}
        />
      </Controls>
    </>
  );
}
