"use client";

import { useEffect } from "react";
import type { ExperimentId } from "@/lab/experiments";
import { place } from "@/lab/place";
import { trailStore } from "@/lab/trail";

/** Anota, só neste navegador, que o experimento foi aberto e, no primeiro toque ou tecla, que foi usado. */
export function Trace({ id }: { id: ExperimentId }) {
  useEffect(() => {
    trailStore.mark(id, 1);
    place.leave(id);
    const use = ({ target }: Event) => {
      if (target instanceof Element && target.closest("main") && !target.closest("a")) trailStore.mark(id, 2);
    };
    addEventListener("pointerup", use);
    addEventListener("keyup", use);
    return () => {
      removeEventListener("pointerup", use);
      removeEventListener("keyup", use);
    };
  }, [id]);
  return null;
}
