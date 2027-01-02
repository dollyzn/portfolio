"use client";

import { useEffect, useMemo, useRef } from "react";
import { Fraunces } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { toneNow, useStill, useTone } from "@/components/lab/use-tone";
import { createSpeaker } from "@/lab/audio/speaker";
import { openWatcher, type Point } from "@/lab/senses/watcher";
import { createSteady, eyeFrom, REST, within, type Eye } from "@/lab/window/eye";
import { mountWindow } from "@/lab/window/scene";

const serif = Fraunces({ subsets: ["latin"], style: "italic", weight: "500", preload: false });

/** Sem rosto por este tempo, em ms, a cena volta a passear sozinha. */
const LOST = 1200;
const STEP = 0.35;
/** "Au clair de la lune", canção popular francesa: andar com o olhar gira a manivela da caixinha de música. */
const TUNE = [0, 0, 0, 2, 4, 2, 0, 4, 2, 2, 0, 0, 0, 0, 2, 4, 2, 0, 4, 2, 2, 0, 2, 2, 2, 2, -3, -3, 2, 0, -1, -3, -5, 0, 0, 0, 2, 4, 2, 0, 4, 2, 2, 0];

export default function WindowLab() {
  const t = useTranslations("lab.items.window");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const pointer = useRef<Eye | null>(null);
  const face = useRef<{ eye: Eye; at: number } | null>(null);
  const wake = useRef(() => {});
  const steady = useMemo(() => ({ x: createSteady(), y: createSteady(), z: createSteady(0.7, 0.5) }), []);

  const onSeen = ([points]: Point[][], at: number, video: HTMLVideoElement) => {
    if (!points) return;
    const raw = eyeFrom(points[0], points[1], video.videoHeight / video.videoWidth);
    const seconds = face.current ? Math.min(0.2, (at - face.current.at) / 1000) : 0;
    face.current = { eye: { x: steady.x(raw.x, seconds), y: steady.y(raw.y, seconds), z: steady.z(raw.z, seconds) }, at };
  };
  const camera = useSense((opening) => openWatcher("face", opening, onSeen), { onStart: () => wake.current(), onStop: () => (face.current = null) });

  const { engine, failed } = useEngine(host, async (node) => {
    await document.fonts.load(`italic 500 150px ${serif.style.fontFamily}`).catch(() => {});
    const speaker = createSpeaker(0.6);
    wake.current = () => void speaker.wake();
    const panel = node.closest(".lab-window");
    let step = 0;
    const pluck = (tone: number, wait = 0, volume = 0.16) => {
      const sound = speaker.now;
      if (!sound) return;
      const at = sound.audio.currentTime + wait;
      for (const [ratio, loud, long] of [[1, 1, 1.4], [4.02, 0.3, 0.35], [6.3, 0.1, 0.12]]) {
        const gain = sound.audio.createGain();
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(volume * loud, at + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
        gain.connect(sound.out);
        const voice = sound.audio.createOscillator();
        voice.frequency.value = 784 * 2 ** (tone / 12) * ratio;
        voice.connect(gain);
        voice.start(at);
        voice.stop(at + long);
      }
    };
    const window = mountWindow(node, {
      tone: toneNow(),
      still,
      secret: { texts: [t("secrets.first"), t("secrets.second"), t("secrets.third"), t("secrets.last")], font: serif.style.fontFamily },
      eye: () => (face.current && performance.now() - face.current.at < LOST ? face.current.eye : pointer.current),
      onStep: () => pluck(TUNE[step++ % TUNE.length]),
      onFound(hour) {
        panel?.setAttribute("data-hour", hour);
        [0, 4, 7, 12, 16].forEach((tone, at) => pluck(tone, at * 0.11, 0.2));
      },
    });
    return {
      ...window,
      stop() {
        window.stop();
        panel?.removeAttribute("data-hour");
        speaker.stop();
      },
    };
  });
  useEffect(() => {
    // Trocar o tema recomeça o dia.
    host.current?.closest(".lab-window")?.removeAttribute("data-hour");
    engine.current?.paint(tone);
  }, [engine, tone]);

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
    const onWake = () => wake.current();
    addEventListener("pointerup", onWake);
    addEventListener("keydown", onWake);
    addEventListener("pointermove", onMove);
    addEventListener("pointerdown", onMove);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("pointerup", onWake);
      removeEventListener("keydown", onWake);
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
