import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Abre e fecha empurrando o resto aos poucos (`.reveal` em globals.css), em vez de aparecer de uma vez. */
export function Reveal({ open, className, children }: { open: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={cn("reveal", className)} data-open={open || undefined}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
