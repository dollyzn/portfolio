"use client";

import { useEffect, useRef, useState } from "react";
import { TECHS, type TechId } from "@/components/tech/logos";
import { TechLogo } from "@/components/tech/tech-logo";
import { Expand } from "@/components/home/expand";
import { Link } from "@/i18n/navigation";
import { useAwake } from "@/lib/pipo/use-awake";
import { cn } from "@/lib/utils";

const IDS = Object.keys(TECHS) as TechId[];
/** Quantas peças passam por rodada. Não divide a lista, então uma hora todas param no meio. */
const STEP = 5;
const PITCH = 76;
const idAt = (position: number) => IDS[position % IDS.length];

/** Como a abertura de caixa de um FPS: a esteira corre, freia e para em uma tecnologia. */
export function TechCard({ title }: { title: string }) {
  const [position, setPosition] = useState(IDS.length);
  const card = useRef<HTMLElement>(null);
  const awake = useAwake(card);
  const spin = () => setPosition((now) => now + STEP);

  useEffect(() => {
    if (!awake) return;
    const timer = setInterval(() => !document.hidden && spin(), 4200);
    return () => clearInterval(timer);
  }, [awake]);

  return (
    <article ref={card} data-morph="tech" className="card group bento-strip rise flex flex-col justify-between py-3.5" style={{ "--i": 11 } as React.CSSProperties} onPointerEnter={() => awake && spin()}>
      <Expand />
      <h2 className="px-4.5 text-lg sm:px-5.5 tracking-tight">
        <Link href="/tecnologias" className="card-link">
          {title}
        </Link>
      </h2>
      <div aria-hidden className="relative h-19 overflow-hidden mask-x-from-70% mask-x-to-100%">
        <div className="absolute inset-y-0 left-1/2 transition-transform duration-[2200ms] ease-reel" style={{ transform: `translateX(${-position * PITCH}px)` }}>
          {Array.from({ length: STEP + 6 }, (_, at) => position - STEP - 2 + at).map((at) => (
            <span
              key={at}
              className={cn(
                "absolute top-2 grid size-16 place-items-center rounded-2xl border bg-surface transition duration-500",
                at === position ? "delay-1200 scale-110 border-accent" : "opacity-55",
              )}
              style={{ left: at * PITCH - 32 }}
            >
              <TechLogo id={idAt(at)} className="size-8" />
            </span>
          ))}
        </div>
      </div>
      <p key={position} aria-hidden className="tech-name text-center text-[0.9375rem]">
        {TECHS[idAt(position)].name}
      </p>
    </article>
  );
}
