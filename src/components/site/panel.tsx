"use client";

import { useEffect, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { closePanel, leavePanel, openPanel } from "@/lib/morph";
import { cn } from "@/lib/utils";

/** De onde a tela cresce: o `data-morph` do cartão na home. */
export type MorphName = "photo" | "contact" | "react-menu" | "experience" | "recibo" | "tech" | "aim";

/** Toda página que não é a home: um cartão do tamanho da janela, por cima dela, que fecha no X ou no Esc. */
export function Panel({ name, label, className, children }: { name?: MorphName; label?: string; className?: string; children: ReactNode }) {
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
    <div className="pointer-events-none fixed inset-0 z-40 overflow-clip">
      <div ref={panel} data-panel className="rise pointer-events-auto absolute inset-3 overflow-hidden rounded-[2rem] border bg-raised sm:inset-7">
        <div className="flex h-full flex-col">
          <header className="absolute right-4 top-4 z-2 sm:right-6 sm:top-6">
            <Link href="/" onClick={onClose} aria-keyshortcuts="Escape" className="icon-button bg-page">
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
