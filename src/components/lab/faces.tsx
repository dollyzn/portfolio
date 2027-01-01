"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Drum, Meh } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createDesk } from "@/lab/audio/desk";
import { createReading, NOTES, noteOf, rawOf, REST, type Pose } from "@/lab/faces/read";
import { mountStage, type Inks, type StageView } from "@/lab/faces/view";
import { createSinger, type Singer } from "@/lab/faces/voice";
import { openWatcher } from "@/lab/senses/watcher";

const INKS: Record<"light" | "dark", Inks> = {
  light: { ground: "#c8f05a", ring: "#a9d53b", lit: "#ff4f2e", skin: "#8350f2", deep: "#2c0f63", lip: "#ff5f7e", tongue: "#ff7d8f", rim: "#e6ffb0" },
  dark: { ground: "#1b0f33", ring: "#2f1d55", lit: "#c8f05a", skin: "#8350f2", deep: "#d9ff6b", lip: "#ff5f7e", tongue: "#ff7d8f", rim: "#a9e03c" },
};
/** A frase que ele faz calado enquanto ninguém mexe: nota, boca, sorriso e cabeça, uma por vez. */
const SHOW: readonly (readonly [note: number, mouth: number, wide: number, tilt: number])[] = [[3, 0, 0, 0], [3, 0.9, 0, 0], [4, 0.3, 0.7, 0], [6, 1, 0.3, 0.1], [6, 0.1, 0.5, 0.3], [5, 0.8, 0, 0.9], [2, 0.5, -0.9, 0.5], [0, 0.1, -0.8, 0], [1, 0.9, 0, -0.6], [3, 0.2, 0.9, 0]];
/** O rosto de quem saiu do quadro volta ao repouso depois disto, em ms. */
const AWAY = 700;

export default function FacesLab() {
  const t = useTranslations("lab.items.faces");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [base, setBase] = useState(true);
  const [learning, setLearning] = useState(false);
  const [missing, setMissing] = useState(false);
  const view = useRef<StageView | null>(null);
  const singer = useRef<Singer | null>(null);
  const reading = useRef(createReading());
  const live = useRef({ seen: null as Pose | null, at: 0, gaze: null as [number, number] | null, hand: { x: 0, y: 0, open: false, used: false }, keys: { tilt: 0, open: false }, note: 3, mouth: 0, time: 0 });

  const camera = useSense(
    (opening) =>
      openWatcher("grimace", opening, ([face], at) => {
        // Sem rosto por um tempo, ele avisa em vez de esperar calado.
        setMissing(!face && at - live.current.at > 1500);
        if (!face) return;
        const pose = reading.current.see(rawOf(face), at);
        if (pose) setLearning(false);
        // No espelho, quem anda para a direita vai para a direita.
        Object.assign(live.current, { seen: pose, at, gaze: [(0.5 - face[5].x) * 2.2, (face[5].y - 0.42) * 2] });
      }),
    {
      onStart() {
        reading.current.forget();
        live.current.at = performance.now();
        setLearning(true);
        void singer.current?.play();
      },
      onStop() {
        Object.assign(live.current, { seen: null, gaze: null });
        setLearning(false);
        setMissing(false);
      },
    },
  );
  const watching = useRef(false);
  useEffect(() => void (watching.current = camera.state === "on"), [camera.state]);

  const { engine, failed } = useEngine(host, (node) => {
    const desk = createDesk({ volume: 0.66, limitAt: -12, room: 1.1, wet: 0.3 });
    const voice = createSinger(desk);
    singer.current = voice;
    const stage = mountStage(node, {
      inks: INKS[tone],
      still,
      space: () => ({ top: 64, bottom: (document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? node.clientHeight) - node.getBoundingClientRect().top - 8 }),
      frame(seconds) {
        const now = live.current;
        now.time += seconds;
        let pose: Pose = REST;
        if (watching.current) {
          if (now.seen && performance.now() - now.at < AWAY) pose = now.seen;
          now.note = noteOf(pose.brow, now.note);
        } else if (now.hand.used) {
          const open = now.hand.open || now.keys.open;
          // A boca leva um instante para abrir: é esse caminho que faz o som falar.
          now.mouth += ((open ? 1 : 0) - now.mouth) * (1 - Math.exp(-seconds * (open ? 11 : 16)));
          const brow = -now.hand.y;
          const lean = Math.sign(now.hand.x) * Math.max(0, (Math.abs(now.hand.x) - 0.3) / 0.7);
          pose = { mouth: now.mouth < 0.02 ? 0 : now.mouth, wide: brow * 0.55, brow, tilt: now.keys.tilt || lean, lids: [0, 0] };
          now.note = noteOf(brow, now.note);
        } else if (!still) {
          const [note, mouth, wide, tilt] = SHOW[Math.floor(now.time / 0.55) % SHOW.length];
          pose = { mouth, wide, brow: (note / (NOTES.length - 1)) * 2 - 1, tilt, lids: [0, 0] };
          now.note = note;
        } else pose = { ...REST, mouth: 0.6 };
        voice.sing(pose, now.note);
        node.dataset.note = String(now.note);
        node.dataset.singing = String(voice.singing);
        node.dataset.tilt = pose.tilt > 0.05 ? "right" : pose.tilt < -0.05 ? "left" : "";
        return { pose, note: now.note, loud: voice.on ? voice.singing : pose.mouth > 0.2, beat: voice.on ? voice.beat : null, gaze: now.gaze ?? (now.hand.used ? [now.hand.x * 0.8, now.hand.y * 0.6] : null) };
      },
    });
    view.current = stage;
    return {
      paint: stage.paint,
      stop() {
        singer.current = view.current = null;
        stage.stop();
        voice.stop();
        desk.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(INKS[tone]), [engine, tone]);

  const point = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    const spot = view.current?.spot(event.clientX - box.left, event.clientY - box.top);
    if (spot) Object.assign(live.current.hand, { x: spot[0], y: spot[1] });
  };
  const open = (down: boolean) => {
    Object.assign(live.current.hand, { open: down });
    if (!down) return;
    live.current.hand.used = true;
    void singer.current?.play();
  };
  const onKey = useEffectEvent((event: KeyboardEvent, down: boolean) => {
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("button, a, input")) return;
    const { hand, keys } = live.current;
    if (event.code === "Space") {
      event.preventDefault();
      if (event.repeat) return;
      keys.open = down;
      if (down) {
        hand.used = true;
        void singer.current?.play();
      }
      return;
    }
    const [side, step] = [{ ArrowLeft: -1, ArrowRight: 1 }[event.key], { ArrowUp: -1, ArrowDown: 1 }[event.key]];
    if (side === undefined && step === undefined) return;
    event.preventDefault();
    hand.used = true;
    if (side !== undefined) keys.tilt = down ? side * 0.85 : 0;
    if (step !== undefined && down) hand.y = Math.max(-1, Math.min(1, -((live.current.note - step) / (NOTES.length - 1)) * 2 + 1));
  });
  useEffect(() => {
    const [down, up] = [(event: KeyboardEvent) => onKey(event, true), (event: KeyboardEvent) => onKey(event, false)];
    const blur = () => Object.assign(live.current.keys, { open: false, tilt: 0 });
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", blur);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", blur);
    };
  }, []);

  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        className="lab-stage cursor-pointer"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          point(event);
          open(true);
        }}
        onPointerMove={point}
        onPointerUp={() => open(false)}
        onPointerCancel={() => open(false)}
      />
      {failed && <Failed />}
      <Controls>
        {(learning || missing) && (
          <p role="status" className="rounded-full bg-raised px-4 py-2.5 text-[0.9375rem]">
            {t(missing ? "missing" : "learning")}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={base}
            onClick={() => {
              setBase(!base);
              if (singer.current) singer.current.base = !base;
            }}
            className="button button-quiet text-[0.9375rem]"
          >
            <Drum aria-hidden className="size-4.5" />
            {t(base ? "baseOn" : "baseOff")}
          </button>
          {camera.state === "on" && (
            <button
              type="button"
              onClick={() => {
                reading.current.forget();
                setLearning(true);
              }}
              className="button button-quiet text-[0.9375rem]"
            >
              <Meh aria-hidden className="size-4.5" />
              {t("again")}
            </button>
          )}
        </div>
        <SenseCard id="camera" sense={camera} why={t("why")} privacy={t("privacy")} without={t("without")} />
      </Controls>
    </>
  );
}
