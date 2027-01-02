"use client";

import { useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import { diagnosing } from "@/lab/audio/vitals";
import type { ExperimentId } from "@/lab/experiments";

function Loading() {
  const t = useTranslations("lab");
  return (
    <div className="absolute inset-0 grid place-items-center">
      {/* A cor da página é da cena, e nem sempre combina com a do texto: ele traz a própria. */}
      <p role="status" className="rounded-full bg-raised px-5 py-2.5 text-ink">
        {t("opening")}
      </p>
    </div>
  );
}

/** O código de cada um só desce quando a página dele abre. */
const STAGES: Record<ExperimentId, ComponentType> = {
  window: dynamic(() => import("./window"), { ssr: false, loading: Loading }),
  conductor: dynamic(() => import("./conductor"), { ssr: false, loading: Loading }),
  colour: dynamic(() => import("./colour"), { ssr: false, loading: Loading }),
  liquid: dynamic(() => import("./liquid"), { ssr: false, loading: Loading }),
  breath: dynamic(() => import("./breath"), { ssr: false, loading: Loading }),
  antipode: dynamic(() => import("./antipode"), { ssr: false, loading: Loading }),
  pond: dynamic(() => import("./pond"), { ssr: false, loading: Loading }),
  typing: dynamic(() => import("./typing"), { ssr: false, loading: Loading }),
  blink: dynamic(() => import("./blink"), { ssr: false, loading: Loading }),
  slit: dynamic(() => import("./slit"), { ssr: false, loading: Loading }),
  shadows: dynamic(() => import("./shadows"), { ssr: false, loading: Loading }),
  band: dynamic(() => import("./band"), { ssr: false, loading: Loading }),
  whistle: dynamic(() => import("./whistle"), { ssr: false, loading: Loading }),
  safe: dynamic(() => import("./safe"), { ssr: false, loading: Loading }),
  sky: dynamic(() => import("./sky"), { ssr: false, loading: Loading }),
  letters: dynamic(() => import("./letters"), { ssr: false, loading: Loading }),
  floor: dynamic(() => import("./floor"), { ssr: false, loading: Loading }),
  reply: dynamic(() => import("./reply"), { ssr: false, loading: Loading }),
  booth: dynamic(() => import("./booth"), { ssr: false, loading: Loading }),
  body: dynamic(() => import("./body"), { ssr: false, loading: Loading }),
  oneline: dynamic(() => import("./oneline"), { ssr: false, loading: Loading }),
  torch: dynamic(() => import("./torch"), { ssr: false, loading: Loading }),
  duet: dynamic(() => import("./duet"), { ssr: false, loading: Loading }),
  faces: dynamic(() => import("./faces"), { ssr: false, loading: Loading }),
  glass: dynamic(() => import("./glass"), { ssr: false, loading: Loading }),
  domino: dynamic(() => import("./domino"), { ssr: false, loading: Loading }),
  quiet: dynamic(() => import("./quiet"), { ssr: false, loading: Loading }),
  fold: dynamic(() => import("./fold"), { ssr: false, loading: Loading }),
  cans: dynamic(() => import("./cans"), { ssr: false, loading: Loading }),
  train: dynamic(() => import("./train"), { ssr: false, loading: Loading }),
  fireflies: dynamic(() => import("./fireflies"), { ssr: false, loading: Loading }),
  vinyl: dynamic(() => import("./vinyl"), { ssr: false, loading: Loading }),
  living: dynamic(() => import("./living"), { ssr: false, loading: Loading }),
  pong: dynamic(() => import("./pong"), { ssr: false, loading: Loading }),
  paper: dynamic(() => import("./paper"), { ssr: false, loading: Loading }),
  table: dynamic(() => import("./table"), { ssr: false, loading: Loading }),
  beacon: dynamic(() => import("./beacon"), { ssr: false, loading: Loading }),
  fire: dynamic(() => import("./fire"), { ssr: false, loading: Loading }),
  call: dynamic(() => import("./call"), { ssr: false, loading: Loading }),
  pane: dynamic(() => import("./pane"), { ssr: false, loading: Loading }),
  crickets: dynamic(() => import("./crickets"), { ssr: false, loading: Loading }),
  kintsugi: dynamic(() => import("./kintsugi"), { ssr: false, loading: Loading }),
};

const Vitals = dynamic(() => import("./vitals"), { ssr: false });
const never = () => () => {};

export function Experiment({ id }: { id: ExperimentId }) {
  const Stage = STAGES[id];
  const watched = useSyncExternalStore(never, diagnosing, () => false);
  return (
    <>
      <Stage />
      {watched && <Vitals />}
    </>
  );
}

/** Os botões do experimento, no lugar deles no rodapé, ao lado do título que já veio do servidor. */
export function Controls({ children }: { children: ReactNode }) {
  const slot = useSyncExternalStore(never, () => document.getElementById("lab-controls"), () => null);
  return slot && createPortal(children, slot);
}
