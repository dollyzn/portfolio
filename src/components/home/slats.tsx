"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { useAwake } from "@/lib/pipo/use-awake";

/** Abre uma lâmina de cada vez, sozinha. Com o cursor em cima, abre a que está debaixo dele. */
export function Slats({ children }: { children: ReactNode }) {
  const slats = Children.toArray(children);
  const count = slats.length;
  const host = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const [open, setOpen] = useState(2);
  const awake = useAwake(host);

  useEffect(() => {
    const card = host.current!.parentElement!;
    // O link cobre o cartão inteiro: a lâmina sai da posição do cursor, sempre em partes iguais, para não tremer enquanto elas andam.
    const onMove = ({ clientX, pointerType }: PointerEvent) => {
      if (pointerType === "touch") return;
      held.current = true;
      const { left, width } = card.getBoundingClientRect();
      setOpen(Math.min(count - 1, Math.max(0, Math.floor(((clientX - left) / width) * count))));
    };
    const onLeave = () => void (held.current = false);
    card.addEventListener("pointermove", onMove);
    card.addEventListener("pointerleave", onLeave);
    return () => {
      card.removeEventListener("pointermove", onMove);
      card.removeEventListener("pointerleave", onLeave);
    };
  }, [count]);
  useEffect(() => {
    if (!awake) return;
    const timer = setInterval(() => !held.current && !document.hidden && setOpen((now) => (now + 1) % count), 2600);
    return () => clearInterval(timer);
  }, [awake, count]);

  return (
    <div ref={host} aria-hidden className="slats">
      {slats.map((slat, at) => (
        <div key={at} data-on={at === open || undefined}>
          {slat}
        </div>
      ))}
    </div>
  );
}
