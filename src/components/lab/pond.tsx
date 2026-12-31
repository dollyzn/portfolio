"use client";

import { useEffect, useRef, useState } from "react";
import { AppWindow, Columns2, Maximize, Wheat } from "lucide-react";
import { Shippori_Mincho } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { useEngine } from "@/components/lab/use-engine";
import { useStill, useTone } from "@/components/lab/use-tone";
import { mountLake, type Census, type Water } from "@/lab/pond/lake";
import { breeze, createSpeaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const brush = Shippori_Mincho({ subsets: ["latin"], weight: "700", preload: false });

const WATERS: Record<"light" | "dark", Water> = {
  light: { deep: "#0c5a6b", shallow: "#2fa39b", stone: "#7cc4a8", light: "#f2ffe0", shade: "#06303f", paper: "#f3e9d6", greens: { pad: "#3f8f4a", rim: "#7cc062", vein: "#6fb35c", petal: "#ffd3e0", heart: "#ffc531" } },
  dark: { deep: "#03111f", shallow: "#0b3a52", stone: "#1d5a66", light: "#7fb8ff", shade: "#01060c", paper: "#100d14", greens: { pad: "#17463c", rim: "#2c6e5a", vein: "#27614f", petal: "#e9d5ff", heart: "#ffd86b" } },
};
/** Escala japonesa, para cada peixe que troca de janela. */
const KOTO = [0, 1, 5, 7, 8, 12, 13, 17];
/** A janela que esta página abriu, e não a que a pessoa já tinha. */
const SECOND = "segunda";

export default function PondLab() {
  const t = useTranslations("lab.items.pond");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const second = new URLSearchParams(location.search).has(SECOND);
  // No celular não existe uma janela ao lado da outra: as duas ficam na mesma tela.
  const [alone] = useState(() => !matchMedia("(pointer: fine) and (min-width: 48rem)").matches && !second);
  const [split, setSplit] = useState(alone);
  const [blocked, setBlocked] = useState(false);
  const [census, setCensus] = useState<Census>({ here: 0, there: 0, windows: 1, covered: false });
  const wake = useRef(() => {});

  const { engine, failed } = useEngine(host, (node) => {
    const speaker = createSpeaker(0.7);
    let stream: ReturnType<typeof breeze> | undefined;
    wake.current = () => {
      stream ??= breeze(speaker.wake(), "bandpass", 900, 0.6);
      stream.gain.gain.value = 0.012;
    };
    const note = (from: number, to: number, volume: number, long: number, type: OscillatorType) => {
      const sound = speaker.now;
      if (!sound) return;
      const at = sound.audio.currentTime;
      const gain = sound.audio.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(volume, at + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
      const voice = sound.audio.createOscillator();
      voice.type = type;
      voice.frequency.setValueAtTime(from, at);
      voice.frequency.exponentialRampToValueAtTime(to, at + long * 0.4);
      voice.connect(gain).connect(sound.out);
      voice.start(at);
      voice.stop(at + long);
    };
    const lake = mountLake(node, {
      water: WATERS[tone],
      still,
      panes: split,
      room: () => ({ top: 72, bottom: (document.querySelector<HTMLElement>(".lab-dock")?.offsetHeight ?? 200) + 28 }),
      onCensus: setCensus,
      onCross(into) {
        const pitch = 220 * 2 ** (KOTO[Math.floor(Math.random() * KOTO.length)] / 12) * (into ? 2 : 1);
        note(pitch * 1.01, pitch, into ? 0.11 : 0.05, 1.6, "triangle");
      },
      onDrop: () => note(420, 1150, 0.16, 0.13, "sine"),
    });
    return {
      ...lake,
      stop() {
        lake.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(WATERS[tone]), [engine, tone]);
  useEffect(() => engine.current?.split(split), [engine, split]);
  useEffect(() => {
    if (!second) return;
    document.documentElement.dataset.labSecond = "";
    return () => void delete document.documentElement.dataset.labSecond;
  }, [second]);

  const openSecond = () => {
    wake.current();
    const { availWidth, availHeight } = screen;
    const [left, top] = [(screen as { availLeft?: number }).availLeft ?? 0, (screen as { availTop?: number }).availTop ?? 0];
    const [width, height] = [Math.min(600, Math.round(availWidth * 0.36)), Math.min(720, Math.round(availHeight * 0.7))];
    const opened = window.open(`${location.pathname}?${SECOND}`, `nsantos-lab-${SECOND}`, `popup,width=${width},height=${height},left=${left + availWidth - width - 40},top=${top + 90}`);
    setBlocked(!opened);
    setSplit(!opened);
  };

  const together = census.windows > 1 && !census.covered;
  return (
    <>
      <div ref={host} role="img" aria-label={t(split ? "sceneSplit" : "scene")} className="lab-stage" onPointerUp={() => wake.current()} />
      {failed && <Failed />}
      <Controls>
        <div className="lab-pond-plate">
          <p className={cn(brush.className, "flex items-baseline gap-2 text-[2.5rem] leading-none tabular-nums")}>
            {census.here}
            {together && (
              <>
                <span className="text-xl text-soft">+</span>
                {census.there}
              </>
            )}
          </p>
          <p className={cn("mt-1 max-w-[17rem] text-[0.9375rem] leading-snug text-soft", split && "max-sm:sr-only")}>
            {t(split ? "countSplit" : census.covered ? (second ? "dragMe" : "covered") : together ? "countBoth" : second ? "lost" : "count")}
          </p>
          {blocked && (
            <p role="alert" className="mt-1 max-w-[17rem] text-[0.9375rem] leading-snug">
              {t("blocked")}
            </p>
          )}
        </div>
        {!second && !alone && (
          <button type="button" onClick={openSecond} className="button button-primary text-[0.9375rem]">
            <AppWindow aria-hidden className="size-4.5" />
            {t("open")}
          </button>
        )}
        {!second && !alone && (
          <button type="button" onClick={() => setSplit(!split)} className="button button-quiet text-[0.9375rem]">
            {split ? <Maximize aria-hidden className="size-4.5" /> : <Columns2 aria-hidden className="size-4.5" />}
            {t(split ? "whole" : "split")}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            wake.current();
            engine.current?.feed();
          }}
          className="button button-quiet text-[0.9375rem]"
        >
          <Wheat aria-hidden className="size-4.5" />
          {t("feed")}
        </button>
      </Controls>
    </>
  );
}
