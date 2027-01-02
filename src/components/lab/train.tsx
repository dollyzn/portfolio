"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { CloudRain, Gauge, PanelTopOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { useAwakeScreen } from "@/components/lab/use-awake-screen";
import { useEngine } from "@/components/lab/use-engine";
import { useStill, useTone } from "@/components/lab/use-tone";
import { Xray } from "@/components/lab/xray";
import { createRoute, type Place } from "@/lab/train/route";
import type { Ride } from "@/lab/train/score";
import { createCarriage, type Carriage } from "@/lab/train/sound";
import { drawScore, LANES } from "@/lab/train/xray";
import { mountWindow, type Hour, type TrainWindow } from "@/lab/train/view";

const HOURS: Record<"light" | "dark", Hour> = {
  light: { high: "#39407f", low: "#f2a387", glow: "#ffd2a0", ink: "#1b1638", fog: "#b98aa6", soil: "#4d3f63", lamp: "#ffcf7d", cool: "#d8ecff", wallHigh: "#c98b56", wallLow: "#8f5230", metal: "#e9cf9d", cloth: "#1f6f78", dawn: 1 },
  dark: { high: "#050a20", low: "#1c3566", glow: "#2f5a8c", ink: "#03050d", fog: "#22406e", soil: "#16233d", lamp: "#ffb95e", cool: "#bfe0ff", wallHigh: "#4a2a1c", wallLow: "#24130e", metal: "#b08a55", cloth: "#8e2430", dawn: 0 },
};
const START: Ride = { speed: 0.55, rain: 0.28, open: 0.3 };
/** Menos que isto é um toque, e não um arrasto, em pixels. */
const TAP = 8;
const DIALS = [["speed", Gauge], ["rain", CloudRain], ["open", PanelTopOpen]] as const;

export default function TrainLab() {
  const t = useTranslations("lab.items.train");
  const label = useId();
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [ride, setRide] = useState(START);
  const live = useRef(START);
  const [place, setPlace] = useState<Place>("fields");
  const [playing, setPlaying] = useState(false);
  const train = useRef<Carriage | null>(null);
  const pane = useRef<TrainWindow | null>(null);
  const press = useRef({ id: -1, y: 0, from: 0, moved: false });

  const change = (part: Partial<Ride>) => {
    live.current = { ...live.current, ...part };
    setRide(live.current);
  };
  const go = () => {
    train.current?.wake();
    if (train.current?.playing) setPlaying(true);
  };
  const { engine, failed } = useEngine(host, (node) => {
    const seed = Math.floor(Math.random() * 1e6);
    const route = createRoute(seed);
    const sound = createCarriage(route, seed, () => live.current, { onPlace: setPlace });
    train.current = sound;
    // Quem veio da galeria já clicou no site, e o trem parte sozinho.
    void sound.ready.then(() => train.current === sound && navigator.userActivation?.hasBeenActive && go());
    const made = mountWindow(node, {
      hour: HOURS[tone],
      still,
      seed,
      route,
      ride: () => live.current,
      heard: sound.look,
      foot: () => (document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? node.clientHeight) - node.getBoundingClientRect().top,
    });
    pane.current = made;
    return {
      paint: made.paint,
      stop() {
        train.current = pane.current = null;
        made.stop();
        sound.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(HOURS[tone]), [engine, tone]);
  useAwakeScreen(playing);

  const onUse = useEffectEvent(go);
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("button, a, input")) return;
    if (event.code !== "Space" || event.repeat) return;
    event.preventDefault();
    train.current?.horn();
  });
  useEffect(() => {
    const [use, key] = [() => onUse(), (event: KeyboardEvent) => (onUse(), onKey(event))];
    addEventListener("click", use);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("click", use);
      removeEventListener("keydown", key);
    };
  }, []);

  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-riding={playing}
        className="lab-stage cursor-ns-resize"
        onPointerDown={(event) => {
          const now = press.current;
          if (now.id >= 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          Object.assign(now, { id: event.pointerId, y: event.clientY, from: live.current.open, moved: false });
        }}
        onPointerMove={(event) => {
          const now = press.current;
          if (event.pointerId !== now.id || !pane.current) return;
          const by = event.clientY - now.y;
          if (!now.moved && Math.abs(by) < TAP) return;
          now.moved = true;
          // A folha desce junto com o dedo, e a janela abre.
          change({ open: Math.min(1, Math.max(0, now.from + by / pane.current.span.tall)) });
        }}
        onPointerUp={(event) => {
          const now = press.current;
          if (event.pointerId !== now.id) return;
          now.id = -1;
          go();
          if (!now.moved && playing) train.current?.horn();
        }}
        onPointerCancel={() => void (press.current.id = -1)}
      />
      {failed && <Failed />}
      <Xray
        caption={t(playing ? "xray.caption" : "xray.wait")}
        draw={(pen) => {
          const score = train.current?.score();
          drawScore(pen, { now: 0, marks: [], bar: null, ...score, names: Object.fromEntries(LANES.map((lane) => [lane, t(`xray.${lane}`)])) as Record<(typeof LANES)[number], string>, words: { now: t("xray.now"), next: t("xray.next") } });
        }}
      />
      <Controls>
        <p role="status" className="sr-only">
          {t(`places.${place}`)}
        </p>
        {!playing && (
          <button type="button" onClick={go} className="button button-primary">
            {t("leave")}
          </button>
        )}
        <div className="lab-train-dials">
          {DIALS.map(([name, Icon]) => (
            <label key={name} htmlFor={`${label}-${name}`}>
              <Icon aria-hidden className="size-4.5 shrink-0" />
              <span>{t(name)}</span>
              <input id={`${label}-${name}`} type="range" min={0} max={100} value={Math.round(ride[name] * 100)} onChange={({ target }) => change({ [name]: Number(target.value) / 100 })} className="accent-(--accent)" />
            </label>
          ))}
        </div>
      </Controls>
    </>
  );
}
