"use client";

import { useEffect, useRef, useState } from "react";
import { FlipVertical2 } from "lucide-react";
import { Anton } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { toneNow, useStill, useTone } from "@/components/lab/use-tone";
import { LIQUIDS, type LiquidId } from "@/lab/liquid/fluid";
import { mountLiquid, type Ink, type Push } from "@/lab/liquid/view";
import { createVoice } from "@/lab/liquid/voice";
import { openTilt } from "@/lab/senses/tilt";
import { createSpeaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const poster = Anton({ subsets: ["latin"], weight: "400", preload: false });

const INKS: Record<"light" | "dark", Record<LiquidId, Ink>> = {
  light: {
    water: { page: "#dcd4ff", word: "#4a22ff", thin: "#a6f0ff", deep: "#35c3f5", glint: "#ffffff" },
    honey: { page: "#ffe7ea", word: "#ff3d6e", thin: "#ffc531", deep: "#c25a00", glint: "#fff3c4" },
    metal: { page: "#ff5533", word: "#1c0a2e", thin: "#ffffff", deep: "#20202a", glint: "#ffffff" },
  },
  dark: {
    water: { page: "#0a0714", word: "#6a45ff", thin: "#8be9ff", deep: "#1c8fe0", glint: "#dffaff" },
    honey: { page: "#1a0610", word: "#c2124a", thin: "#ffb21f", deep: "#a84300", glint: "#ffe9a8" },
    metal: { page: "#16060a", word: "#ff4a26", thin: "#ffffff", deep: "#20202a", glint: "#ffffff" },
  },
};
/** Quanto cada seta inclina, e a pressa com que o recipiente gira, em radianos. */
const LEAN = 1.05;
const TURN = 7;

export default function LiquidLab() {
  const t = useTranslations("lab.items.liquid");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [liquid, setLiquid] = useState<LiquidId>("water");
  const [over, setOver] = useState(false);
  const kind = useRef<LiquidId>("water");
  const push = useRef<Push & { angle: number; base: number }>({ weight: { x: 0, y: 1 }, hand: null, angle: 0, base: 0 });
  const keys = useRef(new Set<string>());
  const wake = useRef(() => {});

  const tilt = useSense((opening) => openTilt(opening), { onStart: () => wake.current() });

  const { engine, failed } = useEngine(host, async (node) => {
    await document.fonts.load(`100px ${poster.style.fontFamily}`).catch(() => {});
    const speaker = createSpeaker(0.7);
    const voice = createVoice(speaker);
    wake.current = voice.wake;
    let last = performance.now();
    const view = mountLiquid(node, {
      inks: INKS[toneNow()],
      words: { water: t("words.water"), honey: t("words.honey"), metal: t("words.metal") },
      liquid: kind.current,
      font: poster.style.fontFamily,
      still,
      push() {
        const now = performance.now();
        const seconds = Math.min(0.05, (now - last) / 1000);
        last = now;
        const state = push.current;
        const sensor = tilt.read();
        if (sensor) state.weight = sensor.felt;
        else {
          const held = keys.current;
          const wanted = state.base + (held.has("ArrowDown") ? -state.base : 0) + (held.has("ArrowUp") ? Math.PI - state.base : 0) + (Number(held.has("ArrowRight")) - Number(held.has("ArrowLeft"))) * LEAN * (state.base ? -1 : 1);
          state.angle += Math.max(-TURN * seconds, Math.min(TURN * seconds, wanted - state.angle));
          state.weight = { x: Math.sin(state.angle), y: Math.cos(state.angle) };
        }
        return state;
      },
      onFlow: (energy, hit) => voice.flow(kind.current, energy, hit),
    });
    return {
      ...view,
      stop() {
        view.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(INKS[tone]), [engine, tone]);

  useEffect(() => {
    const held = keys.current;
    const onDown = (event: KeyboardEvent) => {
      if (!event.key.startsWith("Arrow")) return;
      event.preventDefault();
      held.add(event.key);
      wake.current();
    };
    const onUp = (event: KeyboardEvent) => held.delete(event.key);
    const onBlur = () => held.clear();
    addEventListener("keydown", onDown);
    addEventListener("keyup", onUp);
    addEventListener("blur", onBlur);
    return () => {
      removeEventListener("keydown", onDown);
      removeEventListener("keyup", onUp);
      removeEventListener("blur", onBlur);
    };
  }, []);

  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        className="lab-stage"
        onPointerMove={({ clientX, clientY, currentTarget }) => {
          const { left, top } = currentTarget.getBoundingClientRect();
          push.current.hand = { x: clientX - left, y: clientY - top };
        }}
        onPointerDown={() => wake.current()}
        onPointerUp={({ pointerType }) => {
          wake.current();
          if (pointerType === "touch") push.current.hand = null;
        }}
        onPointerCancel={() => (push.current.hand = null)}
        onPointerLeave={() => (push.current.hand = null)}
      />
      {failed && <Failed />}
      <Controls>
        <div role="group" aria-label={t("choose")} className="flex rounded-full border border-line bg-raised p-1">
          {LIQUIDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={liquid === id}
              onClick={() => {
                kind.current = id;
                setLiquid(id);
                wake.current();
                engine.current?.become(id);
              }}
              className={cn("min-h-11 rounded-full px-3.5 text-[0.9375rem] transition-colors sm:px-4", liquid === id ? "bg-ink text-page" : "hover:bg-surface")}
            >
              {t(`liquids.${id}`)}
            </button>
          ))}
        </div>
        {tilt.state !== "on" && (
          <button
            type="button"
            aria-pressed={over}
            onClick={() => {
              wake.current();
              push.current.base = over ? 0 : Math.PI;
              setOver(!over);
            }}
            className="button button-quiet text-[0.9375rem]"
          >
            <FlipVertical2 aria-hidden className="size-4.5" />
            {t("turn")}
          </button>
        )}
        <SenseCard id="motion" sense={tilt} why={t("why")} privacy={t("privacy")} without={t("without")} folded />
      </Controls>
    </>
  );
}
