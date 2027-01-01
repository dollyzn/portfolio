"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { LoaderCircle, Moon, Piano, WandSparkles } from "lucide-react";
import { Unbounded } from "next/font/google";
import { useFormatter, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { useEngine } from "@/components/lab/use-engine";
import { useMidi } from "@/components/lab/use-midi";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createDesk } from "@/lab/audio/desk";
import { loadPiano, PIANO_CREDIT } from "@/lab/audio/piano";
import { createHouse, type HouseBand } from "@/lab/floor/house";
import { mountFloor, type FloorView, type Frame, type Paint } from "@/lab/floor/scene";
import { hasBlack, houseOf, KEYS, kindNotes, laneOf, plainNotes, sceneAt, turnAt, type Tap } from "@/lab/floor/song";
import { keyAt, KEY, MOST, show } from "@/lab/floor/view";
import { cn } from "@/lib/utils";

const wide = Unbounded({ subsets: ["latin"], weight: "600", preload: false });

const PAINT: Record<"light" | "dark", Paint> = {
  light: { wall: "#c9c3b4", wood: "#a8663a", lamp: "#ffc478", sky: "#5d83a8", moon: "#fff7e2", haze: "#d8321f", light: "#ff8a5c", crowd: "#3b0610", ivory: "#fff8ea", gap: "#2b1418" },
  dark: { wall: "#7f8a94", wood: "#7a452a", lamp: "#ffab54", sky: "#1b3552", moon: "#fff1d0", haze: "#4a0a0c", light: "#ff4a26", crowd: "#0a0204", ivory: "#fff3dc", gap: "#120709" },
};
/** As teclas do computador, na posição delas e não na letra: serve em qualquer idioma. */
const WHITE = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote"];
const BLACK = ["KeyW", "KeyE", "", "KeyT", "KeyY", "KeyU", "", "KeyO", "KeyP"];
const NAMES = ["A", "S", "D", "F", "G", "H", "J", "K", "L"];

/** Com quantas notas a frase vale, quanto silêncio a encerra e até onde ela vai, em segundos. */
const FEW = 4;
const REST = 1.5;
const LONG = 9;
const FULL = 28;
/** O que se lê em cima quando cada parte entra. */
type Part = "kick" | "hat" | "bass" | "clap" | "rise" | "drop";
const partAt = (bar: number): Part | null => {
  if (bar < 1) return null;
  if (bar < 2) return "kick";
  if (bar < 4) return "hat";
  if (bar < 6) return "bass";
  if (bar < 10) return "clap";
  return sceneAt(Math.floor(bar)).rise > 0 && bar < 12 ? "rise" : "drop";
};

type Stage = "idle" | "hearing" | "making" | "house";
type Held = { note: number; lane: number; tap: Tap | null };

const lanesFor = (width: number) => (width < 480 ? 8 : width < 900 ? 10 : 15);

export default function FloorLab() {
  const t = useTranslations("lab.items.floor");
  const format = useFormatter();
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [help, setHelp] = useState(true);
  const [part, setPart] = useState(0);
  const [lost, setLost] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [now, setNow] = useState<Part | null>(null);
  const [count, setCount] = useState(0);
  const [width, setWidth] = useState(0);
  const [marks, setMarks] = useState<{ x: number; y: number }[]>([]);
  const [tonic] = useState(() => KEYS[Math.floor(Math.random() * KEYS.length)]);
  const band = useRef<HouseBand | null>(null);
  const view = useRef<FloorView | null>(null);
  const held = useRef(new Map<string, Held>());
  const phrase = useRef<{ taps: Tap[]; since: number }>({ taps: [], since: 0 });
  const live = useRef({ glow: new Float32Array(MOST), turn: 0, stage: "idle" as Stage, lanes: [] as number[], octave: 0 });

  const lanes = lanesFor(width);
  const phone = useRef(false);

  const layout = (octave = live.current.octave) => {
    const plain = lanes === 10 ? 8 : lanes;
    live.current.octave = octave;
    live.current.lanes = help ? kindNotes(tonic, lanes, (lanes > 10 ? 57 : 62) + octave * 12) : plainNotes(plain, 60 + octave * 12);
  };
  const enter = (next: Stage) => {
    live.current.stage = next;
    setStage(next);
  };

  const strike = (id: string, note: number, lane: number, force: number) => {
    const player = band.current;
    if (!player || part < 1) return;
    drop(id);
    player.strike(note, force);
    const at = performance.now() / 1000;
    let tap: Tap | null = null;
    if (live.current.stage === "idle" || live.current.stage === "hearing") {
      if (!phrase.current.taps.length) enter("hearing");
      tap = { note, at, long: 0.2, force };
      phrase.current = { taps: [...phrase.current.taps, tap], since: at };
      setCount(phrase.current.taps.length);
    }
    held.current.set(id, { note, lane, tap });
  };
  function drop(id: string) {
    const one = held.current.get(id);
    if (!one) return;
    held.current.delete(id);
    band.current?.release(one.note);
    if (one.tap) one.tap.long = Math.max(0.08, performance.now() / 1000 - one.tap.at);
    if (live.current.stage === "hearing") phrase.current.since = performance.now() / 1000;
  }
  const byLane = (id: string, lane: number, sharp: boolean, force: number) => {
    const base = live.current.lanes[lane];
    if (base === undefined) return;
    strike(id, base + (sharp ? 1 : 0), sharp ? 15 + lane : lane, force);
  };

  const finish = async () => {
    const { taps } = phrase.current;
    phrase.current = { taps: [], since: 0 };
    enter("making");
    const song = houseOf(taps, help ? { tonic, minor: true } : undefined);
    const began = await band.current?.begin(song).catch(() => false);
    if (live.current.stage !== "making") return;
    enter(began ? "house" : "idle");
  };
  const home = () => {
    band.current?.home();
    phrase.current = { taps: [], since: 0 };
    setCount(0);
    setNow(null);
    enter("idle");
  };

  const look = useEffectEvent((seconds: number) => {
    const { glow, lanes: notes } = live.current;
    const player = band.current;
    const at = performance.now() / 1000;
    const { taps, since } = phrase.current;
    if (live.current.stage === "hearing" && !held.current.size) {
      const quiet = at - since;
      if (taps.length >= FEW && (quiet > REST || at - taps[0].at > LONG || taps.length >= FULL)) void finish();
      // Poucas notas e muito silêncio: não era uma frase, começa de novo.
      else if (quiet > 3.5) home();
    }
    const bar = player?.bar ?? -1;
    if (bar >= 0) setNow(partAt(bar));
    const wanted = bar < 0 ? 0 : turnAt(bar);
    // Voltar para a sala leva um instante; ir para a pista segue a música.
    live.current.turn += still ? wanted - live.current.turn : (wanted - live.current.turn) * Math.min(1, seconds * (wanted > live.current.turn ? 3 : 1.6));
    const { shining, beat } = player?.look() ?? { shining: [], beat: 9 };
    const want = new Float32Array(MOST);
    for (const { lane } of held.current.values()) want[lane] = 1;
    for (const { note, force } of shining) {
      const lane = laneOf(note, notes);
      want[lane] = Math.max(want[lane], force * 0.9);
    }
    for (let lane = 0; lane < MOST; lane++) glow[lane] += (want[lane] - glow[lane]) * Math.min(1, seconds * (want[lane] > glow[lane] ? 45 : 16));
    return { turn: live.current.turn, beat, rise: bar < 0 ? 0 : sceneAt(Math.floor(bar)).rise, glow };
  });

  const frame = useRef<(seconds: number) => Frame>(() => ({ turn: 0, beat: 9, rise: 0, glow: new Float32Array(MOST) }));
  useEffect(() => void (frame.current = (seconds) => look(seconds)), []);

  /** Quanto do pé da tela os textos ocupam. */
  const below = () => {
    const dock = document.querySelector(".lab-dock")?.getBoundingClientRect();
    const box = host.current?.getBoundingClientRect();
    if (!box || !dock) return 0.2;
    return Math.min(0.46, Math.max(0.14, (box.bottom - dock.top + 12) / box.height));
  };
  const place = () => {
    const scene = view.current;
    if (!scene) return;
    layout();
    const notes = live.current.lanes.length;
    scene.keys(notes, !help, below());
    const { lens } = scene;
    setMarks(Array.from({ length: notes }, (_, at) => show(lens, -lens.half + ((at + 0.5) / notes) * lens.half * 2, 0, KEY.near + 0.16)));
  };
  const onPlace = useEffectEvent(place);

  const { engine, failed } = useEngine(host, async (node) => {
    phone.current = matchMedia("(pointer: coarse)").matches;
    const desk = createDesk({ volume: 0.86, limitAt: -9, room: 2.2, wet: 0.5 });
    const scene = mountFloor(node, { paint: PAINT[tone], still, look: (seconds) => frame.current(seconds) });
    view.current = scene;
    setWidth(node.clientWidth);
    loadPiano(setPart).then(
      (strings) => {
        if (view.current === scene) band.current = createHouse(desk, strings);
      },
      () => setLost(true),
    );
    return {
      ...scene,
      paint: scene.paint,
      stop() {
        band.current?.stop();
        band.current = view.current = null;
        scene.stop();
        desk.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(PAINT[tone]), [engine, tone]);
  useEffect(() => {
    const node = host.current!;
    const observer = new ResizeObserver(() => {
      setWidth(node.clientWidth);
      onPlace();
    });
    observer.observe(node);
    // O teclado fica sempre acima dos textos, tenham eles a altura que tiverem.
    const dock = document.querySelector(".lab-dock");
    if (dock) observer.observe(dock);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    live.current.octave = 0;
    onPlace();
  }, [help, width, stage]);

  const onDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const busy = (event.target as Element).closest?.("button, a, input, select");
    if (event.code === "Space" && !busy) {
      event.preventDefault();
      return band.current?.pedal(true);
    }
    const white = WHITE.indexOf(event.code);
    if (white >= 0) return byLane(event.code, white, false, 0.62 + Math.random() * 0.14);
    const black = event.code ? BLACK.indexOf(event.code) : -1;
    if (black >= 0 && !help) return byLane(event.code, black, true, 0.62 + Math.random() * 0.14);
    const shift = { KeyZ: -1, KeyX: 1 }[event.code];
    if (shift) layout(Math.max(-1, Math.min(1, live.current.octave + shift)));
  });
  const onUp = useEffectEvent((event: KeyboardEvent) => {
    if (event.code === "Space") band.current?.pedal(false);
    drop(event.code);
  });
  const letGo = () => [...held.current.keys()].forEach(drop);
  const onBlur = useEffectEvent(letGo);
  useEffect(() => {
    const [down, up, blur] = [(event: KeyboardEvent) => onDown(event), (event: KeyboardEvent) => onUp(event), () => onBlur()];
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", blur);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", blur);
    };
  }, []);

  const midi = useMidi({
    onNote(note, force) {
      const id = `midi-${note}`;
      if (!force) return drop(id);
      const { lanes: notes } = live.current;
      strike(id, note, laneOf(note, notes), force);
    },
    onPedal: (down) => band.current?.pedal(down),
  });

  const press = (id: number, x: number, y: number, fresh: boolean) => {
    const scene = view.current;
    const box = host.current?.getBoundingClientRect();
    if (!scene || !box) return;
    const key = keyAt(scene.lens, (x - box.left) / box.width, (y - box.top) / box.height, live.current.lanes.length, (lane) => !help && hasBlack(plainNotes(lanes)[lane] % 12));
    const name = `finger-${id}`;
    if (!key) return fresh ? undefined : drop(name);
    const lane = key.sharp ? 15 + key.lane : key.lane;
    if (held.current.get(name)?.lane === lane) return;
    // Arrastar pelas teclas toca uma por uma.
    byLane(name, key.lane, key.sharp, fresh ? key.force : key.force * 0.8);
  };

  const waiting = part < 1 && !lost;
  const call = waiting ? null : stage === "idle" ? t("call") : stage === "hearing" ? (count < FEW ? t("more", { left: FEW - count }) : t("pause")) : stage === "making" ? t("making") : now ? t(`parts.${now}`) : t("yours");

  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        className="lab-stage cursor-pointer"
        onPointerDown={({ pointerId, clientX, clientY, currentTarget }) => {
          currentTarget.setPointerCapture(pointerId);
          press(pointerId, clientX, clientY, true);
        }}
        onPointerMove={({ pointerId, clientX, clientY, buttons }) => buttons && press(pointerId, clientX, clientY, false)}
        onPointerUp={({ pointerId }) => drop(`finger-${pointerId}`)}
        onPointerCancel={({ pointerId }) => drop(`finger-${pointerId}`)}
      />
      {failed && <Failed />}
      <div aria-hidden className="lab-floor-names" data-gone={stage === "house" || undefined}>
        {marks.slice(0, NAMES.length).map(({ x, y }, at) => (
          <span key={at} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>
            {NAMES[at]}
          </span>
        ))}
      </div>
      <p role="status" className={cn(wide.className, "lab-floor-call")}>
        {call && <span key={call}>{call}</span>}
      </p>
      <Controls>
        {waiting ? (
          <p className="flex items-center gap-2.5 rounded-full bg-raised px-4 py-2.5 text-[0.9375rem]">
            <LoaderCircle aria-hidden className="size-4.5 motion-safe:animate-spin" />
            {t("loading", { part: format.number(part, { style: "percent" }) })}
          </p>
        ) : lost ? (
          <p className="rounded-3xl bg-raised px-4 py-2.5 text-[0.9375rem]">{t("lost")}</p>
        ) : (
          <>
            {stage === "house" && (
              <button type="button" onClick={home} className="button button-primary text-[0.9375rem]">
                <Moon aria-hidden className="size-4.5" />
                {t("home")}
              </button>
            )}
            {stage !== "house" && (
              <button
                type="button"
                aria-pressed={help}
                onClick={() => {
                  letGo();
                  setHelp(!help);
                  if (stage === "hearing") home();
                }}
                className="button border border-line bg-raised text-[0.9375rem] hover:border-quiet"
              >
                <WandSparkles aria-hidden className={cn("size-4.5", help && "text-accent")} />
                {t(help ? "helpOn" : "helpOff")}
              </button>
            )}
            {midi.able && (
              <button type="button" onClick={midi.state === "on" ? midi.stop : midi.start} className="button border border-line bg-raised text-[0.9375rem] hover:border-quiet">
                <Piano aria-hidden className={cn("size-4.5", midi.state === "on" && "text-accent")} />
                {t(`midi.${midi.state}`)}
              </button>
            )}
          </>
        )}
        <p className="lab-floor-credit">{PIANO_CREDIT}</p>
      </Controls>
    </>
  );
}
