"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import { ArrowRight, ChartColumn, Check, LoaderCircle, MessageCircle, Package } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Beat, Place } from "@/lib/pipo/story";
import { cn } from "@/lib/utils";

/** O mesmo desenho do react-menu. Só existe no navegador e só baixa onde o Pipo aparece. */
const RobotHead = dynamic(() => import("robot-heads").then((library) => library.RobotHead), { ssr: false });
const COLORS = { color: "#c2661f", trimColor: "#e3b48f", screenColor: "#fff6ec" };

const WALK = 1100;
/** Quantos pulinhos ele dá até chegar. */
const STEPS = 4;

const ICONS = { stock: Package, sales: ChartColumn, chats: MessageCircle };

/**
 * O palco: os lugares da loja em cima e o Pipo embaixo, que anda até o lugar em
 * que está mexendo. No celular os lugares ficam em duas colunas, e ele vai de
 * uma à outra.
 */
export function PipoStage({ beat, places, awake, compact = false, onAnswer }: { beat: Beat; places: Place[]; awake: boolean; compact?: boolean; onAnswer?: (approved: boolean) => void }) {
  const t = useTranslations("demos.pipo");
  const wide = places.indexOf(beat.at) / (places.length - 1);
  const left = wide < 0.5;
  const size = compact ? 68 : 112;

  const body = useRef<HTMLDivElement>(null);
  const before = useRef(wide);
  useEffect(() => {
    const way = Math.sign(wide - before.current);
    before.current = wide;
    if (!way || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Ele se inclina para onde vai e dá uns pulinhos.
    const hops = Array.from({ length: STEPS * 2 + 1 }, (_, at) => ({
      transform: at === 0 || at === STEPS * 2 ? "none" : `translateY(${at % 2 ? -7 : 0}px) rotate(${way * (at % 2 ? 9 : 5)}deg)`,
      easing: at % 2 ? "ease-in" : "ease-out",
    }));
    body.current?.animate(hops, { duration: WALK });
  }, [wide]);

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
      style={{ "--x": Math.round(wide), "--wide": wide } as React.CSSProperties}
    >
      <ul className={cn("grid", compact ? "grid-cols-2 gap-2.5" : "grid-flow-col grid-cols-2 grid-rows-2 gap-2.5 md:grid-cols-4 md:grid-rows-1")}>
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

      <div className={cn("relative flex-1", compact ? "min-h-24" : "mt-3 min-h-52 sm:min-h-44", !compact && "md:[--x:var(--wide)]")}>
        <div
          className={cn("absolute inset-y-0 z-1 flex items-center", left ? "right-0" : "left-0", left === (beat.who !== "person") ? "justify-start" : "justify-end")}
          style={left ? { left: "calc(var(--x) * (100cqw - var(--size)) + var(--size) + 0.75rem)" } : { right: "calc((1 - var(--x)) * (100cqw - var(--size)) + var(--size) + 0.75rem)" }}
        >
          <Bubble key={`${beat.at}${beat.line}${Boolean(beat.ask)}`} beat={beat} left={left} compact={compact} onAnswer={onAnswer} />
        </div>
        <div
          aria-hidden
          className={cn("absolute left-0 z-2 size-(--size) transition-transform ease-in-out", compact ? "bottom-2.5" : "bottom-[calc(50%-var(--size)/2)]")}
          style={{ transform: "translateX(calc(var(--x) * (100cqw - var(--size))))", transitionDuration: `${WALK}ms` }}
        >
          <div ref={body} className="origin-bottom">
            {/* Um desenho só, encolhido no celular. */}
            <div className={compact ? undefined : "origin-top-left scale-[calc(4.5/7)] md:scale-100"}>
              <RobotHead state={beat.mood} size={size} paused={!awake} {...COLORS} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Bubble({ beat, left, compact, onAnswer }: { beat: Beat; left: boolean; compact: boolean; onAnswer?: (approved: boolean) => void }) {
  const t = useTranslations("demos.pipo");
  // Ele ainda está a caminho: a fala espera.
  const late = beat.walks ? { transitionDelay: `${WALK * 0.75}ms` } : undefined;
  const text = compact ? "text-sm" : "text-[0.9375rem] md:text-base";

  if (beat.ask) {
    const choice = cn("inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 font-medium transition @max-xs:px-2.5", compact ? "h-8 text-[0.8125rem]" : "min-h-11 text-[0.9375rem]");
    const pressed = beat.ask === "tap";
    const answers = [
      { approved: false, name: t("decline"), className: cn("border hover:border-quiet", compact && "@max-[16rem]:hidden") },
      { approved: true, name: t("approve"), className: cn("bg-ink text-page", pressed && "scale-92 opacity-80") },
    ];
    return (
      <div role={onAnswer && "group"} aria-label={onAnswer && t("asking")} className={cn("pop-in rounded-2xl border bg-raised", compact ? "p-2.5" : "p-3 sm:p-3.5")}>
        <p className={cn("flex flex-wrap items-center gap-x-2 leading-tight", text)}>
          <span className="font-medium">{t("change.title")}</span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums text-soft">
            {t("change.before")}
            <ArrowRight aria-hidden className="size-3.5" />
            <span className="sr-only">{t("change.to")}</span>
            <span className="font-medium text-ok">{t("change.after")}</span>
          </span>
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {answers.map(({ approved, name, className }) => {
            const content = (
              <>
                {approved && <Check aria-hidden className="size-3.5 @max-xs:hidden" />}
                {name}
              </>
            );
            // No cartão da home é só a cena: quem clica abre a página.
            return onAnswer ? (
              <button key={name} type="button" onClick={() => onAnswer(approved)} className={cn(choice, className)}>
                {content}
              </button>
            ) : (
              <span key={name} className={cn(choice, className)}>
                {content}
              </span>
            );
          })}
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
