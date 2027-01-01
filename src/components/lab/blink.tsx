"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { EyeClosed, RotateCcw } from "lucide-react";
import { IM_Fell_English } from "next/font/google";
import { useFormatter, useTranslations } from "next-intl";
import { BlinkScene } from "@/components/lab/blink-scene";
import { Controls } from "@/components/lab/experiment";
import { SenseCard } from "@/components/lab/stage";
import { useSense } from "@/components/lab/use-sense";
import { useStill } from "@/components/lab/use-tone";
import { planFright, tensionAt, type Fright } from "@/lab/blink/dread";
import { paintFace } from "@/lab/blink/face";
import { createHush } from "@/lab/blink/hush";
import { createLids } from "@/lab/blink/lids";
import { BLINKS, STORY } from "@/lab/blink/story";
import { openWatcher } from "@/lab/senses/watcher";
import { createSpeaker } from "@/lab/audio/speaker";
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
  const [mode, setMode] = useState<"asking" | "calm" | "fright">(still ? "calm" : "asking");
  const [plan, setPlan] = useState<Fright | null>(null);
  const [fright, setFright] = useState<"here" | "gone" | null>(null);
  const last = useRef<{ kind: Fright["kind"]; at: number } | undefined>(undefined);
  const [at, setAt] = useState(0);
  const [over, setOver] = useState(false);
  const [shut, setShut] = useState(false);
  /** O maior tempo de olhos abertos, em segundos. */
  const [best, setBest] = useState(0);
  const now = useRef({ at: 0, since: 0, closing: 0, best: 0, ending: 0, staring: 0 });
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

  /** Alguém chega: o rosto, o som e, depois, o escuro. Acontece uma vez só por história. */
  const scare = (from: Fright) => {
    const state = now.current;
    clearTimeout(state.staring);
    last.current = { kind: from.kind, at: from.beats.length };
    state.at = Infinity;
    setFright("here");
    setBest(state.best);
    hush.current?.fright();
    navigator.vibrate?.(220);
    state.ending = window.setTimeout(() => {
      setFright("gone");
      state.ending = window.setTimeout(() => {
        setFright(null);
        setOver(true);
      }, BLACK);
    }, FACE);
  };
  /** Uma piscada na versão com susto. */
  const step = (from: Fright) => {
    const state = now.current;
    if (state.at >= from.beats.length) return;
    const time = performance.now();
    if (state.at > 0) state.best = Math.max(state.best, (time - state.since) / 1000);
    state.since = time;
    clearTimeout(state.staring);
    // A última cena já passou: ao abrir os olhos, é ele.
    if (state.at === from.beats.length - 1) return scare(from);
    state.at++;
    setAt(state.at);
    hush.current?.dread(from.beats[state.at], state.at, tensionAt(from, state.at));
    if (from.kind === "stare" && state.at === from.beats.length - 1) state.staring = window.setTimeout(() => !document.hidden && scare(from), from.wait * 1000);
  };
  /** A cena seguinte. Quem chama garante que ninguém está vendo. */
  const turn = () => {
    const state = now.current;
    if (mode === "asking") return;
    if (plan) return step(plan);
    if (state.at >= BLINKS) return;
    const time = performance.now();
    if (state.at > 0) state.best = Math.max(state.best, (time - state.since) / 1000);
    state.since = time;
    state.at++;
    setAt(state.at);
    hush.current?.blink(state.at, STORY[state.at]);
    if (state.at < BLINKS) return;
    setBest(state.best);
    hush.current?.end();
    state.ending = window.setTimeout(() => setOver(true), SILENCE);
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
    if (state.closing || mode === "asking" || state.at >= (plan ? plan.beats.length : BLINKS)) return;
    hush.current?.wake(STORY[state.at]);
    setShut(true);
    state.closing = window.setTimeout(() => {
      turn();
      state.closing = window.setTimeout(() => {
        setShut(false);
        // O olho precisa terminar de abrir antes de fechar de novo: a tela nunca pisca rápido.
        state.closing = window.setTimeout(() => (state.closing = 0), 420);
      }, DARK);
    }, DOWN);
  };
  /** Do começo, em uma das versões. */
  const begin = (next: "calm" | "fright") => {
    const state = now.current;
    clearTimeout(state.ending);
    clearTimeout(state.staring);
    Object.assign(state, { at: 0, best: 0, since: performance.now() });
    const road = next === "fright" ? planFright(Math.random, last.current) : null;
    setPlan(road);
    setMode(next);
    setAt(0);
    setOver(false);
    setFright(null);
    hush.current?.calm();
    hush.current?.wake(STORY[0]);
    if (road) hush.current?.dread(road.beats[0], 0, 0);
    else if (mode !== "asking") hush.current?.blink(0, STORY[0]);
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

  return (
    <>
      <div role="img" aria-label={t("scene")} className="lab-stage" data-scene={at}>
        <BlinkScene scene={plan ? plan.beats[at] : STORY[at]} />
      </div>
      <div aria-hidden className="lab-blink-lids" data-shut={shut || undefined} />
      <p role="status" className="sr-only">
        {fright ? t("fright.here") : plan ? t(`dread.${plan.beats[at].tell as "far"}`) : t(`story.${at as 0}`)}
      </p>
      {/* O rosto é pintado no começo, escondido: na hora, ele não pode atrasar nem um quadro. */}
      {plan && (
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
          <p className="text-[clamp(2rem,1.2rem+3.4vw,4.25rem)] italic leading-[1.02] tracking-[-0.01em]">{t(plan ? `fright.${plan.kind}` : "end")}</p>
          {best > 0 && <p className="mt-4 text-[1.1875rem]">{t("best", { seconds: format.number(best, { maximumFractionDigits: 1 }) })}</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-2 font-sans">
            <button type="button" onClick={() => begin(plan ? "fright" : "calm")} className="button bg-[#f3eee2] text-[#1b1e23]">
              <RotateCcw aria-hidden className="size-4.5" />
              {t("again")}
            </button>
            <button type="button" onClick={() => (plan ? begin("calm") : setMode("asking"))} className="button border border-[#f3eee2]/50 text-[#f3eee2]">
              {t(plan ? "fright.no" : "fright.other")}
            </button>
          </div>
        </div>
      )}
      <Controls>
        {/* Dá para sair da tensão a qualquer hora, sem sair da página. */}
        {!over && !fright && mode !== "asking" && (
          <button type="button" onClick={() => (plan ? begin("calm") : setMode("asking"))} className="button border border-line bg-raised text-[0.9375rem] hover:border-quiet">
            {t(plan ? "fright.no" : "fright.other")}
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
              hush.current?.wake(plan ? plan.beats[at] : STORY[at]);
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
