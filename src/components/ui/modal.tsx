"use client";

import { useEffect, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { goWide } from "@/lib/wide";

/**
 * `<dialog>` nativo: foco, Esc, fundo inerte e volta do foco são do navegador.
 * Só o clique fora precisa de ajuda onde `closedby` ainda não existe (Safari).
 */
export function Modal({
  ref,
  id,
  labelledBy,
  className,
  onClose,
  children,
}: {
  ref: RefObject<HTMLDialogElement | null>;
  id?: string;
  labelledBy: string;
  className?: string;
  onClose?: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.setAttribute("closedby", "any");
    if ("closedBy" in HTMLDialogElement.prototype) return;
    const outside = (event: PointerEvent) => {
      const box = dialog.getBoundingClientRect();
      return (
        event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom
      );
    };
    let pressedOutside = false;
    const down = (event: PointerEvent) => {
      pressedOutside = outside(event);
    };
    const up = (event: PointerEvent) => {
      if (pressedOutside && outside(event)) dialog.close();
    };
    dialog.addEventListener("pointerdown", down);
    dialog.addEventListener("pointerup", up);
    return () => {
      dialog.removeEventListener("pointerdown", down);
      dialog.removeEventListener("pointerup", up);
    };
  }, [ref]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    let giveBack = () => {};
    const watch = new MutationObserver(async () => {
      if (dialog.open) {
        giveBack();
        giveBack = goWide();
        return;
      }
      // Só devolve depois de a janela sair da tela.
      await Promise.allSettled(dialog.getAnimations().map((move) => move.finished));
      if (!dialog.open) giveBack();
    });
    watch.observe(dialog, { attributeFilter: ["open"] });
    return () => {
      watch.disconnect();
      giveBack();
    };
  }, [ref]);

  return (
    <dialog
      ref={ref}
      id={id}
      aria-labelledby={labelledBy}
      onClose={onClose}
      className={cn("m-auto rounded-3xl border bg-raised p-0 text-ink shadow-2xl", className)}
    >
      {children}
    </dialog>
  );
}
