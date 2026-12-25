"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { ArrowRight, ChartColumn, Check, LoaderCircle, MessageCircle, Package } from "lucide-react";
import { useTranslations } from "next-intl";
import { WALK, Walker } from "@/components/pipo/walker";
import type { Beat, Place } from "@/lib/pipo/story";
import { cn } from "@/lib/utils";

const ICONS = { stock: Package, sales: ChartColumn, chats: MessageCircle };

/**
 * O palco: os lugares da loja em cima e o Pipo embaixo, que anda até o lugar em
 * que está mexendo.
 */
export function PipoStage({ beat, places, awake, compact = false }: { beat: Beat; places: Place[]; awake: boolean; compact?: boolean }) {
  const t = useTranslations("demos.pipo");
  const wide = places.indexOf(beat.at) / (places.length - 1);
  const left = wide < 0.5;
  const values: Record<Place, ReactNode> = {
    stock: (
      <span key={String(beat.stocked)} className={cn("pop-in block truncate", !beat.stocked && "text-danger")}>
        {t(beat.stocked ? "stock.full" : "stock.empty")}
      </span>
    ),
    sales: t("sales.value"),
    chats: t("chats.value"),
    menu: (
      <span key={String(beat.stocked)} className={cn("pop-in block truncate", beat.stocked ? "text-ok" : "text-danger")}>
        {t(beat.stocked ? "menu.on" : "menu.off")}
      </span>
    ),
  };

  return (
    <div
      className={cn("@container isolate flex h-full flex-col", compact ? "[--size:4.25rem]" : "[--size:4.5rem] md:[--size:7rem]")}
      style={{ "--x": wide } as React.CSSProperties}
    >
      <ul className="grid grid-cols-2 gap-2.5">
        {places.map((place) => {
          const Icon = place !== "menu" && ICONS[place];
          return (
            <li
              key={place}
              className={cn(
                "flex min-w-0 items-center gap-2.5 rounded-xl border bg-raised transition-colors duration-300",
                compact ? "p-2" : "p-2 sm:p-2.5",
                beat.at === place && beat.who !== "person" && beat.mood !== "idle" && beat.mood !== "sleeping" && "border-accent",
              )}
            >
              {Icon ? (
                <span className="grid size-9 flex-none @max-xs:hidden place-items-center rounded-lg bg-surface">
                  <Icon aria-hidden className="size-4.5 text-soft" />
                </span>
              ) : (
                <Image src="/react-menu/pastel-queijo.webp" alt="" width={72} height={72} className={cn("size-9 flex-none rounded-lg object-cover transition duration-500 @max-xs:size-7 @max-[16rem]:hidden", !beat.stocked && "opacity-55 grayscale")} />
              )}
              <span className="min-w-0 text-sm leading-tight @max-[16rem]:text-[0.8125rem]">
                <span className="block truncate text-[0.8125rem] text-soft @max-[16rem]:text-xs">{t(`${place}.title`)}</span>
                <span className="block truncate font-medium">{values[place]}</span>
              </span>
            </li>
          );
        })}
      </ul>

      <div className={cn("relative flex-1", compact ? "min-h-24" : "mt-3 min-h-52 sm:min-h-44")}>
        <div
          className={cn("absolute inset-y-0 z-1 flex items-center", left ? "right-0" : "left-0", left === (beat.who !== "person") ? "justify-start" : "justify-end")}
          style={left ? { left: "calc(var(--x) * (100cqw - var(--size)) + var(--size) + 0.75rem)" } : { right: "calc((1 - var(--x)) * (100cqw - var(--size)) + var(--size) + 0.75rem)" }}
        >
          <Bubble key={`${beat.at}${beat.line}${Boolean(beat.ask)}`} beat={beat} left={left} compact={compact} />
        </div>
        <Walker
          left="calc(var(--x) * (100cqw - var(--size)))"
          spot={wide}
          mood={beat.mood}
          awake={awake}
          size={compact ? 68 : 112}
          scale={compact ? undefined : "scale-[calc(4.5/7)] md:scale-100"}
          className={cn("absolute left-0", compact ? "bottom-2.5" : "bottom-[calc(50%-var(--size)/2)]")}
        />
      </div>
    </div>
  );
}

function Bubble({ beat, left, compact }: { beat: Beat; left: boolean; compact: boolean }) {
  const t = useTranslations("demos.pipo");
  // Ele ainda está a caminho: a fala espera.
  const late = beat.walks ? { transitionDelay: `${WALK * 0.75}ms` } : undefined;
  const text = compact ? "text-sm" : "text-[0.9375rem] md:text-base";

  // O pedido de aprovação do cartão da home é só a cena: quem clica abre a página.
  if (beat.ask) {
    const choice = "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[0.8125rem] font-medium transition @max-xs:px-2.5";
    return (
      <div className="pop-in rounded-2xl border bg-raised p-2.5">
        <Change className={text} />
        <div className="mt-2.5 flex gap-2">
          <span className={cn(choice, "border @max-[16rem]:hidden")}>{t("decline")}</span>
          <span className={cn(choice, "bg-ink text-page", beat.ask === "tap" && "scale-92 opacity-80")}>
            <Check aria-hidden className="size-3.5 @max-xs:hidden" />
            {t("approve")}
          </span>
        </div>
      </div>
    );
  }
  if (!beat.line) return null;
  if (beat.who === "tool")
    return (
      <p className={cn("pop-in flex items-center gap-2 text-soft", text)} style={late}>
        <LoaderCircle aria-hidden className="size-4 flex-none animate-spin [[data-motion=off]_&]:animate-none" />
        {t(`lines.${beat.line}`)}
      </p>
    );
  return (
    <p
      className={cn(
        "pop-in relative max-w-96 rounded-2xl leading-snug",
        text,
        compact ? "px-3 py-2" : "px-3.5 py-2.5 sm:px-4",
        beat.who === "person" ? "bg-ink text-page" : ["border bg-raised", left ? "rounded-bl-sm" : "rounded-br-sm"],
      )}
      style={late}
    >
      {t(`lines.${beat.line}`)}
    </p>
  );
}

/** O que vai mudar: o antes e o depois. */
export function Change({ className }: { className?: string }) {
  const t = useTranslations("demos.pipo.change");
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 leading-tight", className)}>
      <span className="font-medium">{t("title")}</span>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums text-soft">
        {t("before")}
        <ArrowRight aria-hidden className="size-3.5" />
        <span className="sr-only">{t("to")}</span>
        <span className="font-medium text-ok">{t("after")}</span>
      </span>
    </p>
  );
}
