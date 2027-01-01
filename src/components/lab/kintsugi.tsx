"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Download, Hammer, Puzzle, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { useEngine } from "@/components/lab/use-engine";
import { useStill, useTone } from "@/components/lab/use-tone";
import { keepCanvas } from "@/lab/keep";
import { createBench, type Bench } from "@/lab/kintsugi/sound";
import { mountWorkshop, type Inks, type Phase, type Workshop } from "@/lab/kintsugi/workshop";

const INKS: Record<"light" | "dark", Inks> = {
  light: { table: "#8c9db4", gold: "#f4b52c", sun: "#fff0da", sky: "#e6eefb", shade: "#8391a8", bright: 1.75, fill: 1.1, shine: 0.42 },
  dark: { table: "#1d1a2b", gold: "#ffc24a", sun: "#ffdcae", sky: "#8f8fc8", shade: "#120f1c", bright: 2.2, fill: 0.9, shine: 0.38 },
};
/** Menos que isto é um toque, e não um arrasto, em pixels. */
const TAP = 9;
/** O caco fica acima do dedo, para ele não tapar o encaixe. */
const RAISE = 52;
const sown = () => Math.floor(Math.random() * 90_000);

export default function KintsugiLab() {
  const t = useTranslations("lab.items.kintsugi");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [view, setView] = useState<{ phase: Phase; left: number; most: number }>({ phase: "whole", left: 0, most: 0 });
  const shop = useRef<Workshop | null>(null);
  const bench = useRef<Bench | null>(null);
  const press = useRef({ id: -1, x: 0, y: 0, last: 0, touch: false, piece: null as ReturnType<Workshop["pick"]> | null, moved: false });

  const { engine, failed } = useEngine(host, (node) => {
    const sound = createBench();
    bench.current = sound;
    const made = mountWorkshop(node, {
      inks: INKS[tone],
      still,
      seed: sown(),
      foot: () => (document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? node.clientHeight) - node.getBoundingClientRect().top,
      walls() {
        const frame = node.getBoundingClientRect();
        const near = [".lab-dock > div:first-child", ".lab-controls > *"].flatMap((name) => [...document.querySelectorAll(name)]);
        return near.map((one) => one.getBoundingClientRect()).filter(({ width }) => width > 2).map(({ left, right, top, bottom }) => ({ left: left - frame.left, right: right - frame.left, top: top - frame.top, bottom: bottom - frame.top }));
      },
      onPhase: (phase, left) => setView((now) => (now.phase === phase && now.left === left ? now : { phase, left, most: phase === now.phase ? now.most : left })),
      onTap: sound.tap,
      onCrash: sound.crash,
      onLand: sound.land,
      onLift: sound.lift,
      onJoin: sound.join,
      onWhole: sound.whole,
    });
    shop.current = made;
    return {
      paint: made.paint,
      stop() {
        shop.current = bench.current = null;
        made.stop();
        sound.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(INKS[tone]), [engine, tone]);

  const act = () => {
    bench.current?.wake();
    const now = shop.current;
    if (!now) return;
    if (now.phase === "loose") now.next();
    else now.push(0);
  };
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("button, a, input")) return;
    const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (way) shop.current?.turn(way * 0.35, false);
    else if (!event.repeat && (event.code === "Space" || event.key === "Enter")) act();
    else return;
    event.preventDefault();
  });
  useEffect(() => {
    const down = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, []);

  const spot = (event: React.PointerEvent) => {
    const box = host.current!.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top] as const;
  };
  const end = (event: React.PointerEvent, cancelled = false) => {
    const now = press.current;
    if (event.pointerId !== now.id) return;
    now.id = -1;
    const [x, y] = spot(event);
    if (now.piece && now.moved) shop.current?.drop();
    // Um toque no caco, sem arrastar: ele vai sozinho.
    else if (now.piece && !cancelled) now.piece.fly();
    else if (!now.moved && !cancelled && shop.current?.overVase(x, y)) shop.current.push(x);
    shop.current?.turn(0, false);
  };
  const { phase, left, most } = view;
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-phase={phase}
        data-left={left}
        className="lab-stage cursor-grab active:cursor-grabbing"
        onPointerDown={(event) => {
          const now = press.current;
          if (now.id >= 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          bench.current?.wake();
          const [x, y] = spot(event);
          const touch = event.pointerType === "touch";
          Object.assign(now, { id: event.pointerId, x, y, last: x, touch, moved: false, piece: shop.current?.pick(x, y, touch ? 44 : 20) || null });
        }}
        onPointerMove={(event) => {
          const now = press.current;
          if (event.pointerId !== now.id) return;
          const [x, y] = spot(event);
          if (!now.moved) {
            if (Math.hypot(x - now.x, y - now.y) < TAP) return;
            now.moved = true;
            if (now.piece) now.piece.lift(now.touch ? RAISE : 0);
          }
          if (now.piece) shop.current?.drag(x, y);
          else shop.current?.turn((x - now.last) * 0.011, true);
          now.last = x;
        }}
        onPointerUp={(event) => end(event)}
        onPointerCancel={(event) => end(event, true)}
      />
      {failed && <Failed />}
      <Controls>
        <p role="status" className={phase === "loose" ? "rounded-full bg-raised px-4 py-2.5 text-[0.9375rem] tabular-nums" : "sr-only"}>
          {phase === "loose" ? (left === most ? t("drag") : t("left", { count: left })) : t(`phases.${phase}`)}
        </p>
        <div className="flex flex-wrap gap-2">
          {phase === "loose" ? (
            <button type="button" onClick={act} className="button button-primary">
              <Puzzle aria-hidden className="size-4.5" />
              {t("join")}
            </button>
          ) : (
            <button type="button" disabled={phase === "falling"} onClick={act} className={phase === "done" ? "button button-quiet" : "button button-primary disabled:opacity-60"}>
              <Hammer aria-hidden className="size-4.5" />
              {t(phase === "done" ? "again" : "push")}
            </button>
          )}
          {phase === "done" && (
            <button type="button" onClick={() => shop.current && void keepCanvas(shop.current.shot(), "kintsugi.png")} className="button button-primary -order-1">
              <Download aria-hidden className="size-4.5" />
              {t("keep")}
            </button>
          )}
          <button type="button" onClick={() => shop.current?.fresh(sown())} className="button button-quiet">
            <Sparkles aria-hidden className="size-4.5" />
            {t("another")}
          </button>
        </div>
      </Controls>
    </>
  );
}
