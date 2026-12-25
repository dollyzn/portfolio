"use client";

import { useEffect, useState } from "react";
import type { Engine } from "@/aim/engine";
import type { GunId, SkinId } from "@/aim/progress";

export type Shot = readonly [gun: GunId, skin: SkinId];
export const shotName = ([gun, skin]: Shot) => `${gun} ${skin}`;

/** Fotos das armas, tiradas aos poucos: duas por quadro, para o menu não travar. */
export function usePortraits(engine: Engine | null, shots: Shot[]) {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const names = shots.map(shotName).join();

  useEffect(() => {
    if (!engine) return;
    let id = 0;
    const missing = names.split(",").map((name) => name.split(" ") as unknown as Shot);
    const next = () => {
      const fresh: Record<string, string> = {};
      for (const shot of missing.splice(0, 2)) {
        const image = engine.portrait(...shot);
        if (image) fresh[shotName(shot)] = image;
      }
      setPhotos((before) => ({ ...before, ...fresh }));
      if (missing.length) id = requestAnimationFrame(next);
    };
    id = requestAnimationFrame(next);
    return () => cancelAnimationFrame(id);
  }, [engine, names]);

  return photos;
}
