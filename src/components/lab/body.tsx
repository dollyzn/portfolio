"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Download, Pause, Play } from "lucide-react";
import { Rammetto_One } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { Hold } from "@/components/lab/hold";
import { SenseCard } from "@/components/lab/stage";
import { useDock } from "@/components/lab/use-dock";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createDesk } from "@/lab/audio/desk";
import { createBand, type Band } from "@/lab/body/band";
import { BPM } from "@/lab/body/groove";
import { createMoves } from "@/lab/body/moves";
import { dance, dress, FLOOR, JOINTS, readBody, type Body, type Spot } from "@/lab/body/pose";
import { mountStage, type Look, type Paint, type Stage } from "@/lab/body/stage";
import { keepCanvas } from "@/lab/keep";
import { openTilt } from "@/lab/senses/tilt";
import { openWatcher } from "@/lab/senses/watcher";
import { cn } from "@/lib/utils";

const carved = Rammetto_One({ subsets: ["latin"], weight: "400", preload: false });

const PAINT: Record<"light" | "dark", Paint> = {
  light: { page: "#25c5bb", sun: "#5fdcd2", floor: "#12a39b", body: ["#e8420c", "#ff8a1f", "#ffc94d", "#ffeeb0"], party: { page: "#ff7a1a", sun: "#ffa53d", floor: "#e35a05", body: ["#04443f", "#0b8f86", "#3fd6c8", "#e4fff6"] } },
  dark: { page: "#052826", sun: "#0a3f3b", floor: "#031b1a", body: ["#ff6a1c", "#d9480f", "#8a3a1a", "#1d4a43"], party: { page: "#5c1f04", sun: "#8f330a", floor: "#3d1402", body: ["#4fe6d8", "#1fa89d", "#14645f", "#3a2f1c"] } },
};
const WORDS = ["climate", "shaker", "drum", "bass", "choir"] as const;
/** Quanto do deslize ainda conta depois de a mão parar, por segundo. */
const EASE = 16;

export default function BodyLab() {
  const t = useTranslations("lab.items.body");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [moves] = useState(createMoves);
  const band = useRef<Band | null>(null);
  const stage = useRef<Stage | null>(null);
  /** O que a câmera viu por último, a mão de quem guia e o corpo que está na tela. */
  const seen = useRef<{ body: Partial<Body>; x: number; at: number } | null>(null);
  const hand = useRef({ x: 0, y: 0, way: 0, speed: 0, live: 0, down: false });
  const own = useRef({ body: null as Body | null, x: 0.5, up: 0, energy: 0.2, idle: 0, reach: null as Spot | null, sink: 0, dropped: -99 });
  const [playing, setPlaying] = useState(false);
  const [level, setLevel] = useState(0);
  const [mood, setMood] = useState<"rise" | "party" | "lost" | null>(null);
  const [turned, setTurned] = useState(false);
  const [holding, setHolding] = useState(false);

  const start = () => {
    setPlaying(true);
    void band.current?.play();
  };
  const camera = useSense((opening) =>
    openWatcher("body", opening, ([points], at, video) => {
      const read = points && readBody(points, video.videoWidth / video.videoHeight);
      if (!read) {
        moves.lose(0.06);
        if (seen.current && at - seen.current.at > 900) seen.current = null;
        return;
      }
      seen.current = { body: read.body, x: read.x, at };
      band.current?.strike(moves.see(read.body, at));
    }), { onStart: start, onStop: () => void (seen.current = null) });
  const motion = useSense(openTilt, { onStart: start });
  const watched = camera.state === "on";
  const felt = motion.state === "on";

  // O elemento vem do desenho: ao sair, a referência do React esvazia um instante antes de a animação parar.
  const pose = useEffectEvent((seconds: number, node: HTMLElement) => {
    const [me, held, player] = [own.current, hand.current, band.current];
    const ease = (speed: number) => 1 - Math.exp(-seconds * speed);
    const beat = player?.beat ?? null;
    me.idle += (seconds * BPM) / 60 / 2;
    const small = Math.min(node.clientWidth, node.clientHeight);
    let reach: Spot | null = null;
    let where = 0.5;
    if (!watched) {
      const tilt = motion.read();
      if (tilt) {
        reach = { x: tilt.gravity.x * 2.2, y: -0.5 - Math.min(1.2, tilt.shake * 0.12) };
        where = 0.5 + tilt.gravity.x * 0.2;
        player?.strike(moves.push(tilt.shake / 7, seconds, reach, tilt.gravity.y > 0.95));
      } else {
        held.speed += (held.way / small / Math.max(seconds, 0.004) - held.speed) * ease(EASE);
        held.way = 0;
        held.live = held.down ? 1.2 : held.live - seconds;
        const live = held.live > 0;
        if (live && stage.current) reach = stage.current.spot(held.x, held.y, me.x);
        const box = node.getBoundingClientRect();
        if (live) where = 0.5 + ((held.x - box.left) / box.width - 0.5) * 0.36;
        player?.strike(moves.push(player.running ? held.speed : 0, seconds, reach ?? undefined, live && (held.y - box.top) / box.height < 0.2));
      }
    }
    const running = !!player?.running;
    const rise = player?.rise ?? null;
    me.energy += ((running ? moves.energy : 0.22) - me.energy) * ease(5);
    me.up += ((moves.raised && !watched ? 1 : 0) - me.up) * ease(9);
    me.reach = reach && { x: (me.reach?.x ?? 0) + (reach.x - (me.reach?.x ?? 0)) * ease(13), y: (me.reach?.y ?? 0) + (reach.y - (me.reach?.y ?? 0)) * ease(13) };
    const puppet = dance({ beat: beat ?? me.idle, energy: still ? me.energy * 0.4 : me.energy, up: me.up, hand: me.reach });
    const eye = watched ? seen.current : null;
    const wanted = eye ? dress(eye.body, puppet) : puppet;
    // Os pés vão ao chão devagar: um agachamento continua sendo um agachamento, e um pulo, um pulo.
    me.sink += ((eye ? FLOOR - Math.max(wanted.ankleL.y, wanted.ankleR.y) : 0) - me.sink) * ease(1.6);
    if (eye) where = 0.16 + eye.x * 0.68;
    // Entre duas leituras da câmera, o corpo caminha até a última. Do boneco, ele já vem liso.
    const glide = ease(eye ? 15 : 26);
    me.body = me.body ? (Object.fromEntries(JOINTS.map((joint) => [joint, { x: me.body![joint].x + (wanted[joint].x - me.body![joint].x) * glide, y: me.body![joint].y + (wanted[joint].y + me.sink - me.body![joint].y) * glide }])) as Body) : wanted;
    me.x += (where - me.x) * ease(eye ? 9 : 3.5);

    const now = player?.level ?? 0;
    if (now !== level) setLevel(now);
    const since = performance.now() / 1000 - me.dropped;
    const next = !running ? null : rise ? "rise" : since < 3.4 ? "party" : watched && !eye ? "lost" : null;
    if (next !== mood) setMood(next);
    return { body: me.body, x: me.x, energy: me.energy, rise: rise ? rise.part : 0, beat, party: player?.party ?? 0, since };
  });
  const frame = useRef<((seconds: number, node: HTMLElement) => Look) | null>(null);
  useEffect(() => void (frame.current = (seconds, node) => pose(seconds, node)), []);

  const { engine, failed } = useEngine(host, (node) => {
    const desk = createDesk({ volume: 1, limitAt: -8, roomy: true, room: 2.2, wet: 0.36 });
    band.current = createBand(desk, moves, {
      onDrop: () => {
        own.current.dropped = performance.now() / 1000;
        setTurned(true);
      },
    });
    const built = mountStage(node, { paint: PAINT[tone], still, look: (seconds) => frame.current!(seconds, node) });
    stage.current = built;
    return {
      paint: built.paint,
      stop() {
        band.current?.stop();
        band.current = stage.current = null;
        built.stop();
        desk.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(PAINT[tone]), [engine, tone]);
  useDock(host, (part) => {
    stage.current?.raise(part);
    return !!stage.current;
  });

  const toggle = () => {
    if (!playing) return start();
    band.current?.pause();
    setPlaying(false);
  };
  const raise = (on: boolean) => {
    moves.hold(on);
    setHolding(on);
  };
  const follow = (left: number, top: number, enter = false) => {
    const held = hand.current;
    if (!enter && held.live > 0) held.way += Math.hypot(left - held.x, top - held.y);
    Object.assign(held, { x: left, y: top, live: 1.4 });
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.type === "keyup") return event.code === "Space" && holding && raise(false);
    const free = !(event.target as Element).closest?.("button, a, input");
    if (event.code === "Space" && free) {
      event.preventDefault();
      if (!playing) return start();
      return !event.repeat && raise(true);
    }
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!move || !stage.current) return;
    event.preventDefault();
    if (!playing) start();
    const box = host.current!.getBoundingClientRect();
    const held = hand.current;
    if (held.live <= 0) follow(box.left + box.width * 0.5, box.top + box.height * 0.45, true);
    const jump = Math.min(box.width, box.height) * 0.16;
    follow(Math.min(box.right - box.width * 0.15, Math.max(box.left + box.width * 0.15, held.x + move[0] * jump)), Math.min(box.top + box.height * 0.7, Math.max(box.top + box.height * 0.24, held.y + move[1] * jump)));
  });
  const onBlur = useEffectEvent(() => raise(false));
  useEffect(() => {
    const key = (event: KeyboardEvent) => void onKey(event);
    const blur = () => onBlur();
    addEventListener("keydown", key);
    addEventListener("keyup", key);
    addEventListener("blur", blur);
    return () => {
      removeEventListener("keydown", key);
      removeEventListener("keyup", key);
      removeEventListener("blur", blur);
    };
  }, []);

  const how = watched ? "camera" : felt ? "motion" : "hand";
  const line = !playing ? "call" : mood === "rise" ? "rise" : mood === "party" ? "party" : mood === "lost" ? "lost" : level === 0 ? "move" : level >= 3 && !turned ? "lift" : null;

  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        className="lab-stage"
        onPointerDown={({ clientX, clientY, currentTarget, pointerId, isPrimary }) => {
          if (!isPrimary) return;
          currentTarget.setPointerCapture(pointerId);
          if (!playing) start();
          hand.current.down = true;
          follow(clientX, clientY, hand.current.live <= 0);
        }}
        onPointerMove={({ clientX, clientY, isPrimary, pointerType }) => isPrimary && (pointerType === "mouse" || hand.current.down) && follow(clientX, clientY)}
        onPointerUp={() => void (hand.current.down = false)}
        onPointerCancel={() => void (hand.current.down = false)}
      />
      <ul aria-label={t("layers")} className={cn(carved.className, "lab-body-words")}>
        {WORDS.map((word, at) => (
          <li key={word} data-on={(playing && level >= at) || undefined}>
            {t(`words.${word}`)}
            <span className="sr-only">{playing && level >= at ? `, ${t("on")}` : ""}</span>
          </li>
        ))}
      </ul>
      <p role="status" className={cn(carved.className, "lab-body-line")}>
        {line && <span key={line}>{t(`lines.${line}`, { how })}</span>}
      </p>
      {failed && <Failed />}
      <Controls>
        <div className="flex flex-wrap items-end gap-1.5 md:justify-end">
          <button type="button" onClick={toggle} className="button button-primary">
            {playing ? <Pause aria-hidden className="size-4.5" /> : <Play aria-hidden className="size-4.5" />}
            {t(playing ? "pause" : "play")}
          </button>
          {playing && !watched && (
            <Hold pressed={holding} className="border border-line bg-raised text-[0.9375rem]" onStart={() => raise(true)} onEnd={() => raise(false)}>
              {t("arms")}
            </Hold>
          )}
          {playing && (
            <button type="button" onClick={() => stage.current && void keepCanvas(stage.current.canvas, `${t("file")}.png`)} className="button border border-line bg-raised text-[0.9375rem]">
              <Download aria-hidden className="size-4.5" />
              {t("save")}
            </button>
          )}
          {!watched && (
            <span className="pointer-fine:hidden">
              <SenseCard id="motion" sense={{ ...motion, start: () => (camera.stop(), motion.start()) }} why={t("whyMotion")} privacy={t("privacyMotion")} without={t("without")} folded />
            </span>
          )}
          <SenseCard id="camera" sense={{ ...camera, start: () => (motion.stop(), camera.start()) }} why={t("why")} privacy={t("privacy")} without={t("without")} folded={playing} />
        </div>
      </Controls>
    </>
  );
}
