"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, Camera, Film, Target, X } from "lucide-react";
import { Martian_Mono } from "next/font/google";
import { useFormatter, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { keepCanvas } from "@/lab/keep";
import { openCamera } from "@/lab/senses/media";
import { LONG, WAYS, type Way } from "@/lab/slit/delay";
import type { Stage } from "@/lab/slit/dancer";
import { mountSlit } from "@/lab/slit/slit";
import { createSpeaker, hissOf } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const mono = Martian_Mono({ subsets: ["latin"], weight: "600", preload: false });
const ICONS = { down: ArrowDown, side: ArrowRight, out: Target };
const STAGES: Record<"light" | "dark", Stage> = {
  light: { wall: "#ffd21f", line: "#f5bf00", floor: "#e79a00", spot: "#fff3c2", skin: "#a8623a", dress: "#e5261f", veil: "#ff8a7a", hair: "#1a1512" },
  dark: { wall: "#17171b", line: "#25252b", floor: "#0c0c0f", spot: "#ffd21f", skin: "#a8623a", dress: "#e5261f", veil: "#ff8a7a", hair: "#1a1512" },
};
const FLASH = 260;

export default function SlitLab() {
  const t = useTranslations("lab.items.slit");
  const format = useFormatter();
  const host = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const tone = useTone();
  const still = useStill();
  const lean = useRef<number | null>(null);
  const sounds = useRef<ReturnType<typeof createSpeaker> | null>(null);
  const [way, setWay] = useState<Way>("down");
  const [span, setSpan] = useState(0.75);
  const [clip, setClip] = useState<HTMLVideoElement | null>(null);
  const [broken, setBroken] = useState(false);
  const [taken, setTaken] = useState(0);

  const { engine, failed } = useEngine(host, (node) => {
    sounds.current = createSpeaker(0.7);
    const slit = mountSlit(node, { stage: STAGES[tone], still, lean: () => lean.current });
    slit.stretch(0.75);
    return {
      ...slit,
      stop() {
        slit.stop();
        sounds.current?.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(STAGES[tone]), [engine, tone]);

  const camera = useSense((opening) => openCamera(opening), {
    onStart: ({ video }) => {
      drop();
      engine.current?.show({ draw: video, mirror: true });
    },
    onStop: () => engine.current?.show(null),
  });
  const drop = () => {
    if (!clip) return;
    clip.pause();
    URL.revokeObjectURL(clip.src);
    setClip(null);
  };
  useEffect(
    () => () => {
      if (!clip) return;
      clip.pause();
      URL.revokeObjectURL(clip.src);
    },
    [clip],
  );
  useEffect(() => {
    if (!clip) return;
    const onHide = () => void (document.hidden ? clip.pause() : clip.play().catch(() => {}));
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [clip]);

  const showFile = async (chosen: File | undefined) => {
    if (!chosen) return;
    const video = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, src: URL.createObjectURL(chosen) });
    try {
      await video.play();
      if (!video.videoWidth) throw new Error("sem imagem");
      camera.stop();
      drop();
      setClip(video);
      setBroken(false);
      engine.current?.show({ draw: video, mirror: false });
    } catch {
      URL.revokeObjectURL(video.src);
      setBroken(true);
    }
  };

  /** O obturador: dois estalos secos, com o tempo da faixa entre eles. */
  const click = () => {
    const { audio, out } = sounds.current!.wake();
    for (const [wait, pitch] of [[0, 3200], [0.09 + span * 0.12, 2100]]) {
      const at = audio.currentTime + wait;
      const hit = audio.createBufferSource();
      hit.buffer = hissOf(audio);
      const band = audio.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = pitch;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.5, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
      hit.connect(band).connect(gain).connect(out);
      hit.start(at, Math.random());
      hit.stop(at + 0.06);
    }
  };
  const shoot = () => {
    const shot = engine.current?.photo();
    if (!shot) return;
    click();
    setTaken((count) => count + 1);
    const paint = shot.getContext("2d")!;
    const size = Math.max(16, Math.min(shot.width, shot.height) * 0.026);
    paint.font = `600 ${size}px ${mono.style.fontFamily}`;
    paint.textBaseline = "bottom";
    const lines = [t("stamp", { seconds: format.number(LONG * span, { maximumFractionDigits: 1 }) }), "nsantos.dev/lab"];
    const wide = Math.max(...lines.map((line) => paint.measureText(line).width));
    paint.fillStyle = "#17171b";
    paint.fillRect(size, shot.height - size * 4.6, wide + size * 1.6, size * 3.6);
    paint.fillStyle = "#ffd21f";
    lines.forEach((line, at) => paint.fillText(line, size * 1.8, shot.height - size * (2.8 - at * 1.4)));
    void keepCanvas(shot, "camera-do-tempo.png");
  };
  const steer = (step: number) => (lean.current = Math.max(-1, Math.min(1, (lean.current ?? 0) + step)));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as Element).closest("input")) return;
      const step = { ArrowLeft: -0.3, ArrowRight: 0.3 }[event.key];
      if (!step) return;
      event.preventDefault();
      steer(step);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const own = camera.state === "on" || clip;
  const past = t("ago", { seconds: format.number(LONG * span, { maximumFractionDigits: 1 }) });
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={own ? t("sceneOwn") : t("scene")}
        className="lab-stage"
        onPointerMove={({ clientX, currentTarget }) => (lean.current = (clientX / currentTarget.clientWidth - 0.5) * 2)}
        onPointerLeave={() => (lean.current = null)}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void showFile(event.dataTransfer.files[0]);
        }}
      />
      {/* A régua do tempo: onde é agora e onde já passou. */}
      <div className={cn(mono.className, "lab-slit-ruler")} data-way={way}>
        <span>{t("now")}</span>
        <i aria-hidden />
        <span>{past}</span>
      </div>
      {taken > 0 && <div key={taken} aria-hidden className="lab-slit-shot" style={{ animationDuration: `${FLASH}ms` }} />}
      {failed && <Failed />}
      <Controls>
        <input ref={file} type="file" accept="video/*" tabIndex={-1} aria-hidden onChange={(event) => void showFile(event.target.files?.[0])} className="hidden" />
        {broken && (
          <p role="alert" className="rounded-2xl bg-raised px-4 py-2 text-[0.9375rem] text-ink">
            {t("broken")}
          </p>
        )}
        <div className="flex max-w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-[1.75rem] border border-line bg-raised p-1.5 pr-4">
          <div role="group" aria-label={t("choose")} className="flex">
            {WAYS.map((id) => {
              const Icon = ICONS[id];
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={way === id}
                  onClick={() => {
                    setWay(id);
                    engine.current?.turn(id);
                  }}
                  className={cn("icon-button", way === id ? "bg-ink text-page" : "hover:bg-surface")}
                >
                  <Icon aria-hidden className="size-5" />
                  <span className="sr-only">{t(`ways.${id}`)}</span>
                </button>
              );
            })}
          </div>
          <label className="flex min-h-11 items-center gap-2.5 text-[0.9375rem]">
            {t("span")}
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={span}
              aria-valuetext={past}
              onChange={({ target }) => {
                setSpan(Number(target.value));
                engine.current?.stretch(Number(target.value));
              }}
              className="lab-slit-range w-24"
            />
          </label>
        </div>
        <button type="button" onClick={shoot} className="button button-primary text-[0.9375rem]">
          <Camera aria-hidden className="size-4.5" />
          {t("shoot")}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!clip) return file.current?.click();
            drop();
            engine.current?.show(null);
          }}
          className="button button-quiet text-[0.9375rem]"
        >
          {clip ? <X aria-hidden className="size-4.5" /> : <Film aria-hidden className="size-4.5" />}
          {clip ? t("removeClip") : t("upload")}
        </button>
        <SenseCard id="camera" sense={camera} why={t("why")} privacy={t("privacy")} without={t("without")} folded={Boolean(clip)} />
      </Controls>
    </>
  );
}
