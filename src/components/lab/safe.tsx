"use client";

import { useEffect, useRef, useState } from "react";
import { Lock as LockIcon } from "lucide-react";
import { Stardos_Stencil } from "next/font/google";
import { useFormatter, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { SafeCat } from "@/components/lab/safe-cat";
import { CHALK, SafeDial } from "@/components/lab/safe-dial";
import { SenseCard } from "@/components/lab/stage";
import { useSense } from "@/components/lab/use-sense";
import { useStill } from "@/components/lab/use-tone";
import { createLoop } from "@/lab/loop";
import { createCat, type Cat } from "@/lab/safe/cat";
import { createHints, sound, type Hint } from "@/lab/safe/hints";
import { createLock, NOTCHES, PINS, type Click, type Lock } from "@/lab/safe/lock";
import { openingAfter, type Tale } from "@/lab/safe/mood";
import { createSteel } from "@/lab/safe/steel";
import { createThroat, type Throat } from "@/lab/safe/throat";
import { openFacing, spinOf, type Facing } from "@/lab/senses/facing";
import { createSpeaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const stencil = Stardos_Stencil({ subsets: ["latin"], weight: "700", preload: false });
const TURN = 360 / NOTCHES;
/** O começo sozinho: o botão gira um pouco e os riscos crescem, para dar vontade de continuar. */
const SHOW = { after: 0.9, notches: 7, speed: 8 };
/** Onde a porta treme quando algo se mexe lá dentro, em % da tela: longe do botão. */
const SPOTS = [
  [15, 27],
  [85, 30],
  [13, 58],
  [87, 56],
] as const;
/** Quanto tempo o ronco abafado dura, em ms. */
const RUMBLE = 2400;

const LAST = "nsantos:lab-gato";
/** A reação de abertura não se repete, nem depois de recarregar. */
const nextOpening = () => {
  let last: string | null = null;
  try {
    last = localStorage.getItem(LAST);
  } catch {}
  const opening = openingAfter(last);
  try {
    localStorage.setItem(LAST, opening);
  } catch {}
  return opening;
};

export default function SafeLab() {
  const t = useTranslations("lab.items.safe");
  const format = useFormatter();
  const still = useStill();
  const dial = useRef<HTMLDivElement>(null);
  const face = useRef<SVGGElement>(null);
  const door = useRef<HTMLDivElement>(null);
  const chalk = useRef<SVGGElement>(null);
  const work = useRef<{ lock: Lock; owed: number; held: boolean; show: number; since: number } | null>(null);
  const steel = useRef<ReturnType<typeof createSteel> | null>(null);
  const grab = useRef<number | null>(null);
  const [found, setFound] = useState<number[]>([]);
  const [spot, setSpot] = useState<Click>({ notch: 0, force: 0 });
  const [took, setTook] = useState(0);
  const scene = useRef<SVGSVGElement>(null);
  const throat = useRef<Throat | null>(null);
  const cat = useRef<Cat | null>(null);
  const [tale, setTale] = useState<Tale | null>(null);
  const [stir, setStir] = useState<{ id: number; hint: Hint; spot: number } | null>(null);
  const open = found.length === PINS;

  const wipe = () => chalk.current?.querySelectorAll("line").forEach((line) => line.setAttribute("opacity", "0"));
  useEffect(() => {
    const speaker = createSpeaker(0.95, -10);
    const sounds = createSteel(speaker);
    const voice = createThroat(speaker);
    let hints = createHints();
    let rumble = 0;
    let stirs = 0;
    steel.current = sounds;
    throat.current = voice;
    work.current = { lock: createLock(), owed: 0, held: false, show: SHOW.after, since: 0 };
    let shown = 0;
    const loop = createLoop({
      step(seconds) {
        const now = work.current;
        if (!now) return;
        const { lock } = now;
        if (lock.open) return cat.current?.step(seconds);
        // Alguém mexe lá dentro antes mesmo do primeiro giro: é isso que dá vontade de abrir. O som espera o toque.
        const hint = hints.tick(seconds, lock.fallen);
        if (hint) {
          if (now.since) {
            sound(voice, hint, lock.fallen);
            clearTimeout(rumble);
            rumble = window.setTimeout(() => !lock.open && voice.purr(0), RUMBLE);
          }
          setStir({ id: ++stirs, hint, spot: (stirs * 5 + lock.fallen) % SPOTS.length });
          if (!still) door.current?.animate([0, -5, 4, -3, 2, 0].map((by) => ({ transform: `translate(${by}px, ${by / -2}px) rotate(${by * 0.03}deg)` })), { duration: 420, easing: "ease-out" });
        }
        if (now.show > 0 && !still) {
          now.show -= seconds;
          if (now.show <= 0) shown = SHOW.notches;
        }
        if (shown > 0 && !now.held && now.show <= 0 && now.since === 0) {
          const by = Math.min(shown, SHOW.speed * seconds);
          shown -= by;
          now.owed += by;
        }
        // Solto entre duas marcas, o botão assenta na mais perto.
        if (!now.held && !now.owed && shown <= 0) now.owed = (Math.round(lock.position) - lock.position) * (1 - Math.exp(-seconds * 14));
        const clicks = lock.turn(now.owed);
        now.owed = 0;
        for (const { notch, force } of clicks) {
          const line = chalk.current?.children[notch];
          line?.setAttribute("y2", String(-CHALK.from - Math.max(5, force * CHALK.long)));
          line?.setAttribute("opacity", force >= 1 ? "1" : "0.8");
          voice.duck();
          hints.clicked();
          sounds.click(force);
          if (force > 0.6) navigator.vibrate?.(force >= 1 ? 26 : 8);
        }
        if (clicks.length) setSpot(clicks[clicks.length - 1]);
        face.current?.setAttribute("transform", `rotate(${(lock.position * TURN).toFixed(2)})`);
        if (!lock.tick(seconds)) return;
        sounds.pin();
        navigator.vibrate?.([40, 30, 60]);
        setFound(lock.code.slice(0, lock.fallen));
        setSpot(({ notch }) => ({ notch, force: 0 }));
        if (!lock.open) {
          voice.behind(lock.fallen);
          hints.fell();
          return void wipe();
        }
        hints = createHints();
        clearTimeout(rumble);
        voice.purr(0);
        setStir(null);
        setTook((performance.now() - now.since) / 1000);
        grab.current = null;
        now.held = false;
        sounds.open();
        voice.free();
        if (scene.current) cat.current = createCat({ svg: scene.current, throat: voice, opening: nextOpening(), still, onTale: setTale });
      },
    });
    return () => {
      loop.stop();
      clearTimeout(rumble);
      cat.current = null;
      voice.stop();
      speaker.stop();
    };
  }, [still]);

  const start = () => {
    steel.current?.wake();
    void throat.current?.load();
    if (work.current && !work.current.since) work.current.since = performance.now();
  };
  const push = (notches: number) => {
    if (!work.current) return;
    if (!work.current.since) work.current.since = performance.now();
    work.current.owed += notches;
  };

  const last = useRef<Facing | null>(null);
  const motion = useSense(
    (opening) =>
      openFacing(opening, {
        onTurn(facing) {
          if (last.current) push((spinOf(last.current, facing) / TURN) * 1.25);
          last.current = facing;
        },
      }),
    { onStart: () => work.current && (work.current.held = true), onStop: () => ((last.current = null), work.current && (work.current.held = false)) },
  );

  const angleAt = (x: number, y: number) => {
    const box = dial.current!.getBoundingClientRect();
    return (Math.atan2(y - box.y - box.height / 2, x - box.x - box.width / 2) * 180) / Math.PI;
  };
  const release = () => {
    grab.current = null;
    if (work.current) work.current.held = motion.state === "on";
  };
  const shut = () => {
    throat.current?.purr(0);
    throat.current?.behind(0);
    cat.current = null;
    if (work.current) work.current = { lock: createLock(), owed: 0, held: motion.state === "on", show: 0, since: 0 };
    wipe();
    setFound([]);
    setTale(null);
    setSpot({ notch: 0, force: 0 });
  };
  const pet = () => {
    steel.current?.wake();
    cat.current?.pat();
  };
  const depth = spot.force >= 1 ? "deep" : spot.force > 0.45 ? "near" : "far";

  return (
    <>
      <div className={cn(stencil.className, "lab-stage lab-safe-stage")} data-open={open || undefined}>
        <div
          className="lab-safe-inside"
          inert={!open}
          onPointerDown={({ clientX, clientY }) => cat.current?.reach(clientX, clientY)}
          onPointerMove={({ clientX, clientY }) => cat.current?.reach(clientX, clientY)}
          onPointerUp={({ pointerType }) => pointerType !== "mouse" && cat.current?.leave()}
          onPointerLeave={() => cat.current?.leave()}
        >
          <div className="lab-safe-scene">
            <SafeCat ref={scene} />
            <button type="button" onClick={pet} aria-label={t("pet")} className="lab-safe-pet" />
          </div>
        </div>
        <div ref={door} className="lab-safe-door" inert={open}>
          <i aria-hidden className="lab-safe-hinge" />
          <i aria-hidden className="lab-safe-hinge" />
          {/* O que se ouve lá dentro também se vê: a porta treme naquele ponto. */}
          {stir && (
            <span key={stir.id} aria-hidden className="lab-safe-stir" style={{ left: `${SPOTS[stir.spot][0]}%`, top: `${SPOTS[stir.spot][1]}%` }}>
              {Array.from({ length: found.length + 1 }, (_, ring) => (
                <i key={ring} style={{ animationDelay: `${ring * 0.16}s` }} />
              ))}
            </span>
          )}
          <div
            ref={dial}
            role="slider"
            tabIndex={0}
            aria-label={t("dial")}
            aria-valuemin={0}
            aria-valuemax={NOTCHES - 1}
            aria-valuenow={spot.notch}
            aria-valuetext={t(depth, { number: spot.notch })}
            className="lab-safe-dial"
            onPointerDown={({ clientX, clientY, pointerId, currentTarget, isPrimary }) => {
              if (!isPrimary) return;
              currentTarget.setPointerCapture(pointerId);
              start();
              grab.current = angleAt(clientX, clientY);
              if (work.current) work.current.held = true;
            }}
            onPointerMove={({ clientX, clientY }) => {
              if (grab.current === null) return;
              const angle = angleAt(clientX, clientY);
              push((((angle - grab.current + 540) % 360) - 180) / TURN);
              grab.current = angle;
            }}
            onPointerUp={release}
            onPointerCancel={release}
            onWheel={({ deltaY }) => {
              start();
              push(Math.sign(deltaY));
            }}
            onKeyDown={(event) => {
              const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
              if (!step) return;
              event.preventDefault();
              start();
              push(step);
            }}
          >
            <i aria-hidden className="lab-safe-brass" />
            <svg aria-hidden viewBox="-420 -480 840 900">
              <SafeDial face={face} chalk={chalk} />
              <path d="M-15 -434H15L0 -404z" fill="var(--accent)" />
              {Array.from({ length: PINS }, (_, at) => (
                <g key={at} transform={`translate(${(at - 1) * 82} -456)`} className="lab-safe-pin" data-on={at < found.length || undefined}>
                  <rect x="-34" y="-20" width="68" height="40" rx="7" />
                  <text textAnchor="middle" y="11" fontSize="31">
                    {found[at] ?? ""}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>
      <p role="status" className="sr-only">
        {!open && stir && `${t(`inside.${stir.hint}`)} `}
        {open ? t("opened") : found.length > 0 && t("fell", { number: found[found.length - 1], left: PINS - found.length })}
      </p>
      <Controls>
        {open ? (
          <>
            {tale && (
              <p role="status" key={tale} className="lab-safe-tale rounded-full bg-raised px-4 py-2.5 text-[0.9375rem]">
                {t(`tale.${tale}`)}
              </p>
            )}
            <p className="rounded-full bg-raised px-4 py-2.5 text-[0.9375rem]">{t("time", { seconds: format.number(took, { maximumFractionDigits: 0 }) })}</p>
            <button type="button" onClick={shut} className="button button-primary text-[0.9375rem]">
              <LockIcon aria-hidden className="size-4.5" />
              {t("again")}
            </button>
          </>
        ) : (
          <SenseCard
            id="motion"
            sense={{
              ...motion,
              start() {
                start();
                motion.start();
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
