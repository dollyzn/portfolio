"use client";

import { useEffect, useRef } from "react";
import type { Engine } from "@/aim/engine";
import type { HeldId, SkinId } from "@/aim/progress";

/** A foto da arma com a skin, tirada na hora pelo motor do jogo. */
export function Portrait({ engine, gun, skin, className }: { engine: Engine | null; gun: HeldId; skin: SkinId; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(
    () =>
      engine?.portrait(gun, skin, (photo) => {
        const element = canvas.current;
        if (!element) return;
        element.width = photo.width;
        element.height = photo.height;
        element.getContext("2d")?.drawImage(photo, 0, 0);
      }),
    [engine, gun, skin],
  );

  return <canvas ref={canvas} aria-hidden className={className} />;
}
