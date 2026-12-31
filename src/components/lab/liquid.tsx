"use client";

import { useEffect, useRef } from "react";
import { Waves } from "lucide-react";
import { Anton } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { mountLiquid, type Ink, type Push } from "@/lab/liquid/view";
import { openTilt } from "@/lab/senses/tilt";
import { breeze, createSpeaker } from "@/lab/speaker";

const poster = Anton({ subsets: ["latin"], weight: "400", preload: false });

const INKS: Record<"light" | "dark", Ink> = {
  light: { page: "#dcd4ff", word: "#4a22ff", deep: "#e0005e", bright: "#ff6a00", foam: "#ffe9b8" },
  dark: { page: "#0a0714", word: "#5a35ff", deep: "#5fae00", bright: "#d6ff2e", foam: "#fbffd9" },
};
const DOWN = { x: 0, y: 1 };
/** Sacudida, em m/s², a partir da qual o líquido salta. Andar com o celular na mão fica abaixo. */
const SHAKEN = 9;

export default function LiquidLab() {
  const t = useTranslations("lab.items.liquid");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const push = useRef<Push>({ gravity: { ...DOWN }, hand: null });
  const keys = useRef(new Set<string>());
  const wake = useRef(() => {});

  const tilt = useSense((opening) => openTilt(opening), { onStart: () => wake.current() });

  const { engine, failed } = useEngine(host, async (node) => {
    await document.fonts.load(`100px ${poster.style.fontFamily}`).catch(() => {});
    const speaker = createSpeaker(0.7);
    let wash: ReturnType<typeof breeze> | undefined;
    let bubble = 0;
    wake.current = () => {
      const sound = speaker.wake();
      wash ??= breeze(sound, "lowpass", 300, 0.6);
    };
    const liquid = mountLiquid(node, {
      ink: INKS[tone],
      word: t("word"),
      font: poster.style.fontFamily,
      still,
      push: () => {
        const { gravity } = push.current;
        const sensor = tilt.read();
        const lean = Number(keys.current.has("ArrowRight")) - Number(keys.current.has("ArrowLeft"));
        const rise = Number(keys.current.has("ArrowUp"));
        const wanted = sensor ? sensor.gravity : lean || rise ? { x: lean * 0.85, y: rise ? -0.7 : 0.6 } : DOWN;
        gravity.x += (wanted.x - gravity.x) * 0.3;
        gravity.y += (wanted.y - gravity.y) * 0.3;
        if (sensor && sensor.shake > SHAKEN) {
          liquid.jolt(Math.min(2.4, sensor.shake * 0.05));
          sensor.shake *= 0.5;
        }
        return push.current;
      },
      onFlow(energy) {
        const sound = speaker.now;
        if (!sound || !wash) return;
        const { currentTime } = sound.audio;
        const force = Math.min(1, energy / 1.6);
        wash.gain.gain.setTargetAtTime(force ** 1.6 * 0.5, currentTime, 0.08);
        wash.filter.frequency.setTargetAtTime(240 + force * 900, currentTime, 0.08);
        // Bolhas: quanto mais agitado, mais delas.
        if (force < 0.16 || currentTime < bubble) return;
        bubble = currentTime + 0.03 + Math.random() * (0.3 / (0.2 + force * 2));
        const voice = sound.audio.createOscillator();
        const gain = sound.audio.createGain();
        const pitch = 240 + Math.random() * 700;
        voice.frequency.setValueAtTime(pitch, currentTime);
        voice.frequency.exponentialRampToValueAtTime(pitch * 2.1, currentTime + 0.07);
        gain.gain.setValueAtTime(0.0001, currentTime);
        gain.gain.exponentialRampToValueAtTime(0.05 * force + 0.008, currentTime + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, currentTime + 0.09);
        voice.connect(gain).connect(sound.out);
        voice.start(currentTime);
        voice.stop(currentTime + 0.1);
      },
    });
    return {
      ...liquid,
      stop() {
        liquid.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(INKS[tone]), [engine, tone]);

  const shake = () => {
    wake.current();
    engine.current?.jolt(still ? 0.8 : 2.6);
  };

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
        onPointerUp={({ pointerType }) => {
          wake.current();
          if (pointerType === "touch") push.current.hand = null;
        }}
        onPointerCancel={() => (push.current.hand = null)}
        onPointerLeave={() => (push.current.hand = null)}
      />
      {failed && <Failed />}
      <Controls>
        <button type="button" onClick={shake} className="button button-quiet text-[0.9375rem]">
          <Waves aria-hidden className="size-4.5" />
          {t("shake")}
        </button>
        <SenseCard id="motion" sense={tilt} why={t("why")} privacy={t("privacy")} without={t("without")} />
      </Controls>
    </>
  );
}
