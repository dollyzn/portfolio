"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Props = { /** O que vai dentro do botão. */ trigger: ReactNode; ready: boolean; children: ReactNode; className?: string; panelClassName?: string };

/** Um botão que abre um cartão embaixo dele. Fecha no Esc, no clique fora e quando o foco sai. */
export function Pop({ trigger, ready, children, className, panelClassName }: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  return (
    <div
      ref={root}
      onBlur={(event) => {
        if (event.relatedTarget && !root.current?.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        // Este Esc fecha só o cartão, e não a tela.
        event.preventDefault();
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        disabled={!ready}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cn("group flex min-h-11 items-center rounded-full border bg-raised transition-colors hover:border-quiet", className)}
      >
        {trigger}
      </button>
      <div id={id} hidden={!open} className={cn("island-pop absolute left-0 top-full mt-2 max-h-[calc(100svh-9rem)] w-[min(21rem,calc(100vw-5rem))] overflow-y-auto rounded-3xl border bg-raised p-3 lg:left-auto lg:right-0", panelClassName)}>
        {children}
      </div>
    </div>
  );
}
