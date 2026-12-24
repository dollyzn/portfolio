"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Pause, Play } from "lucide-react";
import { motionFlag as motion } from "@/lib/flag";

/** Pausa as animações que não param sozinhas. Quem já pede movimento reduzido nem vê o botão: nada se mexe. */
export function MotionButton({ pause, play }: { pause: string; play: string }) {
  const on = useSyncExternalStore(motion.subscribe, motion.read, () => true);

  useEffect(() => {
    document.documentElement.dataset.motion = on ? "on" : "off";
  }, [on]);

  return (
    <button type="button" onClick={() => motion.write(!on)} className="icon-button text-soft motion-reduce:hidden">
      {on ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
      <span className="sr-only">{on ? pause : play}</span>
    </button>
  );
}
