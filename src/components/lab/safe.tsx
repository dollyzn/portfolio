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
import { createLock, NOTCHES, PINS, type Click, type Lock } from "@/lab/safe/lock";
import { createSteel } from "@/lab/safe/steel";
import { openFacing, spinOf, type Facing } from "@/lab/senses/facing";
import { createSpeaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const stencil = Stardos_Stencil({ subsets: ["latin"], weight: "700", preload: false });
const TURN = 360 / NOTCHES;
/** O começo sozinho: o botão gira um pouco e os riscos crescem, para dar vontade de continuar. */
const SHOW = { after: 0.9, notches: 7, speed: 8 };
/** Quanto tempo o gato fica com o olho aberto, em ms. */
const PEEK = 2600;

export default function SafeLab() {
  const t = useTranslations("lab.items.safe");
  const format = useFormatter();
  const still = useStill();
  const dial = useRef<HTMLDivElement>(null);
  const face = useRef<SVGGElement>(null);
  const chalk = useRef<SVGGElement>(null);
  const work = useRef<{ lock: Lock; owed: number; held: boolean; show: number; since: number } | null>(null);
  const steel = useRef<ReturnType<typeof createSteel> | null>(null);
  const grab = useRef<number | null>(null);
  const [found, setFound] = useState<number[]>([]);
  const [spot, setSpot] = useState<Click>({ notch: 0, force: 0 });
  const [took, setTook] = useState(0);
  const [awake, setAwake] = useState(false);
  const peeking = useRef(0);
  const open = found.length === PINS;

  const wipe = () => chalk.current?.querySelectorAll("line").forEach((line) => line.setAttribute("opacity", "0"));
  useEffect(() => {
    const speaker = createSpeaker(0.95, -10);
    const sounds = createSteel(speaker);
    steel.current = sounds;
    work.current = { lock: createLock(), owed: 0, held: false, show: SHOW.after, since: 0 };
    let shown = 0;
    const loop = createLoop({
      step(seconds) {
        const now = work.current;
        if (!now) return;
        const { lock } = now;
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
        if (!lock.open) return void wipe();
        setTook((performance.now() - now.since) / 1000);
        grab.current = null;
        now.held = false;
        sounds.open();
        sounds.purr();
      },
    });
    const peek = peeking;
    return () => {
      loop.stop();
      clearTimeout(peek.current);
      sounds.hush();
      speaker.stop();
    };
  }, [still]);

  const start = () => {
    steel.current?.wake();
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
    steel.current?.hush();
    if (work.current) work.current = { lock: createLock(), owed: 0, held: motion.state === "on", show: 0, since: 0 };
    wipe();
    setFound([]);
    setAwake(false);
    setSpot({ notch: 0, force: 0 });
  };
  const pet = () => {
    steel.current?.wake();
    steel.current?.meow();
    setAwake(true);
    clearTimeout(peeking.current);
    peeking.current = window.setTimeout(() => setAwake(false), PEEK);
  };
  const depth = spot.force >= 1 ? "deep" : spot.force > 0.45 ? "near" : "far";

  return (
    <>
      <div className={cn(stencil.className, "lab-stage lab-safe-stage")} data-open={open || undefined}>
        <div className="lab-safe-inside" inert={!open}>
          <svg viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid meet" aria-hidden>
            <SafeCat awake={awake} />
          </svg>
          <button type="button" onClick={pet} aria-label={t("pet")} className="lab-safe-pet" />
        </div>
        <div className="lab-safe-door" inert={open}>
          <i aria-hidden className="lab-safe-hinge" />
          <i aria-hidden className="lab-safe-hinge" />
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
        {open ? t("opened") : found.length > 0 && t("fell", { number: found[found.length - 1], left: PINS - found.length })}
      </p>
      <Controls>
        {open ? (
          <>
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
