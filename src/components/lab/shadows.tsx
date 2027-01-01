"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { Berkshire_Swash } from "next/font/google";
import { BookOpen, Building2, Circle, Crosshair, Download, Flame as FlameIcon, Hand, ImageDown, Sparkles, Square, TreePine, Waves, Wheat, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { HandIcon } from "@/components/lab/hand-icon";
import { Pairing } from "@/components/lab/pairing";
import { SenseCard } from "@/components/lab/stage";
import { useDock } from "@/components/lab/use-dock";
import { useEngine } from "@/components/lab/use-engine";
import { useLink, type Pair } from "@/components/lab/use-link";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { diagnosing } from "@/lab/audio/vitals";
import { keep, keepCanvas } from "@/lab/keep";
import { openFacing } from "@/lab/senses/facing";
import { openWatcher } from "@/lab/senses/watcher";
import { createFlame, HOME, type Flame } from "@/lab/shadows/candle";
import { RARE, type Beast } from "@/lab/shadows/hands";
import { flameOf, isCandle, readMail, type Mail } from "@/lab/shadows/mail";
import { SCENES, type Scene } from "@/lab/shadows/mood";
import { isDuo } from "@/lab/shadows/poses";
import { film, LONGEST, videoKind, type Film } from "@/lab/shadows/record";
import { KNOWN, mountTheatre } from "@/lab/shadows/theatre";
import { createTune, type Tune } from "@/lab/shadows/tune";
import { drawCandle } from "@/lab/shadows/wick";
import { aimOf, centreOn, type Centre } from "@/lab/torch/aim";
import { cn } from "@/lib/utils";

const swash = Berkshire_Swash({ subsets: ["latin"], weight: "400", preload: false });
const TuningPanel = dynamic(() => import("./shadows-tuning"), { ssr: false });
const ICONS = { forest: TreePine, sea: Waves, roofs: Building2 } as const;
const isPhone = () => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 620;
const noop = () => () => {};
/** Solto antes disto, e quase sem andar, foi um toque. */
const QUICK = 260;
const NEAR = 14;
const STEP = 0.05;

type Clip = { blob: Blob; url: string };
type Play = { scene: Scene; story: boolean };

/** A vela da outra tela, quando um celular a leva. */
type Remote = { flame: Flame | null };

function Wall({ remote, onRelight, onBorn, onLit }: { remote: { current: Remote }; /** O celular pediu para acender de novo. */ onRelight(then: () => void): () => void; onBorn(): void; onLit(on: boolean): void }) {
  const t = useTranslations("lab.items.shadows");
  const host = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const tune = useRef<Tune | null>(null);
  const press = useRef<{ x: number; y: number; at: number; was: "held" | "pet" | "made" | "none" } | null>(null);
  const [found, setFound] = useState<Beast[]>([]);
  const [said, setSaid] = useState("");
  const [holding, setHolding] = useState<Beast | null>(null);
  const [hint, setHint] = useState<Beast | null>(null);
  const [end, setEnd] = useState<"story" | "parade" | null>(null);
  const [play, setPlay] = useState<Play>({ scene: "forest", story: true });
  const [clip, setClip] = useState<Clip | null>(null);
  const [shot, setShot] = useState<number | null>(null);
  const recorder = useRef<Film | null>(null);
  const watched = useSyncExternalStore(noop, diagnosing, () => false);
  const canFilm = useSyncExternalStore(noop, () => videoKind() !== null, () => false);

  const { engine, failed } = useEngine(host, (node) => {
    const sounds = createTune();
    tune.current = sounds;
    const theatre = mountTheatre(node, {
      tone,
      still,
      ...play,
      sounds,
      grip: grip.current,
      onBorn(beast, count) {
        setSaid(t("born", { beast: t(`beasts.${beast}`), count: Math.min(count, KNOWN.length), total: KNOWN.length }));
        setFound((all) => (all.includes(beast) ? all : [...all, beast]));
        onBorn();
      },
      onHold(beast) {
        setHolding(beast);
      },
      onTurn(scene, turn) {
        const key = `turns.${scene}.s${turn}` as "turns.forest.s0";
        if (t.has(key)) setSaid(t(key));
      },
      onHint: setHint,
      onEnd(how) {
        setEnd(how);
        onLit(false);
      },
    });
    return {
      ...theatre,
      stop() {
        recorder.current?.cancel();
        tune.current = null;
        theatre.stop();
        sounds.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(tone), [engine, tone]);
  useDock(host, (part) => (engine.current ? engine.current.dock(part) : false));

  const go = (next: Play) => {
    tune.current?.wake();
    setPlay(next);
    if (end === "parade") setFound([]);
    setEnd(null);
    onLit(true);
    engine.current?.stage(next.scene, next.story);
  };
  const following = SCENES[(SCENES.indexOf(play.scene) + 1) % SCENES.length];
  const relight = useEffectEvent(() => end && go({ scene: following, story: true }));
  useEffect(() => onRelight(() => relight()), [onRelight]);
  // A vela do celular chega muitas vezes por segundo: vai direto para o desenho.
  useEffect(() => {
    let frame = 0;
    let away = false;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const { flame } = remote.current;
      if (flame) engine.current?.light(flame, true);
      else if (away) engine.current?.light(HOME);
      away = !!flame;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [engine, remote]);

  const camera = useSense((opening) => openWatcher("shade", opening, (hands, _, video) => engine.current?.see(hands, video.videoHeight / video.videoWidth)), {
    onStart: () => engine.current?.watch(true),
    onStop: () => engine.current?.watch(false),
  });
  const seeing = camera.state === "on";

  useEffect(() => {
    const on = (event: KeyboardEvent) => {
      const wall = engine.current;
      if (!wall || event.altKey || event.ctrlKey || event.metaKey || (event.target as Element).closest?.("input, [role=slider]")) return;
      const step = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[event.key];
      if (step) {
        event.preventDefault();
        return wall.nudge(step[0], step[1]);
      }
      if (event.key === "+" || event.key === "=") return wall.reach(0.12);
      if (event.key === "-") return wall.reach(-0.12);
      // Em cima de um botão, Enter e espaço são do botão.
      if ((event.target as Element).closest?.("button, a") || end) return;
      if (event.key === " ") {
        event.preventDefault();
        tune.current?.wake();
        wall.squeeze(true);
      }
      if (event.key === "Enter" && !event.repeat) {
        tune.current?.wake();
        if (holding) wall.letGo();
        else wall.pose();
      }
    };
    const off = (event: KeyboardEvent) => event.key === " " && engine.current?.squeeze(false);
    addEventListener("keydown", on);
    addEventListener("keyup", off);
    return () => {
      removeEventListener("keydown", on);
      removeEventListener("keyup", off);
    };
  }, [engine, holding, end]);
  // A roda do mouse leva a mão para perto da luz. O navegador só deixa segurar a página por este caminho.
  useEffect(() => {
    const node = host.current;
    const turn = (event: WheelEvent) => {
      event.preventDefault();
      engine.current?.reach(-event.deltaY * (event.deltaMode ? 0.03 : 0.0009));
    };
    node?.addEventListener("wheel", turn, { passive: false });
    return () => node?.removeEventListener("wheel", turn);
  }, [engine]);

  const at = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const box = host.current!.getBoundingClientRect();
    return [clientX - box.left, clientY - box.top] as const;
  };
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const choose = (beast: Beast) => {
    tune.current?.wake();
    engine.current?.pose(beast);
    // O teclado continua na parede, com o bicho na mão.
    host.current?.focus({ preventScroll: true });
  };

  const record = () => {
    if (recorder.current) return recorder.current.stop();
    const wall = engine.current;
    const sounds = tune.current;
    if (!wall || !sounds) return;
    sounds.wake();
    const { audio } = sounds.desk.wake();
    const tape = sounds.desk.speaker.end;
    recorder.current = film(wall.roll(), tape ? { audio, end: tape } : null, (blob) => {
      recorder.current = null;
      engine.current?.cut();
      setShot(null);
      if (blob) setClip({ blob, url: URL.createObjectURL(blob) });
    });
    if (!recorder.current) return wall.cut();
    setShot(0);
  };
  // Quem já pegou o jeito não precisa mais da dica, e em tela estreita ela tomaria a parede.
  const busy = found.length > 1;
  useEffect(() => {
    if (!busy) return;
    document.documentElement.dataset.labBusy = "";
    return () => void delete document.documentElement.dataset.labBusy;
  }, [busy]);
  const filming = shot !== null;
  useEffect(() => {
    if (!filming) return;
    const count = setInterval(() => setShot((old) => (old === null ? null : Math.min(LONGEST, old + 1))), 1000);
    return () => clearInterval(count);
  }, [filming]);
  useEffect(() => () => void (clip && URL.revokeObjectURL(clip.url)), [clip]);

  const next = hint ?? KNOWN.find((beast) => !found.includes(beast));
  const shown: readonly Beast[] = found.includes(RARE) ? [...KNOWN, RARE] : KNOWN;
  const round = "icon-button max-sm:size-10";
  return (
    <>
      <div
        ref={host}
        role="application"
        tabIndex={0}
        aria-label={t("scene")}
        className="lab-stage lab-shadows-stage"
        onPointerDown={(event) => {
          if (event.button) return;
          tune.current?.wake();
          fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          event.currentTarget.setPointerCapture(event.pointerId);
          // O segundo dedo mexe a boca, a orelha ou a asa.
          if (fingers.current.size > 1) return engine.current?.squeeze(true);
          const [x, y] = at(event);
          press.current = { x, y, at: performance.now(), was: engine.current?.press(x, y) ?? "none" };
        }}
        onPointerMove={(event) => {
          const known = fingers.current.get(event.pointerId);
          if (known) {
            const before = spread();
            fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (fingers.current.size > 1) return engine.current?.reach((spread() - before) / 260);
          }
          engine.current?.point(...at(event));
        }}
        onPointerUp={(event) => {
          fingers.current.delete(event.pointerId);
          engine.current?.squeeze(false);
          const began = press.current;
          if (!began || fingers.current.size) return;
          press.current = null;
          const [x, y] = at(event);
          engine.current?.lift(performance.now() - began.at < QUICK && Math.hypot(x - began.x, y - began.y) < NEAR, began.was);
        }}
        onPointerCancel={(event) => {
          fingers.current.delete(event.pointerId);
          engine.current?.squeeze(false);
          if (press.current) engine.current?.lift(false, press.current.was);
          press.current = null;
        }}
      />
      <div
        ref={grip}
        role="slider"
        tabIndex={0}
        aria-label={t("candle")}
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-orientation="horizontal"
        className="lab-shadows-grip"
        onKeyDown={(event) => {
          const wall = engine.current;
          const step = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[event.key];
          if (!wall) return;
          if (step) {
            event.preventDefault();
            const { x, y } = wall.flame;
            wall.light({ x: x + step[0], y: y + step[1] });
          } else if (event.key === "+" || event.key === "=") wall.light({ near: wall.flame.near + 0.12 });
          else if (event.key === "-") wall.light({ near: wall.flame.near - 0.12 });
          event.currentTarget.setAttribute("aria-valuenow", String(Math.round(wall.flame.x * 100)));
        }}
        onPointerDown={(event) => {
          tune.current?.wake();
          event.currentTarget.setPointerCapture(event.pointerId);
          press.current = null;
          fingers.current.clear();
          event.currentTarget.dataset.held = `${event.clientX},${event.clientY}`;
        }}
        onPointerMove={(event) => {
          const wall = engine.current;
          const from = event.currentTarget.dataset.held?.split(",").map(Number);
          if (!from || !wall || !host.current) return;
          const { clientWidth, clientHeight } = host.current;
          const { x, y } = wall.flame;
          wall.light({ x: x + (event.clientX - from[0]) / (clientWidth * 0.36), y: y - (event.clientY - from[1]) / (clientHeight * 0.3) }, true);
          event.currentTarget.dataset.held = `${event.clientX},${event.clientY}`;
          event.currentTarget.setAttribute("aria-valuenow", String(Math.round(wall.flame.x * 100)));
        }}
        onPointerUp={(event) => void delete event.currentTarget.dataset.held}
        onPointerCancel={(event) => void delete event.currentTarget.dataset.held}
      />
      <p role="status" className="sr-only">
        {said}
      </p>
      {end && (
        <div className="lab-shadows-end">
          <p className={cn(swash.className, "text-[clamp(3.5rem,2rem+6vw,7rem)] leading-none")}>{t("end")}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-2 px-4">
            <button type="button" autoFocus onClick={() => go({ scene: following, story: true })} className="button bg-[#ffd796] text-[#2a0f07]">
              <FlameIcon aria-hidden className="size-4.5" />
              {t("next", { set: t(`set.${following}`) })}
            </button>
            <button type="button" onClick={() => go({ scene: play.scene, story: false })} className="button border border-[#ffd796]/50 text-[#ffd796] hover:bg-[#ffd796]/10">
              <Sparkles aria-hidden className="size-4.5" />
              {t("free")}
            </button>
          </div>
        </div>
      )}
      {clip && (
        <section aria-label={t("filmed")} className="lab-shadows-clip">
          <video src={clip.url} autoPlay loop muted playsInline aria-label={t("filmed")} className="max-h-[34vh] w-full rounded-2xl object-contain" />
          <p className="mt-2.5 text-[0.9375rem] text-soft">{t("filmNote")}</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" autoFocus onClick={() => void keep(clip.blob, `teatro-de-sombras.${clip.blob.type.includes("mp4") ? "mp4" : "webm"}`)} className="button button-primary min-h-11 px-4.5">
              <Download aria-hidden className="size-4.5" />
              {t("keep")}
            </button>
            <button type="button" onClick={() => setClip(null)} className="button min-h-11 px-4.5 hover:bg-surface">
              <X aria-hidden className="size-4.5" />
              {t("discard")}
            </button>
          </div>
        </section>
      )}
      {failed && <Failed />}
      {watched && <TuningPanel read={() => engine.current?.readings() ?? []} />}
      <Controls>
        {!end && (
          <div className="lab-shadows-desk">
            <div className="flex items-center justify-between gap-1">
              {holding && !seeing ? (
                <div className="flex gap-1">
                  <button
                    type="button"
                    onPointerDown={() => engine.current?.squeeze(true)}
                    onPointerUp={() => engine.current?.squeeze(false)}
                    onPointerLeave={() => engine.current?.squeeze(false)}
                    onKeyDown={({ key }) => (key === " " || key === "Enter") && engine.current?.squeeze(true)}
                    onKeyUp={() => engine.current?.squeeze(false)}
                    className="button min-h-11 select-none px-3.5 text-[0.9375rem] hover:bg-surface max-sm:min-h-10"
                  >
                    {t("move")}
                  </button>
                  <button type="button" onClick={() => engine.current?.letGo()} className="button button-primary min-h-11 px-4 text-[0.9375rem] max-sm:min-h-10">
                    <Hand aria-hidden className="size-4.5" />
                    {t("drop")}
                  </button>
                </div>
              ) : (
                <div role="group" aria-label={t("sets")} className="flex">
                  {SCENES.map((scene) => {
                    const Icon = ICONS[scene];
                    return (
                      <button key={scene} type="button" aria-pressed={play.scene === scene} aria-label={t(`set.${scene}`)} title={t(`set.${scene}`)} onClick={() => go({ ...play, scene })} className={cn(round, play.scene === scene ? "bg-ink text-page" : "hover:bg-surface")}>
                        <Icon aria-hidden className="size-5" />
                      </button>
                    );
                  })}
                  <button type="button" aria-pressed={play.story} aria-label={t("story")} title={t(play.story ? "story" : "free")} onClick={() => go({ ...play, story: !play.story })} className={cn(round, "ml-1.5", play.story ? "text-accent hover:bg-surface" : "text-quiet hover:bg-surface")}>
                    {play.story ? <BookOpen aria-hidden className="size-5" /> : <Sparkles aria-hidden className="size-5" />}
                  </button>
                </div>
              )}
              <div className="flex items-center">
                {filming && <span className="mr-1 text-sm tabular-nums">{shot} s</span>}
                <button type="button" aria-label={t("picture")} title={t("picture")} onClick={() => engine.current && void keepCanvas(engine.current.shot(), "teatro-de-sombras.png")} className={cn(round, "hover:bg-surface")}>
                  <ImageDown aria-hidden className="size-5" />
                </button>
                {canFilm && (
                  <button type="button" aria-label={t(filming ? "stopFilm" : "film")} title={t(filming ? "stopFilm" : "film")} onClick={record} className={cn(round, filming ? "bg-accent text-page" : "hover:bg-surface")}>
                    {filming ? <Square aria-hidden className="size-4 fill-current" /> : <Circle aria-hidden className="size-5 fill-accent text-accent" />}
                  </button>
                )}
              </div>
            </div>
            <div role="group" aria-label={t("poses")} data-count={shown.length + 1} className="lab-shadows-poses">
              {shown.map((beast) => {
                const name = t(`beasts.${beast}`);
                return (
                  <button
                    key={beast}
                    type="button"
                    onClick={() => choose(beast)}
                    aria-label={t("make", { beast: isDuo(beast) ? t("both", { beast: name }) : name })}
                    title={name}
                    data-next={beast === next || undefined}
                    className={cn("icon-button lab-shadows-pose", found.includes(beast) ? "bg-ink text-page" : "text-ink hover:bg-surface")}
                  >
                    <HandIcon pose={beast} className="size-7" />
                  </button>
                );
              })}
              <button
                type="button"
                aria-label={t("feed")}
                title={t("feed")}
                onClick={() => {
                  tune.current?.wake();
                  engine.current?.feed();
                }}
                className="icon-button lab-shadows-pose text-accent hover:bg-surface"
              >
                <Wheat aria-hidden className="size-5.5" />
              </button>
            </div>
          </div>
        )}
        <SenseCard
          id="camera"
          sense={{
            ...camera,
            start() {
              tune.current?.wake();
              camera.start();
            },
          }}
          why={t("why")}
          privacy={t("privacy")}
          without={t("without")}
          folded={found.length > 1}
        />
      </Controls>
    </>
  );
}

/** O celular na mão vira a vela: mover o aparelho leva a luz da outra tela. */
function Candle({ pair, lit }: { pair: Pair<Mail>; lit: boolean }) {
  const t = useTranslations("lab.items.shadows");
  const still = useStill();
  const sheet = useRef<HTMLCanvasElement>(null);
  const spot = useRef<Flame>({ ...HOME });
  const centre = useRef<Centre | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const motion = useSense((opening) => openFacing(opening), { onStart: () => void (centre.current = null) });
  const read = useRef(motion.read);
  const alight = useRef(lit);
  useEffect(() => {
    read.current = motion.read;
    alight.current = lit;
  });
  useEffect(() => {
    const canvas = sheet.current!;
    const paint = canvas.getContext("2d")!;
    const flame = createFlame();
    let [frame, last, glow, before] = [0, 0, 1, 0];
    let sent = { at: 0, text: "" };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const seconds = Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      const compass = read.current();
      if (compass) {
        centre.current ??= centreOn(compass.facing);
        spot.current = flameOf(aimOf(compass.facing, centre.current), spot.current.near);
      }
      const { x, y, near } = spot.current;
      flame.tick(seconds, Math.max(-1, Math.min(1, (x - before) / Math.max(0.001, seconds) / 2.5)), still);
      before = x;
      glow += ((alight.current ? 1 : 0) - glow) * (1 - Math.exp(-seconds * 4));
      const { clientWidth: wide, clientHeight: tall } = canvas;
      const ratio = Math.min(devicePixelRatio, 2);
      if (canvas.width !== Math.round(wide * ratio) || canvas.height !== Math.round(tall * ratio)) [canvas.width, canvas.height] = [Math.round(wide * ratio), Math.round(tall * ratio)];
      paint.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawCandle(paint, wide, tall, { sway: still ? 0 : flame.sway, tall: still ? 1 : flame.tall, lit: glow });
      const text = `${x.toFixed(3)}${y.toFixed(3)}${near.toFixed(2)}`;
      // Parada, um recado de vez em quando basta: o canal ligeiro pode perder o último.
      if (now - sent.at < (text === sent.text ? 250 : 15)) return;
      sent = { at: now, text };
      pair.read()?.cast({ t: "flame", x, y, near });
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [pair, still]);
  const moving = motion.state === "on";
  return (
    <>
      <div
        className="lab-stage lab-shadows-hold"
        onPointerDown={(event) => {
          drag.current = { x: event.clientX, y: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
          if (!lit) pair.read()?.send({ t: "lit", on: true });
        }}
        onPointerMove={({ clientX, clientY, currentTarget: { clientWidth, clientHeight } }) => {
          const from = drag.current;
          if (!from) return;
          const { x, y, near } = spot.current;
          if (!moving) spot.current = { x: Math.max(-1, Math.min(1, x + (clientX - from.x) / (clientWidth * 0.4))), y: Math.max(-1, Math.min(1, y - (clientY - from.y) / (clientHeight * 0.3))), near };
          drag.current = { x: clientX, y: clientY };
        }}
        onPointerUp={() => void (drag.current = null)}
        onPointerCancel={() => void (drag.current = null)}
      >
        <canvas ref={sheet} aria-hidden className="absolute inset-0 size-full" />
        <p role="status" className="absolute inset-x-0 top-[14%] mx-auto max-w-[19rem] px-6 text-center leading-snug text-[#ffe3b8]">
          {t(!lit ? "relight" : moving ? "hold" : "dragFlame")}
        </p>
      </div>
      <Controls>
        <label className="flex w-full max-w-[23rem] items-center gap-3 rounded-full border border-line bg-raised px-4 py-2 text-[0.9375rem]">
          <span className="shrink-0">{t("near")}</span>
          <input type="range" min={0} max={100} defaultValue={HOME.near * 100} onChange={({ target }) => void (spot.current = { ...spot.current, near: Number(target.value) / 100 })} className="min-w-0 flex-1 accent-(--accent)" />
        </label>
        {moving && (
          <button type="button" onClick={() => void (centre.current = null)} className="button button-primary">
            <Crosshair aria-hidden className="size-5" />
            {t("centre")}
          </button>
        )}
        <SenseCard id="motion" sense={motion} why={t("motionWhy")} privacy={t("motionPrivacy")} without={t("motionWithout")} next />
      </Controls>
    </>
  );
}

export default function ShadowsLab() {
  const t = useTranslations("lab.items.shadows");
  const remote = useRef<Remote>({ flame: null });
  const relight = useRef<(() => void) | null>(null);
  const onRelight = useCallback((then: () => void) => {
    relight.current = then;
    return () => void (relight.current = null);
  }, []);
  const meeting = useRef({ first: false });
  const [role, setRole] = useState<"wall" | "candle" | null>(null);
  const [lit, setLit] = useState(true);
  const pair = useLink<Mail>({
    toy: "vela",
    read: readMail,
    onMeet(first) {
      meeting.current = { first };
      pair.read()?.send({ t: "role", phone: isPhone() });
    },
    onPart() {
      remote.current.flame = null;
      setRole(null);
    },
    onHear(mail) {
      if (mail.t === "role") {
        const candle = isCandle(isPhone(), mail.phone, meeting.current.first);
        setRole(candle ? "candle" : "wall");
        setLit(true);
        remote.current.flame = candle ? null : { ...HOME };
      }
      if (mail.t === "flame" && remote.current.flame) remote.current.flame = mail;
      if (mail.t === "born") navigator.vibrate?.(40);
      if (mail.t === "lit") {
        if (role === "candle") setLit(mail.on);
        else if (mail.on) relight.current?.();
      }
    },
  });
  return (
    <>
      {role === "candle" ? <Candle pair={pair} lit={lit} /> : <Wall remote={remote} onRelight={onRelight} onBorn={() => void pair.read()?.send({ t: "born" })} onLit={(on) => void pair.read()?.send({ t: "lit", on })} />}
      <Controls>
        <Pairing pair={pair} why={t("pairWhy")} />
      </Controls>
    </>
  );
}
