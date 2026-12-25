"use client";

import Image from "next/image";
import { useId, useState, type KeyboardEvent } from "react";
import type { Screen } from "@/content";
import { cn } from "@/lib/utils";

/** As telas reais do react-menu. Compacto no cartão da home, em etapas na página do projeto. */
export function ScreenTabs({ screens, label, steps = false }: { screens: Screen[]; label: string; steps?: boolean }) {
  const id = useId();
  const [selected, setSelected] = useState(0);

  const onKeyDown = (event: KeyboardEvent) => {
    const last = screens.length - 1;
    const forward = steps ? "ArrowDown" : "ArrowRight";
    const back = steps ? "ArrowUp" : "ArrowLeft";
    const next = { [forward]: selected === last ? 0 : selected + 1, [back]: selected === 0 ? last : selected - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setSelected(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  };

  return (
    <div className={steps ? "grid gap-x-10 gap-y-6 lg:grid-cols-[22rem_minmax(0,1fr)]" : "flex min-h-0 flex-1 flex-col gap-3"}>
      <div
        role="tablist"
        aria-label={label}
        aria-orientation={steps ? "vertical" : "horizontal"}
        onKeyDown={onKeyDown}
        className={steps ? "flex flex-col gap-1" : "relative z-2 -ml-3 flex sm:gap-1"}
      >
        {screens.map((screen, at) => (
          <button
            key={screen.image}
            id={`${id}-tab-${at}`}
            type="button"
            role="tab"
            aria-selected={at === selected}
            aria-controls={`${id}-panel-${at}`}
            tabIndex={at === selected ? 0 : -1}
            onClick={() => setSelected(at)}
            className={cn(
              steps ? "rounded-2xl px-4.5 py-3.5 text-left" : "min-h-11 rounded-full px-3 max-[22rem]:px-2 text-sm font-medium sm:px-3.5",
              at === selected ? "bg-surface" : "hover:bg-surface/60",
              !steps && at !== selected && "text-soft",
            )}
          >
            {steps ? (
              <>
                <span className="block text-lg font-medium tracking-tight">{screen.title}</span>
                <span className="mt-0.5 block text-[0.9375rem] leading-snug text-soft">{screen.body}</span>
              </>
            ) : (
              screen.tab
            )}
          </button>
        ))}
      </div>
      {screens.map((screen, at) => (
        <div
          key={screen.image}
          id={`${id}-panel-${at}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${at}`}
          tabIndex={0}
          hidden={at !== selected}
          className={cn("overflow-hidden border bg-surface", steps ? "aspect-[970/640] self-start rounded-2xl max-lg:sticky max-lg:top-3 max-lg:z-1 max-lg:order-first" : "min-h-0 flex-1 rounded-t-xl border-b-0 transition-transform duration-500 ease-out-expo group-hover:-translate-y-1.5")}
        >
          {(["light", "dark"] as const).map((theme) => (
            <Image
              key={theme}
              src={`/react-menu/${screen.image}-${theme}.webp`}
              alt={screen.alt}
              width={970}
              height={700}
              loading={!steps && at === 0 ? "eager" : "lazy"}
              sizes={steps ? "(width >= 64rem) 54rem, 100vw" : "(width >= 60rem) 40rem, 100vw"}
              className={cn(
                "h-auto max-w-none",
                theme === "light" ? "theme-light" : "theme-dark",
                // O cardápio tem margem dos lados: aproxima para a foto encher o cartão.
                !steps && screen.image === "menu" ? "-ml-[13%] w-[126%]" : "w-full",
              )}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
