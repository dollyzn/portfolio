"use client";

import Image from "next/image";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Screen } from "@/content";
import { cn } from "@/lib/utils";

/** O cartão do react-menu na home: uma aba com o que quiser dentro e, depois dela, as telas reais. */
export function ScreenTabs({ first, screens, label }: { first: { tab: string; panel: ReactNode }; screens: Screen[]; label: string }) {
  const id = useId();
  const [selected, setSelected] = useState(0);
  const tabs: { key: string; tab: string; screen?: Screen }[] = [{ key: "first", tab: first.tab }, ...screens.map((screen) => ({ key: screen.image, tab: screen.tab, screen }))];

  const onKeyDown = (event: KeyboardEvent) => {
    const last = tabs.length - 1;
    const next = { ArrowRight: selected === last ? 0 : selected + 1, ArrowLeft: selected === 0 ? last : selected - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setSelected(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="relative z-2 -ml-3 flex max-sm:-mr-5 max-sm:overflow-x-auto max-sm:pr-5 max-sm:[scrollbar-width:none] sm:gap-1">
        {tabs.map(({ key, tab }, at) => (
          <button
            key={key}
            id={`${id}-tab-${at}`}
            type="button"
            role="tab"
            aria-selected={at === selected}
            aria-controls={`${id}-panel-${at}`}
            tabIndex={at === selected ? 0 : -1}
            onClick={() => setSelected(at)}
            className={cn("min-h-11 flex-none rounded-full px-3 text-sm font-medium max-[22rem]:px-2 sm:px-3.5", at === selected ? "bg-surface" : "text-soft hover:bg-surface/60")}
          >
            {tab}
          </button>
        ))}
      </div>
      {tabs.map(({ key, screen }, at) => (
        <div
          key={key}
          id={`${id}-panel-${at}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${at}`}
          tabIndex={0}
          hidden={at !== selected}
          className="min-h-0 flex-1 overflow-hidden rounded-t-xl border border-b-0 bg-surface transition-transform duration-500 ease-out-expo group-hover:-translate-y-1.5"
        >
          {!screen && first.panel}
          {screen &&
            (["light", "dark"] as const).map((theme) => (
              <Image
                key={theme}
                src={`/react-menu/${screen.image}-${theme}.webp`}
                alt={screen.alt}
                width={970}
                height={700}
                loading="lazy"
                sizes="(width >= 60rem) 40rem, 100vw"
                className={cn(
                  "h-auto max-w-none",
                  theme === "light" ? "theme-light" : "theme-dark",
                  // O cardápio tem margem dos lados: aproxima para a foto encher o cartão.
                  screen.image === "menu" ? "-ml-[13%] w-[126%]" : "w-full",
                )}
              />
            ))}
        </div>
      ))}
    </div>
  );
}
