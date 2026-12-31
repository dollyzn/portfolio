"use client";

import { useEffect, useMemo, useRef } from "react";
import { Fraunces } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { openWatcher, type Point } from "@/lab/senses/watcher";
import { createSteady, eyeFrom, REST, within, type Eye } from "@/lab/window/eye";
import { mountWindow } from "@/lab/window/scene";

const serif = Fraunces({ subsets: ["latin"], style: "italic", weight: "500", preload: false });

/** Sem rosto por este tempo, em ms, a cena volta a passear sozinha. */
const LOST = 1200;
const STEP = 0.35;

export default function WindowLab() {
  const t = useTranslations("lab.items.window");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const pointer = useRef<Eye | null>(null);
  const face = useRef<{ eye: Eye; at: number } | null>(null);
  const steady = useMemo(() => ({ x: createSteady(), y: createSteady(), z: createSteady(0.7, 0.5) }), []);

  const onSeen = ([points]: Point[][], at: number, video: HTMLVideoElement) => {
    if (!points) return;
    const raw = eyeFrom(points[0], points[1], video.videoHeight / video.videoWidth);
    const seconds = face.current ? Math.min(0.2, (at - face.current.at) / 1000) : 0;
    face.current = { eye: { x: steady.x(raw.x, seconds), y: steady.y(raw.y, seconds), z: steady.z(raw.z, seconds) }, at };
  };
  const camera = useSense((opening) => openWatcher("face", opening, onSeen), { onStop: () => (face.current = null) });

  const { engine, failed } = useEngine(host, async (node) => {
    await document.fonts.load(`italic 500 150px ${serif.style.fontFamily}`).catch(() => {});
    return mountWindow(node, {
      tone,
      still,
      secret: { text: t("secret"), font: serif.style.fontFamily },
      eye: () => (face.current && performance.now() - face.current.at < LOST ? face.current.eye : pointer.current),
    });
  });
  useEffect(() => engine.current?.paint(tone), [engine, tone]);

  useEffect(() => {
    const onMove = ({ clientX, clientY }: PointerEvent) => {
      pointer.current = { x: (clientX / innerWidth - 0.5) * 5.6, y: (0.5 - clientY / innerHeight) * 2.8, z: REST.z };
    };
    const onKey = (event: KeyboardEvent) => {
      const move = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, STEP], ArrowDown: [0, -STEP] }[event.key];
      if (!move) return;
      event.preventDefault();
      const { x, y, z } = pointer.current ?? REST;
      pointer.current = within({ x: x + move[0], y: y + move[1], z });
    };
    addEventListener("pointermove", onMove);
    addEventListener("pointerdown", onMove);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerdown", onMove);
      removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <>
      <div ref={host} role="img" aria-label={t("scene")} className="lab-stage" />
      {failed && <Failed />}
      <Controls>
        <SenseCard id="camera" sense={camera} why={t("why")} privacy={t("privacy")} without={t("without")} />
      </Controls>
    </>
  );
}
