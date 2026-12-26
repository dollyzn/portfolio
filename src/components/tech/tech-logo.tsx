import { cn } from "@/lib/utils";
import { TECHS, type TechId } from "./logos";

/** O logo na cor da marca. A cor muda com o tema para não sumir no fundo. */
export function TechLogo({ id, className }: { id: TechId; className?: string }) {
  const { d, color, box = "0 0 24 24" }: { d: string; color: readonly [string, string] | null; box?: string } = TECHS[id];
  return (
    <svg
      viewBox={box}
      aria-hidden
      className={cn("fill-[light-dark(var(--light),var(--dark))]", className)}
      style={{ "--light": color?.[0] ?? "#141416", "--dark": color?.[1] ?? "#f2f2ef" } as React.CSSProperties}
    >
      <path d={d} />
    </svg>
  );
}
