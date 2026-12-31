"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { EyeClosed, RotateCcw } from "lucide-react";
import { IM_Fell_English } from "next/font/google";
import { useFormatter, useTranslations } from "next-intl";
import { BlinkScene } from "@/components/lab/blink-scene";
import { Controls } from "@/components/lab/experiment";
import { SenseCard } from "@/components/lab/stage";
import { useSense } from "@/components/lab/use-sense";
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

export default function BlinkLab() {
  const t = useTranslations("lab.items.blink");
  const format = useFormatter();
  const [at, setAt] = useState(0);
  const [over, setOver] = useState(false);
  const [shut, setShut] = useState(false);
  /** O maior tempo de olhos abertos, em segundos. */
  const [best, setBest] = useState(0);
  const now = useRef({ at: 0, since: 0, closing: 0, best: 0, ending: 0 });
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
      sounds.stop();
      speaker.stop();
    };
  }, []);

  /** A cena seguinte. Quem chama garante que ninguém está vendo. */
  const turn = () => {
    const state = now.current;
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
    if (state.closing || state.at >= BLINKS) return;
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
  const again = () => {
    Object.assign(now.current, { at: 0, best: 0, since: performance.now() });
    setAt(0);
    setOver(false);
    hush.current?.blink(0, STORY[0]);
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
        <BlinkScene scene={STORY[at]} />
      </div>
      <div aria-hidden className="lab-blink-lids" data-shut={shut || undefined} />
      <p role="status" className="sr-only">
        {t(`story.${at as 0}`)}
      </p>
      {at === 0 && <p className={cn(fell.className, "lab-blink-title italic")}>{t("title")}</p>}
      {over && (
        <div className={cn(fell.className, "lab-blink-end")}>
          <p className="text-[clamp(2rem,1.2rem+3.4vw,4.25rem)] italic leading-[1.02] tracking-[-0.01em]">{t("end")}</p>
          {best > 0 && <p className="mt-4 text-[1.1875rem]">{t("best", { seconds: format.number(best, { maximumFractionDigits: 1 }) })}</p>}
          <button type="button" onClick={again} className="button mt-6 bg-[#f3eee2] font-sans text-[#1b1e23]">
            <RotateCcw aria-hidden className="size-4.5" />
            {t("again")}
          </button>
        </div>
      )}
      <Controls>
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
          !over && (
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
              hush.current?.wake(STORY[at]);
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
