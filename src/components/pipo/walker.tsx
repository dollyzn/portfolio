"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import type { Mood } from "@/lib/pipo/story";
import { cn } from "@/lib/utils";

/** O mesmo desenho do react-menu. Só existe no navegador e só baixa onde o Pipo aparece. */
const RobotHead = dynamic(() => import("robot-heads").then((library) => library.RobotHead), { ssr: false });
const COLORS = { color: "#c2661f", trimColor: "#e3b48f", screenColor: "#fff6ec" };

export const WALK = 1100;
/** Quantos pulinhos ele dá até chegar. */
const STEPS = 4;

/**
 * O Pipo que anda. `left` é onde ele fica, em CSS, e `spot` só diz para que
 * lado ele foi. O tamanho na tela vem de `--size`: `scale` ajusta o desenho,
 * que é um só, a ele.
 */
export function Walker({ left, spot, mood, awake, size, scale, className }: { left: string; spot: number; mood: Mood; awake: boolean; size: number; scale?: string; className?: string }) {
  const body = useRef<HTMLDivElement>(null);
  const before = useRef(spot);
  useEffect(() => {
    const way = Math.sign(spot - before.current);
    before.current = spot;
    if (!way || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Ele se inclina para onde vai e dá uns pulinhos.
    const hops = Array.from({ length: STEPS * 2 + 1 }, (_, at) => ({
      transform: at === 0 || at === STEPS * 2 ? "none" : `translateY(${at % 2 ? -7 : 0}px) rotate(${way * (at % 2 ? 9 : 5)}deg)`,
      easing: at % 2 ? "ease-in" : "ease-out",
    }));
    body.current?.animate(hops, { duration: WALK });
  }, [spot]);

  return (
    <div aria-hidden className={cn("z-2 size-(--size) transition-transform ease-in-out", className)} style={{ transform: `translateX(${left})`, transitionDuration: `${WALK}ms` }}>
      <div ref={body} className="origin-bottom">
        <div className={cn("origin-top-left", scale)}>
          <RobotHead state={mood} size={size} paused={!awake} {...COLORS} />
        </div>
      </div>
    </div>
  );
}
