"use client";

import type { KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { Crosshair, Map, SlidersHorizontal, SwatchBook } from "lucide-react";
import type { View } from "@/aim/engine";
import { cn } from "@/lib/utils";

export const VIEWS = ["jogar", "arsenal", "cenarios", "ajustes"] as const satisfies readonly View[];
const ICON = { jogar: Crosshair, arsenal: SwatchBook, cenarios: Map, ajustes: SlidersHorizontal };

/** As abas do menu: em cima na tela larga, embaixo no celular, ao alcance do polegar. */
export function Tabs({ view, news, onChange }: { view: View; /** Tem skin nova para ver no arsenal. */ news: boolean; onChange(view: View): void }) {
  const t = useTranslations("aim.menu");
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = (VIEWS.indexOf(view) + step + VIEWS.length) % VIEWS.length;
    onChange(VIEWS[next]);
    (event.currentTarget.children[next] as HTMLElement).focus();
  };
  return (
    <div role="tablist" aria-label={t("label")} onKeyDown={onKey} className="flex flex-1 wide:flex-none">
      {VIEWS.map((id) => {
        const Icon = ICON[id];
        const active = id === view;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls="menu-do-jogo"
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(id)}
            className={cn(
              "game-tab relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-sm transition-colors wide:min-h-16 wide:flex-none wide:px-6 wide:text-[1.0625rem] wide:max-lg:px-3",
              active ? "font-medium text-ink" : "text-soft hover:text-ink",
            )}
          >
            <Icon aria-hidden className="size-5 wide:hidden" />
            <span className="relative">
              {t(id)}
              {news && id === "arsenal" && (
                <span className="absolute -right-2.5 top-0 size-1.5 rounded-full bg-accent">
                  <span className="sr-only">{t("news")}</span>
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export const Key = ({ children }: { children: string }) => (
  <kbd aria-hidden className="grid h-6 min-w-6 flex-none place-items-center rounded border border-white/25 px-1.5 font-mono text-xs leading-none text-soft pointer-coarse:hidden">
    {children}
  </kbd>
);
