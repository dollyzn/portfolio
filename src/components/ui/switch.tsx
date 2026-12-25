import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Props = { checked: boolean; onChange(next: boolean): void; children: ReactNode; className?: string };

/** Liga e desliga na hora. Por baixo é um checkbox: teclado, formulário e leitor de tela já funcionam. */
export function Switch({ checked, onChange, children, className }: Props) {
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-center gap-2.5", className)}>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="switch" />
      {children}
    </label>
  );
}
