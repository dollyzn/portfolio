"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { canFlash } from "@/lib/flag";

/** Abre uma lâmina de cada vez, sozinha. Com o cursor em cima, abre a que está debaixo dele. */
export function Slats({ children }: { children: ReactNode }) {
  const slats = Children.toArray(children);
  const count = slats.length;
  const host = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(2);

  useEffect(() => {
    const card = host.current!.parentElement!;
    let held = false;
    let seen = false;
    const timer = setInterval(() => !held && seen && !document.hidden && canFlash() && setOpen((now) => (now + 1) % count), 2600);
    const watch = new IntersectionObserver(([{ isIntersecting }]) => (seen = isIntersecting));
    watch.observe(card);
    // O link cobre o cartão inteiro: a lâmina sai da posição do cursor, sempre em partes iguais, para não tremer enquanto elas andam.
    const onMove = ({ clientX, pointerType }: PointerEvent) => {
      if (pointerType === "touch") return;
      held = true;
      const { left, width } = card.getBoundingClientRect();
      setOpen(Math.min(count - 1, Math.max(0, Math.floor(((clientX - left) / width) * count))));
    };
    const onLeave = () => (held = false);
    card.addEventListener("pointermove", onMove);
    card.addEventListener("pointerleave", onLeave);
    return () => {
      clearInterval(timer);
      watch.disconnect();
      card.removeEventListener("pointermove", onMove);
      card.removeEventListener("pointerleave", onLeave);
    };
  }, [count]);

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
