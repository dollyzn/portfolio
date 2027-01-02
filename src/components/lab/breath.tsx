"use client";

import { useEffect, useRef } from "react";
import { Cormorant } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { toneNow, useStill, useTone } from "@/components/lab/use-tone";
import { createBreath, listen } from "@/lab/breath/blow";
import { mountMeadow, type Air, type Dusk } from "@/lab/breath/meadow";
import { openMicrophone } from "@/lab/senses/media";
import { breeze, createSpeaker } from "@/lab/audio/speaker";

const letter = Cormorant({ subsets: ["latin"], style: "italic", weight: "600", preload: false });

const DUSKS: Record<"light" | "dark", Dusk> = {
  light: { high: "#8fb9b4", low: "#f4d9b0", light: "#ffd993", far: "#5f8f80", stem: "#2f5d46", seed: "#ffffff", core: "#5b3f22", petal: "#f2b705" },
  dark: { high: "#041518", low: "#134044", light: "#bfe0d0", far: "#0a2a2c", stem: "#3f7a63", seed: "#f3fbf4", core: "#b98a4e", petal: "#ffcf3f" },
};
/** Uma escala que nunca soa errada, para as sementes. */
const SCALE = [0, 3, 5, 7, 10];
/** Quanto o clique segurado leva, em segundos, para virar um sopro cheio. */
const SWELL = 0.5;

export default function BreathLab() {
  const t = useTranslations("lab.items.breath");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const press = useRef<{ since: number; from: Air["from"] } | null>(null);
  const wake = useRef(() => {});
  const mic = useSense((opening) => openMicrophone(opening), { onStart: () => wake.current() });

  const { engine } = useEngine(host, async (node) => {
    await document.fonts.load(`italic 600 100px ${letter.style.fontFamily}`).catch(() => {});
    const speaker = createSpeaker(0.7);
    let wind: ReturnType<typeof breeze> | undefined;
    let chimed = 0;
    wake.current = () => {
      const sound = speaker.wake();
      wind ??= breeze(sound, "bandpass", 420, 0.7);
    };
    const chime = (step: number, volume: number, wait = 0) => {
      const sound = speaker.now;
      if (!sound) return;
      const at = sound.audio.currentTime + wait;
      const gain = sound.audio.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(volume, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.5);
      gain.connect(sound.out);
      const voice = sound.audio.createOscillator();
      voice.frequency.value = 392 * 2 ** ((Math.floor(step / 5) * 12 + SCALE[step % 5]) / 12);
      voice.connect(gain);
      voice.start(at);
      voice.stop(at + 1.6);
    };

    const breath = createBreath();
    let wave: Float32Array<ArrayBuffer> | undefined;
    let bins: Uint8Array<ArrayBuffer> | undefined;
    let last = performance.now();
    const air = (): Air => {
      const now = performance.now();
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      let force = 0;
      let from: Air["from"] = null;
      const sensor = mic.read();
      if (sensor) {
        const { analyser, audio } = sensor;
        wave ??= new Float32Array(analyser.fftSize);
        bins ??= new Uint8Array(analyser.frequencyBinCount);
        analyser.getFloatTimeDomainData(wave);
        analyser.getByteFrequencyData(bins);
        force = breath(listen(wave, bins, audio.sampleRate / analyser.fftSize), seconds);
      }
      if (press.current) {
        const swell = Math.min(1, (now - press.current.since) / 1000 / SWELL) * 0.95;
        if (swell > force) [force, from] = [swell, press.current.from];
      }
      const sound = speaker.now;
      // Quem sopra no microfone já faz o próprio vento, e o som da caixa voltaria para ele.
      const loud = sensor ? 0 : force;
      if (sound && wind) {
        wind.gain.gain.setTargetAtTime(0.012 + loud * 0.4, sound.audio.currentTime, 0.12);
        wind.filter.frequency.setTargetAtTime(360 + loud * 620, sound.audio.currentTime, 0.2);
      }
      return { force, from };
    };
    const meadow = mountMeadow(node, {
      dusk: DUSKS[toneNow()],
      still,
      wish: { lines: [t("wish.first"), t("wish.second")], font: letter.style.fontFamily },
      air,
      onLoose() {
        const now = performance.now();
        if (now - chimed < 70) return;
        chimed = now;
        chime(Math.floor(Math.random() * 14), 0.035);
      },
      onWish: () => [0, 2, 4, 5, 7, 9].forEach((step, at) => chime(step + 3, 0.07, at * 0.13)),
    });
    return {
      ...meadow,
      stop() {
        meadow.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(DUSKS[tone]), [engine, tone]);

  useEffect(() => {
    const end = () => (press.current = null);
    const onDown = (event: KeyboardEvent) => {
      if (event.key !== " " || (event.target as Element).closest("button, a, input")) return;
      event.preventDefault();
      wake.current();
      press.current ??= { since: performance.now(), from: null };
    };
    const onUp = (event: KeyboardEvent) => event.key === " " && end();
    addEventListener("keydown", onDown);
    addEventListener("keyup", onUp);
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    addEventListener("blur", end);
    return () => {
      removeEventListener("keydown", onDown);
      removeEventListener("keyup", onUp);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
      removeEventListener("blur", end);
    };
  }, []);

  const pointFrom = ({ clientX, clientY, currentTarget }: React.PointerEvent) => {
    const { left, top } = currentTarget.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  };

  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        className="lab-stage"
        onPointerDown={(event) => (press.current = { since: performance.now(), from: pointFrom(event) })}
        onPointerMove={(event) => press.current && (press.current.from = pointFrom(event))}
        onPointerUp={() => wake.current()}
        onContextMenu={(event) => event.preventDefault()}
      />
      <Controls>
        <SenseCard id="microphone" sense={mic} why={t("why")} privacy={t("privacy")} without={t("without")} />
      </Controls>
    </>
  );
}
