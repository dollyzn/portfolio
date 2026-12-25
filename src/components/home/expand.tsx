import { Maximize2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** No hover do cartão, o ícone sai por cima e o de expandir chega por trás. */
export function SwapIcon({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative grid flex-none place-items-center overflow-hidden rounded-full transition-colors duration-300 *:col-start-1 *:row-start-1 *:size-4.5 *:transition-transform *:duration-500 *:ease-out-expo",
        className,
      )}
    >
      <Icon className="group-hover:-translate-y-9 group-hover:translate-x-9" />
      <Maximize2 className="-translate-x-9 translate-y-9 group-hover:translate-0" />
    </span>
  );
}

/** Nos cartões sem botão fixo, ele sobe no canto. */
export function Expand() {
  return (
    <span
      aria-hidden
      className="absolute right-3.5 top-3.5 grid size-9 translate-y-3 scale-75 place-items-center rounded-full bg-ink text-page opacity-0 transition duration-400 ease-out-expo group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100"
    >
      <Maximize2 className="size-4" />
    </span>
  );
}
