"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Play } from "lucide-react";
import { Bodoni_Moda } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createBeat, dynamicName, palmOf, partOf, sidesOf, tempoAt, tempoName, volumeAt } from "@/lab/conductor/baton";
import { mountConductor, type Colours, type Lead } from "@/lab/conductor/stage";
import { openWatcher, type Point } from "@/lab/senses/watcher";
import { createSpeaker } from "@/lab/speaker";
import { createSteady } from "@/lab/window/eye";
import { cn } from "@/lib/utils";

const engraved = Bodoni_Moda({ subsets: ["latin"], style: "italic", weight: "500", preload: false });

const COLOURS: Record<"light" | "dark", Colours> = {
  light: { page: "#f6eddc", ink: "#2a0c10", gold: "#a51f31", glow: "240 176 116" },
  dark: { page: "#17060a", ink: "#f3e3c3", gold: "#f0b64e", glow: "146 26 46" },
};
const STEP = 0.08;

export default function ConductorLab() {
  const t = useTranslations("lab.items.conductor");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const lead = useRef<Lead>({ volume: 0.34, bpm: 104, tempo: null, hand: null });
  const speaker = useRef<ReturnType<typeof createSpeaker> | null>(null);
  const [playing, setPlaying] = useState(false);
  /** O que está escrito na tela. Só muda quando a palavra muda. */
  const [marks, setMarks] = useState({ dynamic: dynamicName(0.34), tempo: tempoName(104) });
  const beat = useMemo(() => createBeat(), []);
  const steady = useMemo(() => createSteady(0.8, 1.2), []);
  const last = useRef(0);

  const say = () => {
    const dynamic = dynamicName(lead.current.volume);
    const tempo = tempoName(lead.current.bpm);
    setMarks((now) => (now.dynamic === dynamic && now.tempo === tempo ? now : { dynamic, tempo }));
  };
  const onSeen = (hands: Point[][], at: number) => {
    const { volume, tempo } = sidesOf(hands.map(palmOf));
    const state = lead.current;
    state.hand = volume ?? null;
    state.tempo = tempo ?? null;
    if (volume) state.volume = steady(volumeAt(volume.y), last.current ? Math.min(0.2, (at - last.current) / 1000) : 0);
    last.current = at;
    const bpm = tempo && beat(tempo.y, at);
    if (bpm) state.bpm += (bpm - state.bpm) * 0.6;
    say();
  };
  const camera = useSense((opening) => openWatcher("hand", opening, onSeen), {
    onStop: () => Object.assign(lead.current, { hand: null, tempo: null }),
  });
  const watched = camera.state === "on";

  const { engine, failed } = useEngine(host, async (node) => {
    speaker.current = createSpeaker(0.9);
    const built = mountConductor(node, { colours: COLOURS[tone], still, speaker: speaker.current, lead: () => lead.current });
    return {
      ...built,
      stop() {
        built.stop();
        speaker.current?.stop();
        speaker.current = null;
      },
    };
  });
  useEffect(() => void engine.current?.paint(COLOURS[tone]), [engine, tone]);

  const play = () => {
    speaker.current?.wake();
    setPlaying(true);
  };

  useEffect(() => {
    if (watched) return;
    const node = host.current!;
    const onMove = ({ clientX, clientY }: PointerEvent) => {
      const [x, y] = [clientX / innerWidth, clientY / innerHeight];
      Object.assign(lead.current, { volume: volumeAt(y), bpm: tempoAt((x - 0.08) / 0.84), tempo: { x, y } });
      say();
    };
    const onKey = (event: KeyboardEvent) => {
      const move = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, STEP], ArrowDown: [0, -STEP] }[event.key];
      if (!move) return;
      event.preventDefault();
      const state = lead.current;
      state.bpm = tempoAt(partOf(state.bpm) + move[0]);
      state.volume = Math.min(1, Math.max(0, state.volume + move[1]));
      say();
    };
    // Tocar na pauta também começa a música.
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerdown", onMove);
    addEventListener("keydown", onKey);
    return () => {
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerdown", onMove);
      removeEventListener("keydown", onKey);
    };
  }, [watched]);

  return (
    <>
      <div ref={host} role="img" aria-label={t("scene")} onClick={play} className="lab-stage" />
      <dl className={cn(engraved.className, "lab-conductor-marks")}>
        <div>
          <dt className="sr-only">{t("volume")}</dt>
          <dd key={marks.dynamic}>{marks.dynamic}</dd>
        </div>
        <div>
          <dt className="sr-only">{t("tempo")}</dt>
          <dd key={marks.tempo}>{marks.tempo}</dd>
        </div>
      </dl>
      {failed && <Failed />}
      <Controls>
        {!playing && (
          <button type="button" onClick={play} className="button button-primary">
            <Play aria-hidden className="size-4.5" />
            {t("play")}
          </button>
        )}
        <SenseCard id="camera" sense={camera} why={t("why")} privacy={t("privacy")} without={t("without")} />
      </Controls>
    </>
  );
}
