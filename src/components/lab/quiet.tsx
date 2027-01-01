"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { useAwakeScreen } from "@/components/lab/use-awake-screen";
import { useEngine } from "@/components/lab/use-engine";
import { useStill, useTone } from "@/components/lab/use-tone";
import type { Inks } from "@/lab/quiet/beasts";
import { record } from "@/lab/quiet/record";
import { mountRiver, type River } from "@/lab/quiet/river";
import { createBankside, type Bankside } from "@/lab/quiet/sound";
import { BEASTS, createVisit, TREMOR, type BeastId } from "@/lab/quiet/visit";
import { trailStore } from "@/lab/trail";
import { cn } from "@/lib/utils";

const INKS: Record<"light" | "dark", Inks> = {
  light: { page: "#f2e8d0", paper: "#fbf4e2", ink: "#16302c", leaf: "#8fab55", water: "#5fb0b4", sun: "#e0592b", gold: "#eda92a", sky: "#f6cf8f", dusk: "#7f8cc0" },
  dark: { page: "#35507c", paper: "#f3ead3", ink: "#0a1426", leaf: "#4f8a66", water: "#3f86ab", sun: "#ee6f3e", gold: "#f3b63c", sky: "#6c62a0", dusk: "#7a84bd" },
};
/** Depois de quantos segundos parado os textos saem da frente. */
const CLEAR = 4;
const clockOf = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export default function QuietLab() {
  const t = useTranslations("lab.items.quiet");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const best = useSyncExternalStore(record.subscribe, record.read, () => 0);
  const [visit] = useState(createVisit);
  const river = useRef<River | null>(null);
  const sound = useRef<Bankside | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const [view, setView] = useState({ patience: 0, here: 0, hush: false });
  const [news, setNews] = useState<BeastId | "scared" | null>(null);

  const { engine } = useEngine(host, (node) => {
    const bank = createBankside();
    sound.current = bank;
    // Quem veio da galeria já clicou no site, e o som pode começar sozinho.
    if (navigator.userActivation?.hasBeenActive) bank.wake();
    const made = mountRiver(node, {
      inks: INKS[tone],
      still,
      visit,
      onStep(seconds) {
        for (const id of visit.step(seconds)) {
          bank.arrive(id);
          setNews(id);
          // Aqui, usar é esperar.
          if (id === "capybara") trailStore.mark("quiet", 2);
        }
        bank.feel(visit.here, visit.patience);
        const patience = Math.floor(visit.patience);
        const here = visit.here.filter(({ away }) => !away).length;
        setView((now) => (now.patience === patience && now.here === here ? now : { patience, here, hush: patience >= CLEAR }));
      },
    });
    river.current = made;
    return {
      paint: made.paint,
      stop() {
        record.keep(visit.best);
        river.current = sound.current = null;
        made.stop();
        bank.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(INKS[tone]), [engine, tone]);
  useAwakeScreen(true);

  const move = useEffectEvent((event: Event) => {
    // Só quem pode ligar o som é toque, clique ou tecla.
    if (navigator.userActivation?.hasBeenActive) sound.current?.wake();
    let at: { x: number; y: number } | undefined;
    if (event instanceof MouseEvent) {
      at = { x: event.clientX, y: event.clientY };
      const last = (from.current ??= at);
      if (event.type === "pointermove" && Math.hypot(at.x - last.x, at.y - last.y) < TREMOR) return;
      from.current = at;
    }
    const long = visit.patience;
    const gone = visit.scare();
    if (long > 3) record.keep(visit.best);
    if (!gone.length) return;
    const box = host.current?.getBoundingClientRect();
    river.current?.scare(gone, at && box && at.x - box.left, at && box && at.y - box.top);
    sound.current?.scare(gone);
    setNews("scared");
  });
  useEffect(() => {
    const on = (event: Event) => move(event);
    const names = ["pointermove", "pointerdown", "pointerup", "wheel", "keydown", "focusin", "visibilitychange"];
    for (const name of names) addEventListener(name, on, { passive: true, capture: true });
    return () => names.forEach((name) => removeEventListener(name, on, { capture: true }));
  }, []);

  const next = BEASTS[view.here];
  return (
    <>
      <div ref={host} role="img" aria-label={t("scene")} data-here={view.here} data-hush={view.hush} className="lab-stage" />
      <Controls>
        <div className="lab-quiet-note">
          <p role="status">{news ? t(`news.${news}`) : t("start")}</p>
          <p className="lab-quiet-count">
            <span aria-hidden className="lab-quiet-dots">
              {BEASTS.map((id, at) => (
                <i key={id} className={cn(at < view.here && "on", id === next && "next")} />
              ))}
            </span>
            {/* O relógio muda a cada segundo: quem ouve a página recebe só as chegadas. */}
            <span aria-hidden className="tabular-nums">
              {clockOf(view.patience)}
            </span>
            {best >= 5 && <span>{t("best", { time: clockOf(best) })}</span>}
          </p>
        </div>
      </Controls>
    </>
  );
}
