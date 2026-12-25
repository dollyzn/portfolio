import type { ComponentProps, CSSProperties } from "react";
import { cn } from "@/lib/utils";

type Props = Omit<ComponentProps<"input">, "type" | "value" | "min" | "max" | "onChange"> & { value: number; min: number; max: number; onChange(next: number): void };

/** Um `range` de verdade, com a parte já percorrida pintada. */
export function Slider({ value, min, max, onChange, className, ...props }: Props) {
  return (
    <input
      type="range"
      {...props}
      value={value}
      min={min}
      max={max}
      onChange={(event) => onChange(Number(event.target.value))}
      style={{ "--fill": (value - min) / (max - min) } as CSSProperties}
      className={cn("slider", className)}
    />
  );
}
