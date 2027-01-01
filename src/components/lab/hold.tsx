import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Grip = { pressed: boolean; disabled?: boolean; className: string; onStart(): void; onEnd(): void; children: ReactNode };

/** Botão de segurar: dedo, cursor, Enter ou espaço. */
export function Hold({ pressed, disabled, className, onStart, onEnd, children }: Grip) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      className={cn("button touch-none select-none", className)}
      onPointerDown={({ currentTarget, pointerId, button }) => {
        if (button) return;
        currentTarget.setPointerCapture(pointerId);
        onStart();
      }}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        onStart();
      }}
      onKeyUp={(event) => {
        if (event.key === "Enter" || event.key === " ") onEnd();
      }}
    >
      {children}
    </button>
  );
}
