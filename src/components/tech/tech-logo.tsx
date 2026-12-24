import { cn } from "@/lib/utils";
import { TECHS, type TechId } from "./logos";

/** O logo na cor da marca. A cor muda com o tema para não sumir no fundo. */
export function TechLogo({ id, className }: { id: TechId; className?: string }) {
  const { d, color } = TECHS[id];
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn("fill-[light-dark(var(--light),var(--dark))]", className)}
      style={{ "--light": color?.[0] ?? "#141416", "--dark": color?.[1] ?? "#f2f2ef" } as React.CSSProperties}
    >
      <path d={d} />
    </svg>
  );
}
