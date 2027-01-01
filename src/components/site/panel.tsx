"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { closePanel, leavePanel, openPanel, rouseHome } from "@/lib/morph";
import type { AppPath } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/** De onde a tela cresce: o `data-morph` do cartão na home. */
export type MorphName = "photo" | "contact" | "react-menu" | "experience" | "recibo" | "robots" | "github" | "tech" | "aim" | "lab";

/** Toda página que não é a home: um cartão do tamanho da janela, por cima dela, que fecha no X ou no Esc. */
export function Panel({ name, label, full, up, skin, className, children }: { name?: MorphName; label?: string; /** De ponta a ponta. O jogo é sempre escuro; `themed` segue o tema do site. */ full?: boolean | "themed"; /** Uma tela dentro de outra: em vez de fechar, volta para ela. */ up?: { href: AppPath; label: string }; /** Cores próprias, para a tela inteira. */ skin?: string; className?: string; children: ReactNode }) {
  const t = useTranslations("nav");
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const node = panel.current!;
    openPanel(node, name);
    return () => leavePanel(node);
  }, [name]);

  useEffect(() => {
    // A rolagem fica aqui dentro, então o foco vem junto: as setas e o leitor de tela já começam na tela nova.
    const active = document.activeElement;
    if (!active || active === document.body || active.closest("[data-home]")) body.current?.focus({ preventScroll: true });
  }, []);

  const upHref = up?.href;
  const leave = useEffectEvent(() => {
    if (upHref) router.push(upHref, { scroll: false });
    else closePanel(() => router.push("/", { scroll: false }));
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.repeat || document.querySelector("dialog[open]")) return;
      const active = document.activeElement;
      // Escrevendo, o primeiro Esc só sai do campo.
      if (active instanceof HTMLElement && active.matches("textarea, input:not([type=radio], [type=checkbox], [type=range])")) return body.current?.focus({ preventScroll: true });
      leave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onClose = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    closePanel(() => router.push("/", { scroll: false }));
  };

  return (
    <div className="pointer-events-none fixed inset-x-(--bar,0px) inset-y-0 z-40 overflow-clip">
      <div
        ref={panel}
        data-panel
        data-full={full || undefined}
        className={cn("rise pointer-events-auto absolute overflow-hidden", full ? cn("inset-0", full === "themed" ? "bg-page text-ink" : "dark bg-[#0b0d11] text-ink") : "inset-3 rounded-[2rem] border bg-raised sm:inset-7", skin)}
      >
        <div className="flex h-full flex-col">
          {up ? (
            <header className="absolute left-2 top-2 z-3 sm:left-4 sm:top-4">
              <Link href={up.href} aria-keyshortcuts="Escape" className="flex min-h-11 items-center gap-2 rounded-full px-3 text-[0.9375rem] transition-colors hover:bg-ink/10">
                <ArrowLeft aria-hidden className="size-4.5" />
                {up.label}
              </Link>
            </header>
          ) : (
            <header className={cn("absolute z-2", full ? "right-3 top-2.5 sm:right-6" : "right-4 top-4 sm:right-6 sm:top-6")}>
              <Link href="/" onClick={onClose} onPointerEnter={rouseHome} onPointerDown={rouseHome} onFocus={rouseHome} aria-keyshortcuts="Escape" className={cn("icon-button", full ? "hover:bg-white/10" : "bg-page")}>
                <X aria-hidden className="size-5" />
                <span className="sr-only">{t("close")}</span>
              </Link>
            </header>
          )}
          <main ref={body} id="conteudo" aria-label={label} tabIndex={0} className={cn("panel-body min-h-0 flex-1 overflow-y-auto overscroll-contain", className)}>
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
