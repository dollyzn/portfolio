import type { Crosshair as Look } from "@/aim/progress";
import { cn } from "@/lib/utils";

export const CROSSHAIR_COLOR: Record<Look["color"], string> = {
  contraste: "#ffffff",
  branco: "#ffffff",
  verde: "#3dff7c",
  ciano: "#3df2ff",
  amarelo: "#ffe13d",
  rosa: "#ff5fd2",
};

/** A mira do jogo. Em "contraste", ela inverte a cor do que estiver atrás. */
export function Crosshair({ look: { shape, color, size }, className }: { look: Look; className?: string }) {
  const cross = shape === "cruz" || shape === "cruz-ponto";
  return (
    <svg
      aria-hidden
      viewBox="-16 -16 32 32"
      style={{ width: 32 * size, height: 32 * size, color: CROSSHAIR_COLOR[color] }}
      className={cn("pointer-events-none overflow-visible", color === "contraste" ? "mix-blend-difference" : "drop-shadow-[0_0_1px_#000]", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      {cross && <path d="M0-12v7M0 5v7M-12 0h7M5 0h7" />}
      {shape === "circulo" && <circle r="9" />}
      {shape !== "cruz" && <circle r={shape === "ponto" ? 2.6 : 1.5} fill="currentColor" stroke="none" />}
    </svg>
  );
}
