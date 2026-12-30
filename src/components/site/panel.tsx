"use client";

import { useEffect, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { closePanel, leavePanel, openPanel } from "@/lib/morph";
import { cn } from "@/lib/utils";

/** De onde a tela cresce: o `data-morph` do cartão na home. */
export type MorphName = "photo" | "contact" | "react-menu" | "experience" | "recibo" | "robots" | "github" | "tech" | "aim";

/** Toda página que não é a home: um cartão do tamanho da janela, por cima dela, que fecha no X ou no Esc. */
export function Panel({ name, label, full, className, children }: { name?: MorphName; label?: string; /** De ponta a ponta e sempre escuro: o jogo. */ full?: boolean; className?: string; children: ReactNode }) {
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

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.repeat || document.querySelector("dialog[open]")) return;
      const active = document.activeElement;
      // Escrevendo, o primeiro Esc só sai do campo.
      if (active instanceof HTMLElement && active.matches("textarea, input:not([type=radio], [type=checkbox], [type=range])")) return body.current?.focus({ preventScroll: true });
      closePanel(() => router.push("/", { scroll: false }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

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
        className={cn("rise pointer-events-auto absolute overflow-hidden", full ? "dark inset-0 bg-[#0b0d11] text-ink" : "inset-3 rounded-[2rem] border bg-raised sm:inset-7")}
      >
        <div className="flex h-full flex-col">
          <header className={cn("absolute z-2", full ? "right-3 top-2.5 sm:right-6" : "right-4 top-4 sm:right-6 sm:top-6")}>
            <Link href="/" onClick={onClose} aria-keyshortcuts="Escape" className={cn("icon-button", full ? "hover:bg-white/10" : "bg-page")}>
              <X aria-hidden className="size-5" />
              <span className="sr-only">{t("close")}</span>
            </Link>
          </header>
          <main ref={body} id="conteudo" aria-label={label} tabIndex={0} className={cn("panel-body min-h-0 flex-1 overflow-y-auto overscroll-contain", className)}>
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
