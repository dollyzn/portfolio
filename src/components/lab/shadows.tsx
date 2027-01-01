"use client";

import { useEffect, useRef, useState } from "react";
import { Flame } from "lucide-react";
import { Berkshire_Swash } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { HandIcon } from "@/components/lab/hand-icon";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { openWatcher } from "@/lab/senses/watcher";
import { BEASTS, type Beast } from "@/lab/shadows/hands";
import { mountTheatre, type Light } from "@/lab/shadows/theatre";
import { createTune } from "@/lab/shadows/tune";
import { createSpeaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const swash = Berkshire_Swash({ subsets: ["latin"], weight: "400", preload: false });
const LIGHTS: Record<"light" | "dark", Light> = {
  light: { glow: "#fff3d6", wall: "#f7cf94", edge: "#d28a4a", print: "rgb(150 78 30 / 0.09)", shelf: "#8a4a22", rim: "#e9a55c", shadow: 0.88, candle: true },
  dark: { glow: "#ffc46b", wall: "#a8491a", edge: "#220a05", print: "rgb(60 12 0 / 0.16)", shelf: "#2a0f07", rim: "#c96a26", shadow: 0.94, candle: true },
};

export default function ShadowsLab() {
  const t = useTranslations("lab.items.shadows");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const tune = useRef<ReturnType<typeof createTune> | null>(null);
  const pressed = useRef({ x: 0, y: 0 });
  const [found, setFound] = useState<Beast[]>([]);
  const [last, setLast] = useState<Beast | null>(null);
  const [over, setOver] = useState(false);

  const { engine, failed } = useEngine(host, (node) => {
    const speaker = createSpeaker(0.9);
    const sounds = createTune(speaker);
    tune.current = sounds;
    const theatre = mountTheatre(node, {
      light: LIGHTS[tone],
      still,
      sounds,
      onBorn(beast) {
        setLast(beast);
        setFound((all) => (all.includes(beast) ? all : [...all, beast]));
      },
      onEnd: () => setOver(true),
    });
    return {
      ...theatre,
      stop() {
        theatre.stop();
        sounds.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(LIGHTS[tone]), [engine, tone]);

  const camera = useSense((opening) => openWatcher("hand", opening, (hands, _, video) => engine.current?.see(hands, video.videoHeight / video.videoWidth)), {
    onStart: () => engine.current?.watch(true),
    onStop: () => engine.current?.watch(false),
  });
  const act = (beast?: Beast) => {
    tune.current?.wake();
    engine.current?.pose(beast);
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const step = { ArrowLeft: [-0.06, 0], ArrowRight: [0.06, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[event.key];
      if (!step) return;
      event.preventDefault();
      engine.current?.nudge(step[0], step[1]);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [engine]);

  const next = BEASTS.find((beast) => !found.includes(beast));
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        className="lab-stage lab-shadows-stage"
        onPointerDown={({ clientX: x, clientY: y }) => (pressed.current = { x, y })}
        onPointerMove={({ clientX, clientY, currentTarget: { clientWidth, clientHeight } }) => engine.current?.point(clientX / clientWidth, clientY / clientHeight)}
        onPointerUp={({ clientX, clientY, currentTarget: { clientWidth, clientHeight } }) => {
          engine.current?.point(clientX / clientWidth, clientY / clientHeight);
          if (Math.hypot(clientX - pressed.current.x, clientY - pressed.current.y) < 12) act();
        }}
      />
      <p role="status" className="sr-only">
        {last && t("born", { beast: t(`beasts.${last}`), count: found.length, total: BEASTS.length })}
      </p>
      {over && (
        <div className={cn(swash.className, "lab-shadows-end")}>
          <p className="text-[clamp(3.5rem,2rem+6vw,7rem)] leading-none">{t("end")}</p>
          <button
            type="button"
            onClick={() => {
              tune.current?.wake();
              engine.current?.relight();
              setFound([]);
              setLast(null);
              setOver(false);
            }}
            className="button mt-8 bg-[#ffd796] font-sans text-[#2a0f07]"
          >
            <Flame aria-hidden className="size-4.5" />
            {t("again")}
          </button>
        </div>
      )}
      {failed && <Failed />}
      <Controls>
        {!over && (
          <div role="group" aria-label={t("poses")} className="grid grid-cols-6 rounded-[1.75rem] border border-line bg-raised p-1.5">
            {BEASTS.map((beast) => (
              <button
                key={beast}
                type="button"
                onClick={() => act(beast)}
                aria-label={t("make", { beast: t(`beasts.${beast}`) })}
                title={t(`beasts.${beast}`)}
                data-next={beast === next || undefined}
                className={cn("icon-button lab-shadows-pose", found.includes(beast) ? "bg-ink text-page" : "text-ink hover:bg-surface")}
              >
                <HandIcon pose={beast} className="size-7" />
              </button>
            ))}
          </div>
        )}
        <SenseCard
          id="camera"
          sense={{
            ...camera,
            start() {
              tune.current?.wake();
              camera.start();
            },
          }}
          why={t("why")}
          privacy={t("privacy")}
          without={t("without")}
          folded={found.length > 1}
        />
      </Controls>
    </>
  );
}
