"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Play, RotateCcw } from "lucide-react";
import { Caprasimo } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { keepCanvas } from "@/lab/keep";
import { noteOf, pitchOf } from "@/lab/pitch";
import { openEar } from "@/lab/senses/media";
import { createSpeaker } from "@/lab/audio/speaker";
import { mountSky, type Inks } from "@/lab/whistle/sky";
import { createSong } from "@/lab/whistle/song";
import { cn } from "@/lib/utils";

const caprasimo = Caprasimo({ subsets: ["latin"], weight: "400", preload: false });
const INKS: Record<"light" | "dark", Inks> = {
  light: { sky: ["#ffc9c2", "#fff0e6"], far: ["#b9bdf0", "#7f88e2"], near: "#2a37b8", dots: "#6d78ec", line: "#ff5327", sun: "#ff7a3d", bird: "#1a2170", throat: "#ff5327", belly: "#fff6ef" },
  dark: { sky: ["#1a1f8f", "#5a3fb4"], far: ["#4a3fae", "#2b2a86"], near: "#0c0f4a", dots: "#3a3fb0", line: "#ff8a5c", sun: "#ffc9ba", bird: "#fff0ea", throat: "#ff6a3a", belly: "#1a1f8f" },
};
/** O alcance do cursor, em notas: o pé e o topo do céu. */
const REACH = { low: 66, high: 91 };
/** O trecho em que se procura a nota, em amostras. */
const WINDOW = 2048;

export default function WhistleLab() {
  const t = useTranslations("lab.items.whistle");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const song = useRef<ReturnType<typeof createSong> | null>(null);
  const heard = useRef<{ note: number; loud: number; at: number } | null>(null);
  const hand = useRef({ on: false, y: 0.5, keys: 0 });
  const [state, setState] = useState<"waiting" | "flying" | "resting" | "over">("waiting");
  const [note, setNote] = useState<number | null>(null);

  const { engine, failed } = useEngine(host, (node) => {
    const speaker = createSpeaker(0.9, -12);
    const sounds = createSong(speaker);
    song.current = sounds;
    const sky = mountSky(node, {
      inks: INKS[tone],
      still,
      hear() {
        const own = hand.current;
        if (own.keys) own.y = Math.min(1, Math.max(0, own.y - own.keys * 0.011));
        if (own.on || own.keys) return { note: REACH.high + (REACH.low - REACH.high) * own.y, loud: 0.6, free: REACH };
        const last = heard.current;
        return last && performance.now() - last.at < 90 ? last : null;
      },
      sing: (point) => (point ? sounds.sing(point.tone, point.loud) : sounds.hush()),
      onState(next, at) {
        setState(next);
        setNote(next === "flying" && at !== null ? Math.round(at) : null);
        if (next === "over") hand.current.on = false;
      },
    });
    return {
      ...sky,
      stop() {
        sky.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(INKS[tone]), [engine, tone]);

  const mic = useSense(
    (opening) => {
      const last = new Float32Array(WINDOW);
      return openEar(opening, (block, rate) => {
        last.copyWithin(0, block.length);
        last.set(block, WINDOW - block.length);
        let sum = 0;
        for (const value of last) sum += value ** 2;
        const loud = Math.sqrt(sum / WINDOW);
        if (loud < 0.008) return;
        const hertz = pitchOf(last, rate, { low: 85, high: 4200, sure: 0.86 });
        if (hertz) heard.current = { note: noteOf(hertz), loud: Math.min(1, loud * 6), at: performance.now() };
      });
    },
    { onStop: () => (heard.current = null) },
  );
  // Terminado o voo, o microfone já não serve para nada: desliga antes de tocar de volta.
  const stopMic = useRef(mic.stop);
  useEffect(() => {
    stopMic.current = mic.stop;
  });
  useEffect(() => {
    if (state === "over" && heard.current) stopMic.current();
  }, [state]);

  const take = (y: number) => {
    if (state === "over") return;
    song.current?.wake();
    Object.assign(hand.current, { on: true, y });
  };
  const again = () => {
    engine.current?.again();
    hand.current.on = false;
    setNote(null);
  };
  useEffect(() => {
    const step: Record<string, number> = { ArrowUp: 1, ArrowDown: -1 };
    const onDown = (event: KeyboardEvent) => {
      if (!(event.key in step)) return;
      event.preventDefault();
      song.current?.wake();
      hand.current.keys = step[event.key];
    };
    const onUp = ({ key }: KeyboardEvent) => {
      if (key in step) hand.current.keys = 0;
    };
    addEventListener("keydown", onDown);
    addEventListener("keyup", onUp);
    return () => {
      removeEventListener("keydown", onDown);
      removeEventListener("keyup", onUp);
    };
  }, []);

  const listening = mic.state === "on";
  const names = t("notes").split(" ");
  /** Do alto do céu ao pé da serra, de 0 a 1. */
  const heightAt = (y: number, box: HTMLElement) => {
    const tall = box.clientHeight > box.clientWidth;
    const [top, low] = [box.clientHeight * (tall ? 0.15 : 0.16), box.clientHeight * (tall ? 0.5 : 0.62)];
    return Math.min(1, Math.max(0, (y + 22 - top) / (low - top)));
  };
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-state={state}
        className="lab-stage"
        onPointerDown={({ clientY, currentTarget, pointerId, isPrimary }) => {
          if (!isPrimary) return;
          currentTarget.setPointerCapture(pointerId);
          take(heightAt(clientY, currentTarget));
        }}
        onPointerMove={({ clientY, currentTarget }) => (hand.current.y = heightAt(clientY, currentTarget))}
        onPointerUp={({ pointerType }) => {
          // O dedo que sai deixa o pássaro planar; o cursor continua no comando.
          if (pointerType !== "mouse") hand.current.on = false;
        }}
        onPointerCancel={() => (hand.current.on = false)}
      />
      <p role="status" className={cn(caprasimo.className, "lab-whistle-call")} data-on={state === "waiting" || state === "resting" || undefined}>
        {state === "waiting" || state === "resting" ? t(listening ? "callMic" : "call") : ""}
      </p>
      {note !== null && (
        <p aria-hidden className={cn(caprasimo.className, "lab-whistle-note")}>
          {names[((note % 12) + 12) % 12]}
          <sub>{Math.floor(note / 12) - 1}</sub>
        </p>
      )}
      {failed && <Failed />}
      <Controls>
        {state === "over" ? (
          <>
            <button
              type="button"
              onClick={() => {
                song.current?.wake();
                engine.current?.replay();
              }}
              className="button button-primary text-[0.9375rem]"
            >
              <Play aria-hidden className="size-4.5" />
              {t("replay")}
            </button>
            <button
              type="button"
              onClick={() => {
                const shot = engine.current?.photo();
                if (shot) void keepCanvas(shot, "assobio.png");
              }}
              className="button button-quiet text-[0.9375rem]"
            >
              <Download aria-hidden className="size-4.5" />
              {t("save")}
            </button>
            <button type="button" onClick={again} className="button button-quiet text-[0.9375rem]">
              <RotateCcw aria-hidden className="size-4.5" />
              {t("again")}
            </button>
          </>
        ) : (
          <SenseCard
            id="microphone"
            sense={{
              ...mic,
              start() {
                song.current?.wake();
                hand.current.on = false;
                mic.start();
              },
            }}
            why={t("why")}
            privacy={t("privacy")}
            without={t("without")}
          />
        )}
      </Controls>
    </>
  );
}
