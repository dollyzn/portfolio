"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight, Lock, Rotate3d, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { GUN_IDS, RARITY, skinOf, type GunId, type SkinId } from "@/aim/progress";
import type { Showcase } from "@/aim/showcase";
import { readProgress, updateProgress, useProgress } from "@/aim/store";
import { TONE, useRecord, useSkins } from "@/components/aim/collection";
import { Link } from "@/i18n/navigation";
import { renew } from "@/lib/renew";
import { cn } from "@/lib/utils";

// O Three.js só é baixado por quem chega perto do botão.
const load = () => import("@/aim/showcase");

/** No cartão do treino de mira: a arma sai dele, vem ao centro da tela e volta. */
export function InspectGun() {
  const t = useTranslations("aim");
  const title = useId();
  const progress = useProgress();
  const { all: skins } = useSkins();
  const record = useRecord();
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const stage = useRef<Showcase | null>(null);
  const [state, setState] = useState<"closed" | "loading" | "open" | "leaving" | "failed">("closed");
  const [gun, setGun] = useState<GunId>("pistol");
  const [skin, setSkin] = useState<SkinId>("grafite");

  useEffect(
    () => () => {
      stage.current?.dispose();
      stage.current = null;
    },
    [],
  );

  const wear = (nextGun: GunId, nextSkin: SkinId) => {
    const { guns, open } = readProgress();
    setGun(nextGun);
    setSkin(nextSkin);
    stage.current?.wear(nextGun, nextSkin, !guns.includes(nextGun) || !open.includes(nextSkin));
  };

  const open = async () => {
    const box = dialog.current;
    if (!box || box.open) return;
    const saved = readProgress();
    setState("loading");
    wear(saved.gun, skinOf(saved, saved.gun));
    box.showModal();
    // O foco começa na janela, não em um botão qualquer.
    box.focus();
    try {
      const { mountShowcase } = await load();
      // Fechou enquanto baixava.
      if (!box.open || !host.current || !spot.current || !button.current) return;
      if (stage.current?.lost()) {
        stage.current.dispose();
        stage.current = null;
      }
      stage.current ??= mountShowcase(host.current, spot.current);
      Object.assign(host.current, { showcase: stage.current });
      wear(saved.gun, skinOf(saved, saved.gun));
      stage.current.enter(button.current.closest("article") ?? button.current);
      setState("open");
    } catch (error) {
      await renew(error);
      setState("failed");
    }
  };

  const close = () => {
    if (state !== "open") return dialog.current?.close();
    setState("leaving");
    stage.current?.leave(() => dialog.current?.close());
  };

  const step = (by: number) => wear(gun, skins[(skins.indexOf(skin) + by + skins.length) % skins.length]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "f" || key === "y") stage.current?.inspect();
    else if (key === "arrowleft") step(-1);
    else if (key === "arrowright") step(1);
    else return;
    event.preventDefault();
  };

  const armed = progress.guns.includes(gun);
  const dressed = progress.open.includes(skin);
  const free = armed && dressed;
  const best = record(gun);
  const up = state !== "closed" && state !== "leaving";
  const panel = cn("transition-[opacity,translate] ease-out-expo", up ? "opacity-100 delay-500 duration-600" : "translate-y-3.5 opacity-0 duration-200");

  return (
    <>
      <button
        ref={button}
        type="button"
        title={t("showcase.open")}
        onPointerEnter={() => void load().catch(() => {})}
        onFocus={() => void load().catch(() => {})}
        onClick={() => void open()}
        className="absolute bottom-3.5 right-15.5 z-2 grid size-10 place-items-center rounded-full bg-raised transition-colors duration-300 before:absolute before:-inset-0.5 hover:bg-ink hover:text-page"
      >
        <Rotate3d aria-hidden className="size-4.5" />
        <span className="sr-only">{t("showcase.open")}</span>
      </button>

      <dialog
        ref={dialog}
        tabIndex={-1}
        data-up={up || undefined}
        aria-labelledby={title}
        onKeyDown={onKeyDown}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClose={() => {
          stage.current?.stop();
          setState("closed");
        }}
        style={{ "--tone": TONE[RARITY[skin]] } as React.CSSProperties}
        className="showcase dark fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden bg-transparent text-ink outline-none"
      >
        <div aria-hidden className={cn("showcase-veil absolute inset-0 transition-opacity duration-450", up ? "opacity-100" : "opacity-0")} />
        <div ref={host} role="img" aria-label={t("showcase.stage")} className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing" />
        <div className="pointer-events-none relative flex h-full flex-col [@media(height<30rem)]:flex-row">
          <div ref={spot} className="min-h-0 min-w-0 flex-1">
            <p role="status" className={cn("px-18 pt-6 text-center text-sm text-soft", panel)}>
              {state === "failed" ? t("failed") : t("spin")}
            </p>
          </div>
          <div className={cn("flex flex-none flex-col items-center gap-4 px-4 pb-7 *:pointer-events-auto [@media(height<30rem)]:w-1/2 [@media(height<30rem)]:justify-center [@media(height<30rem)]:gap-2.5 [@media(height<30rem)]:pb-3 [@media(height<30rem)]:pt-10", panel)}>
            <div className="flex w-full max-w-136 items-center justify-between gap-4 text-center">
              <button type="button" onClick={() => step(-1)} className="icon-button bg-surface hover:bg-ink hover:text-page">
                <ChevronLeft aria-hidden className="size-4.5" />
                <span className="sr-only">{t("showcase.previous")}</span>
              </button>
              <div aria-live="polite" className="min-w-0 flex-1 text-[0.9375rem] text-soft">
                <p className="text-sm font-medium text-(--tone)">{t(`rarity.${RARITY[skin]}`)}</p>
                <h2 id={title} className="mb-1.5 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                  {t(`skin.${skin}.name`)}
                </h2>
                <p className="text-balance">
                  {!free && <Lock aria-hidden className="mr-1.5 inline size-3.5 align-[-0.1em]" />}
                  {!free && <span className="sr-only">{t("locked")}: </span>}
                  {!dressed ? t(`skin.${skin}.how`) : !armed ? t(`guns.${gun}.how`) : best ? t("showcase.record", { value: best }) : t("showcase.noRecord")}
                </p>
                <p className="tabular-nums">{t("showcase.place", { gun: t(`guns.${gun}.name`), at: skins.indexOf(skin) + 1, total: skins.length })}</p>
              </div>
              <button type="button" onClick={() => step(1)} className="icon-button bg-surface hover:bg-ink hover:text-page">
                <ChevronRight aria-hidden className="size-4.5" />
                <span className="sr-only">{t("showcase.next")}</span>
              </button>
            </div>
            <div role="group" aria-label={t("weapon")} className="flex flex-wrap justify-center gap-1 rounded-3xl border bg-raised p-1">
              {GUN_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={id === gun}
                  onClick={() => id !== gun && wear(id, skin)}
                  className="min-h-11 rounded-full px-2.5 text-sm text-soft transition-colors hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink sm:px-4 sm:text-[0.9375rem] [@media(height<30rem)]:px-2.5 [@media(height<30rem)]:text-sm"
                >
                  {t(`guns.${id}.name`)}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-2.5">
              <Link
                href="/mira"
                onClick={(event) => {
                  if (free) updateProgress((before) => ({ ...before, gun, outfit: { ...before.outfit, [gun]: skin } }));
                  // Abrindo em outra aba, a vitrine continua aqui.
                  if (!event.metaKey && !event.ctrlKey && !event.shiftKey) dialog.current?.close();
                }}
                className="button button-primary"
              >
                {free ? t("showcase.play") : t("showcase.unlock")}
              </Link>
              <button type="button" onClick={() => stage.current?.inspect()} className="button button-quiet">
                {t("inspect")}
                <kbd aria-hidden className="rounded border px-1.5 font-sans text-xs text-soft pointer-coarse:hidden">F</kbd>
              </button>
            </div>
          </div>
        </div>
        <button type="button" onClick={close} className={cn("icon-button absolute! right-4 top-4 bg-surface hover:bg-ink hover:text-page", panel)}>
          <X aria-hidden className="size-4.5" />
          <span className="sr-only">{t("showcase.close")}</span>
        </button>
      </dialog>
    </>
  );
}
