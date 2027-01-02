"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Grab, RotateCcw } from "lucide-react";
import { Bodoni_Moda } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { useDock } from "@/components/lab/use-dock";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { toneNow, useStill, useTone } from "@/components/lab/use-tone";
import { createBaton, createGuide, LESSONS, zoneOf, type Lesson } from "@/lab/conductor/baton";
import { GROUPS } from "@/lab/conductor/score";
import { drawScore, mountConductor, type Colours, type Trace } from "@/lab/conductor/stage";
import { keepCanvas } from "@/lab/keep";
import { openWatcher } from "@/lab/senses/watcher";
import { createSpeaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const engraved = Bodoni_Moda({ subsets: ["latin"], style: "italic", weight: "500", preload: false });

const COLOURS: Record<"light" | "dark", Colours> = {
  light: { page: "#f6eddc", ink: "#4a1a20", gold: "#a51f31", glow: "240 176 116" },
  dark: { page: "#120408", ink: "#b98a78", gold: "#f6c05a", glow: "150 26 48" },
};
const DYNAMICS = ["p", "mf", "ff"] as const;
const STEP = 0.07;

export default function ConductorLab() {
  const t = useTranslations("lab.items.conductor");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [baton] = useState(createBaton);
  const guide = useRef<ReturnType<typeof createGuide> | null>(null);
  const speaker = useRef<ReturnType<typeof createSpeaker> | null>(null);
  const playing = useRef(false);
  const [phase, setPhase] = useState<"waiting" | "playing" | "over">("waiting");
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [mark, setMark] = useState({ zone: 1, group: null as number | null });
  const trace = useRef<Trace>([]);

  const begin = () => {
    if (!engine.current) return;
    engine.current.begin();
    playing.current = true;
    // Quem já regeu uma vez não precisa da entrada outra vez.
    if (phase === "waiting") {
      guide.current = createGuide();
      setLesson(LESSONS[0]);
    }
    setPhase("playing");
  };
  const start = useRef(() => {});
  const camera = useSense((opening) => openWatcher("hand", opening, (hands, at) => baton.see(hands, at)), {
    onStart: () => phase === "waiting" && begin(),
    onStop: () => baton.leave(),
  });
  const watched = camera.state === "on";

  const { engine, failed } = useEngine(host, async (node) => {
    await document.fonts.load(`italic 500 30px ${engraved.style.fontFamily}`).catch(() => {});
    speaker.current = createSpeaker(0.72, -9, { roomy: true });
    const built = mountConductor(node, {
      colours: COLOURS[toneNow()],
      still,
      speaker: speaker.current,
      baton,
      names: GROUPS.map((group) => t(`groups.${group}`)),
      font: engraved.style.fontFamily,
      live: () => playing.current,
      onTick(lead, seconds, group) {
        if (guide.current) {
          const next = guide.current.tick(lead, seconds);
          setLesson(next);
          if (!next) guide.current = null;
        }
        const zone = zoneOf(lead.force);
        setMark((now) => (now.zone === zone && now.group === group ? now : { zone, group }));
      },
      onEnd(drawn) {
        trace.current = drawn;
        built.applaud();
        // O último acorde soa inteiro antes de a tela falar.
        setTimeout(() => {
          playing.current = false;
          setPhase("over");
        }, 3600);
      },
    });
    // Quem veio da galeria já clicou no site: a orquestra começa sozinha, e a mão já manda nela.
    if (navigator.userActivation?.hasBeenActive) setTimeout(() => start.current());
    return {
      ...built,
      stop() {
        built.stop();
        speaker.current?.stop();
        speaker.current = null;
      },
    };
  });
  useEffect(() => {
    start.current = begin;
  });
  useDock(host, (part) => (engine.current ? engine.current.raise(part) : false));
  useEffect(() => void engine.current?.paint(COLOURS[tone]), [engine, tone]);

  // Um toque em qualquer lugar do palco também começa: o botão é só para quem procura um.
  useEffect(() => {
    if (phase !== "waiting") return;
    const node = host.current!;
    const wake = () => start.current();
    node.addEventListener("click", wake);
    return () => node.removeEventListener("click", wake);
  }, [phase]);

  useEffect(() => {
    if (watched) return;
    const node = host.current!;
    const fingers = new Set<number>();
    const point = ({ clientX, clientY, timeStamp }: PointerEvent) => baton.point(clientX / innerWidth, clientY / innerHeight, timeStamp);
    const onMove = (event: PointerEvent) => {
      // Com dois dedos, quem rege é o primeiro.
      // Vale na tela toda: passar por cima de um botão não pode soltar a orquestra.
      if (event.pointerType === "mouse" || event.pointerId === [...fingers][0]) point(event);
    };
    const onDown = (event: PointerEvent) => {
      fingers.add(event.pointerId);
      if (fingers.size === 1) point(event);
      if (playing.current && (event.pointerType === "mouse" || fingers.size > 1)) baton.hold(true);
    };
    const onUp = (event: PointerEvent) => {
      if (!fingers.delete(event.pointerId)) return;
      baton.hold(false);
      if (event.pointerType !== "mouse" && !fingers.size) baton.leave();
    };
    addEventListener("pointermove", onMove);
    node.addEventListener("pointerdown", onDown);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onUp);
    return () => {
      removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerdown", onDown);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onUp);
    };
  }, [watched, baton]);

  useEffect(() => {
    const free = (event: KeyboardEvent) => !(event.target as Element).closest("button, a, input");
    const onDown = (event: KeyboardEvent) => {
      if (event.key === " " && free(event) && playing.current) {
        event.preventDefault();
        baton.hold(true);
      }
      const move = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[event.key];
      if (!move) return;
      event.preventDefault();
      baton.nudge(move[0], move[1], event.timeStamp);
    };
    const onUp = (event: KeyboardEvent) => event.key === " " && free(event) && baton.hold(false);
    const onBlur = () => baton.hold(false);
    addEventListener("keydown", onDown);
    addEventListener("keyup", onUp);
    addEventListener("blur", onBlur);
    return () => {
      removeEventListener("keydown", onDown);
      removeEventListener("keyup", onUp);
      removeEventListener("blur", onBlur);
    };
  }, [baton]);

  const save = () => {
    const names = GROUPS.map((group) => t(`groups.${group}`));
    void keepCanvas(drawScore(trace.current, COLOURS[tone], { title: t("title"), line: t("scoreLine"), font: engraved.style.fontFamily, names }), "maestro.png");
  };
  const hold = (held: boolean) => () => baton.hold(held);

  return (
    <>
      <div ref={host} role="img" aria-label={t("scene")} className="lab-stage" />
      <p className={cn(engraved.className, "lab-conductor-mark")}>
        <span className="sr-only">{t("volume")}: </span>
        <span key={mark.zone}>{DYNAMICS[mark.zone]}</span>
        <span className="sr-only">{mark.group === null ? "" : `, ${t(`groups.${GROUPS[mark.group]}`)}`}</span>
      </p>
      {phase !== "playing" && !failed && (
        <div className="lab-conductor-card">
          <p className={cn(engraved.className, "text-[clamp(2.75rem,1.6rem+5vw,6rem)] leading-[0.95] tracking-[-0.02em] text-accent")}>{t(phase === "over" ? "bravo" : "ready")}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={begin} className={cn("button", phase === "over" ? "button-quiet" : "button-primary")}>
              {phase === "over" && <RotateCcw aria-hidden className="size-4.5" />}
              {t(phase === "over" ? "again" : "play")}
            </button>
            {phase === "over" && (
              <button type="button" onClick={save} className="button button-primary">
                <Download aria-hidden className="size-4.5" />
                {t("save")}
              </button>
            )}
          </div>
        </div>
      )}
      {lesson && phase === "playing" && (
        <div className="lab-conductor-lesson">
          <p key={lesson} role="status" className={cn(engraved.className, "text-[clamp(1.625rem,1rem+2.6vw,3.25rem)] leading-[1.05] tracking-[-0.02em]")}>
            {watched ? (
              t(`lessons.${lesson}.camera`)
            ) : (
              <>
                <span className="pointer-coarse:hidden">{t(`lessons.${lesson}.cursor`)}</span>
                <span className="pointer-fine:hidden">{t(`lessons.${lesson}.touch`)}</span>
              </>
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              guide.current = null;
              setLesson(null);
            }}
            className="button pointer-events-auto mt-2 min-h-11 px-4.5 text-[0.9375rem] hover:bg-ink/10"
          >
            {t("skip")}
          </button>
        </div>
      )}
      {failed && <Failed />}
      <Controls>
        {phase === "playing" && !watched && (
          <button type="button" onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerLeave={hold(false)} onPointerCancel={hold(false)} onKeyDown={(event) => [" ", "Enter"].includes(event.key) && baton.hold(true)} onKeyUp={hold(false)} onContextMenu={(event) => event.preventDefault()} className="button button-quiet touch-none select-none text-[0.9375rem]">
            <Grab aria-hidden className="size-4.5" />
            {t("hold")}
          </button>
        )}
        <SenseCard
          id="camera"
          sense={{
            ...camera,
            start() {
              // O som só pode nascer dentro do clique, e a câmera responde depois.
              speaker.current?.wake();
              camera.start();
            },
          }}
          why={t("why")}
          privacy={t("privacy")}
          without={t("without")}
          folded={phase !== "waiting"}
        />
      </Controls>
    </>
  );
}
