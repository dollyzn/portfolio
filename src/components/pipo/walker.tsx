"use client";

import dynamic from "next/dynamic";
import type { RobotHeadProps } from "robot-heads";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion, whenSettled } from "@/lib/morph";
import type { Mood } from "@/lib/pipo/story";
import { cn } from "@/lib/utils";

/** O mesmo desenho do react-menu. Só existe no navegador e só baixa onde o Pipo aparece. */
const RobotHead = dynamic<RobotHeadProps>(
  () =>
    import("robot-heads").then(
      (library) => library.RobotHead,
      // É um enfeite, e está na home: se o arquivo dele não vier, o resto do site continua de pé.
      () => () => null,
    ),
  { ssr: false },
);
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
  // Montar o desenho trava o primeiro quadro, e animar disputa os outros: enquanto uma tela abre ou fecha, ele espera.
  const moving = useSyncExternalStore(motion.subscribe, motion.read, () => false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let gone = false;
    void whenSettled().then(() => gone || setReady(true));
    return () => {
      gone = true;
    };
  }, []);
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
          {ready && (
            <div className="pop-in">
              <RobotHead state={mood} size={size} paused={!awake || moving} {...COLORS} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
