"use client";

import type { RefObject } from "react";
import { useTranslations } from "next-intl";
import { Pause, PocketKnife, Rotate3d, Star } from "lucide-react";
import type { Snapshot } from "@/aim/engine";
import type { Crosshair as Look, GunId } from "@/aim/progress";
import { Crosshair } from "@/components/aim/crosshair";
import { Key } from "@/components/aim/tabs";
import { cn } from "@/lib/utils";

/** Quanto da rodada já foi (ou, no rifle, quanto do pente ainda resta). */
const part = (gun: GunId, { hits, left }: Snapshot) => ({ pistol: hits / 20, smg: 1 - left / 20, rifle: left / 20, sniper: 1 - left / 8 })[gun];

type Props = { gun: GunId; now: Snapshot; look: Look; hitMark: RefObject<SVGSVGElement | null>; onPause(): void; onInspect(): void; /** Só para quem já ganhou a faca. */ onKnife: (() => void) | null };

/** O que aparece por cima da sala durante a rodada. Sem caixa em volta: a mira mistura a cor dela com a da cena. */
export function Hud({ gun, now, look, hitMark, onPause, onInspect, onKnife }: Props) {
  const t = useTranslations("aim");
  return (
    <>
      {now.scoped ? (
        // Luneta: um furo redondo no preto, com a cruz fina.
        <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full overflow-visible stroke-black">
          <path fillRule="evenodd" fill="#050608" stroke="none" d="M-900-900h1900v1900h-1900zM4 50a46 46 0 1 0 92 0a46 46 0 1 0-92 0" />
          <circle cx="50" cy="50" r="46" fill="none" strokeOpacity="0.45" strokeWidth="1.6" />
          <path strokeWidth="0.18" d="M4 50h92M50 4v92" />
          <path strokeWidth="0.7" d="M4 50h30M66 50h30M50 66v30" />
        </svg>
      ) : (
        <Crosshair look={look} className="absolute left-1/2 top-1/2 -translate-1/2 pointer-coarse:hidden" />
      )}
      <svg ref={hitMark} aria-hidden viewBox="0 0 30 30" className="pointer-events-none absolute left-1/2 top-1/2 size-9 -translate-1/2 stroke-white stroke-[2.5] opacity-0 pointer-coarse:hidden">
        <path d="M5 5l6 6M25 5l-6 6M5 25l6-6M25 25l-6-6" />
      </svg>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center px-4 pt-4 max-sm:justify-start sm:pt-5">
        <div className="flex flex-col items-center gap-2.5 max-sm:items-start">
          <div className="min-w-56 overflow-hidden rounded-lg bg-[#0b0d11e0] text-center">
            <p className="px-5 py-2.5 tabular-nums">{t(`status.${gun}`, { hits: now.hits, misses: now.misses, left: now.left })}</p>
            <div aria-hidden className="h-1 bg-white/12">
              <div className="h-full origin-left bg-accent transition-transform duration-200" style={{ transform: `scaleX(${part(gun, now)})` }} />
            </div>
          </div>
          {now.stars > 0 && (
            <p className="flex gap-1.5">
              <span className="sr-only">{t("wanted", { count: now.stars })}</span>
              {[1, 2, 3].map((star) => (
                <Star key={star} aria-hidden className={cn("size-7 drop-shadow-[0_1px_2px_#000]", star <= now.stars ? "pop-star fill-[#ffd24a] text-[#ffd24a]" : "text-white/40")} />
              ))}
            </p>
          )}
        </div>
      </div>
      <p className="pointer-events-none absolute bottom-6 left-6 flex items-center gap-2.5 text-sm text-white/80 drop-shadow-[0_1px_2px_#000] pointer-coarse:hidden">
        <Key>Esc</Key> {t("pause")}
        <span className="ml-3 flex items-center gap-1.5">
          <Key>F</Key>
          <Key>Y</Key>
        </span>
        {t("inspect")}
        {onKnife && (
          <>
            <span className="ml-3">
              <Key>3</Key>
            </span>
            {t("knife.name")}
          </>
        )}
      </p>
      {/* Se o foco saísse da sala, o jogo pausaria. */}
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={onInspect} className="icon-button absolute right-3 top-17 bg-[#0b0d11e0]! pointer-fine:hidden">
        <Rotate3d aria-hidden className="size-5" />
        <span className="sr-only">{t("inspect")}</span>
      </button>
      {onKnife && (
        <button type="button" aria-pressed={now.blade} onMouseDown={(event) => event.preventDefault()} onClick={onKnife} className={cn("icon-button absolute right-3 top-31 pointer-fine:hidden", now.blade ? "bg-accent! text-page!" : "bg-[#0b0d11e0]!")}>
          <PocketKnife aria-hidden className="size-5" />
          <span className="sr-only">{t("knife.name")}</span>
        </button>
      )}
      <button type="button" onClick={onPause} className="icon-button absolute right-3 top-3 bg-[#0b0d11e0]! pointer-fine:hidden">
        <Pause aria-hidden className="size-5" />
        <span className="sr-only">{t("pause")}</span>
      </button>
    </>
  );
}
