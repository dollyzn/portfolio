"use client";

import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Circle, Download, Square } from "lucide-react";
import { Shrikhand } from "next/font/google";
import { useFormatter, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { useEngine } from "@/components/lab/use-engine";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createDesk } from "@/lab/audio/desk";
import { soundFlag } from "@/lab/audio/speaker";
import { mountDisc, type Disc, type Paint } from "@/lab/booth/disc";
import { createMachine, type Machine } from "@/lab/booth/machine";
import { LAYERS, nextTake, SILENT, type Layer, type Mix } from "@/lab/booth/mix";
import { keep } from "@/lab/keep";
import { cn } from "@/lib/utils";

const groovy = Shrikhand({ subsets: ["latin"], weight: "400", preload: false });

const PAINT: Record<"light" | "dark", Paint> = {
  light: { page: "#e9d9c1", disc: "#2b1710", groove: "#49291c", needle: "#fff6e3", label: "#fff6e3", mark: "#2b1710", tape: "#c8281e", beat: "#e8a92c", bass: "#d9593a", chords: "#6fa9bd", detail: "#7f8a35" },
  dark: { page: "#1c100a", disc: "#0c0604", groove: "#33201a", needle: "#fff3da", label: "#fff3da", mark: "#1c100a", tape: "#d8342a", beat: "#f0b840", bass: "#e56a45", chords: "#86c0d3", detail: "#b3bd62" },
};
/** Até quando a fita grava, em segundos. */
const TAPE = 60;
/** Arrastar mais que isto, em px, é mexer no filtro. */
const DRAG = 9;

type Grip = { pressed: boolean; disabled?: boolean; className: string; onStart(): void; onEnd(): void; children: ReactNode };

/** Botão de segurar: dedo, cursor, Enter ou espaço. */
function Hold({ pressed, disabled, className, onStart, onEnd, children }: Grip) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      className={cn("button", className)}
      onPointerDown={({ currentTarget, pointerId, button }) => {
        if (button) return;
        currentTarget.setPointerCapture(pointerId);
        onStart();
      }}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        onStart();
      }}
      onKeyUp={(event) => {
        if (event.key === "Enter" || event.key === " ") onEnd();
      }}
    >
      {children}
    </button>
  );
}

export default function BoothLab() {
  const t = useTranslations("lab.items.booth");
  const format = useFormatter();
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const machine = useRef<Machine | null>(null);
  const disc = useRef<Disc | null>(null);
  const state = useRef({ now: { ...SILENT } as Mix, next: { ...SILENT } as Mix, filter: 0, echo: false, dropped: -9 });
  const grab = useRef<{ x: number; filter: number; moved: boolean } | null>(null);
  const [next, setNext] = useState<Mix>({ ...SILENT });
  const [running, setRunning] = useState(false);
  const [filter, setFilter] = useState(0);
  const [echo, setEcho] = useState(false);
  const [rising, setRising] = useState<"up" | "wait" | null>(null);
  const [fell, setFell] = useState(false);
  const [recording, setRecording] = useState<number | null>(null);
  const [file, setFile] = useState<Blob | null>(null);

  const cycle = (layer: Layer) => {
    const mix = { ...state.current.next, [layer]: nextTake(state.current.next[layer]) };
    state.current.next = mix;
    setNext(mix);
    setRunning(true);
    void machine.current?.set(layer, mix[layer]);
  };
  const toggle = () => {
    const player = machine.current;
    if (!player) return;
    if (player.running) {
      player.pause();
      state.current.now = { ...SILENT };
      setRising(null);
      return setRunning(false);
    }
    // Sem nada ligado, começa pela batida.
    if (!LAYERS.some((layer) => state.current.next[layer])) return cycle("beat");
    setRunning(true);
    void player.play();
  };
  const turn = (to: number) => {
    // Perto do meio, ele encaixa: ali o filtro não faz nada.
    const value = Math.abs(to) < 0.05 ? 0 : Math.min(1, Math.max(-1, to));
    state.current.filter = value;
    setFilter(value);
    machine.current?.filter(value);
  };
  const ring = (on: boolean) => {
    state.current.echo = on;
    setEcho(on);
    machine.current?.echo(on);
  };
  const climb = () => {
    if (rising || !machine.current?.climb()) return;
    setFell(false);
    setRising("up");
  };
  const drop = () => {
    if (rising !== "up") return;
    machine.current?.drop();
    setRising("wait");
  };
  const finish = async () => {
    setRecording(null);
    const blob = await machine.current?.cut();
    if (blob) setFile(blob);
  };
  const record = async () => {
    if (recording !== null) return void finish();
    soundFlag.write(true);
    setFile(null);
    setRecording(0);
    if (!machine.current?.running) toggle();
    await machine.current?.record().catch(() => setRecording(null));
  };

  const watch = useEffectEvent(() => {
    const player = machine.current;
    if (recording === null || !player) return;
    const whole = Math.floor(player.recorded);
    if (whole !== recording) setRecording(whole);
    if (player.recorded >= TAPE) void finish();
  });
  const frame = useRef(() => {});
  useEffect(() => void (frame.current = () => watch()), []);

  const { engine, failed } = useEngine(host, (node) => {
    const desk = createDesk({ volume: 0.92, limitAt: -8, roomy: true, room: 2.4, wet: 0.34 });
    const player = createMachine(desk, {
      onMix: (mix) => void (state.current.now = mix),
      onDrop: () => {
        state.current.dropped = performance.now() / 1000;
        setRising(null);
        setFell(true);
      },
    });
    machine.current = player;
    const plate = mountDisc(node, {
      paint: PAINT[tone],
      still,
      look() {
        frame.current();
        const { now, next: wanted, filter: cut, echo: rung, dropped } = state.current;
        return { running: player.running, spot: player.spot, now, next: wanted, filter: cut, echo: rung, rising: player.rising, since: performance.now() / 1000 - dropped, tape: player.recorded ? player.recorded / TAPE : null };
      },
    });
    disc.current = plate;
    return {
      paint: plate.paint,
      stop() {
        machine.current = disc.current = null;
        player.stop();
        plate.stop();
        desk.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(PAINT[tone]), [engine, tone]);
  useEffect(() => {
    const dock = document.querySelector(".lab-dock");
    const node = host.current!;
    const measure = () => {
      const [box, low] = [node.getBoundingClientRect(), dock?.getBoundingClientRect()];
      if (low && box.height) disc.current?.raise(Math.min(0.55, (box.bottom - low.top) / box.height));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    if (dock) observer.observe(dock);
    // O disco nasce depois da tela abrir.
    const later = setInterval(() => disc.current && (measure(), clearInterval(later)), 60);
    return () => {
      observer.disconnect();
      clearInterval(later);
    };
  }, []);

  const onDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const layer = LAYERS[["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(event.code)];
    if (layer) return cycle(layer);
    if (event.code === "KeyE") return ring(true);
    if (event.code === "KeyS") return climb();
    if ((event.target as Element).closest?.("input")) return;
    if (event.code === "ArrowLeft" || event.code === "ArrowRight") return turn(state.current.filter + (event.code === "ArrowLeft" ? -0.125 : 0.125));
    if (event.code !== "Space" || (event.target as Element).closest?.("button, a")) return;
    event.preventDefault();
    toggle();
  });
  const onUp = useEffectEvent((event: KeyboardEvent) => {
    if (event.code === "KeyE") ring(false);
    if (event.code === "KeyS") drop();
  });
  const onBlur = useEffectEvent(() => {
    ring(false);
    drop();
  });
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

  const line = rising === "up" ? t("hold") : rising === "wait" ? t("wait") : fell && running ? t("fell") : running ? null : t("call");
  const count = LAYERS.filter((layer) => next[layer]).length;

  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        className="lab-stage cursor-pointer"
        onPointerDown={({ clientX, currentTarget, pointerId, isPrimary }) => {
          if (!isPrimary) return;
          currentTarget.setPointerCapture(pointerId);
          grab.current = { x: clientX, filter: state.current.filter, moved: false };
        }}
        onPointerMove={({ clientX, clientY, currentTarget, pointerType }) => {
          const held = grab.current;
          if (!held) return void (pointerType === "mouse" && disc.current?.point(clientX, clientY));
          if (!held.moved && Math.abs(clientX - held.x) < DRAG) return;
          held.moved = true;
          turn(held.filter + ((clientX - held.x) / Math.min(520, currentTarget.clientWidth)) * 2);
        }}
        onPointerUp={({ clientX, clientY }) => {
          const held = grab.current;
          grab.current = null;
          if (!held || held.moved) return;
          const spot = disc.current?.hit(clientX, clientY);
          if (spot === "label") toggle();
          else if (spot) cycle(spot);
        }}
        onPointerCancel={() => void (grab.current = null)}
        onPointerLeave={() => disc.current?.leave()}
      />
      {failed && <p role="alert" className="absolute inset-0 grid place-items-center">{t("failed")}</p>}
      <p role="status" className={cn(groovy.className, "lab-booth-line")}>
        {line && <span key={line}>{line}</span>}
      </p>
      <Controls>
        <div className="lab-booth-desk">
          <div role="group" aria-label={t("layers")} className="lab-booth-layers">
            {LAYERS.map((layer) => (
              <button key={layer} type="button" aria-label={t("layer", { name: t(`names.${layer}`), take: next[layer] })} onClick={() => cycle(layer)} data-on={next[layer] > 0 || undefined} style={{ "--ring": `var(--booth-${layer})` } as CSSProperties}>
                <span>{t(`names.${layer}`)}</span>
                <span aria-hidden className="lab-booth-dots">
                  {[1, 2, 3].map((take) => (
                    <i key={take} data-on={next[layer] === take || undefined} />
                  ))}
                </span>
              </button>
            ))}
          </div>
          <label className="lab-booth-filter">
            <span>{t("filter")}</span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={filter}
              aria-valuetext={filter === 0 ? t("filterOff") : t(filter < 0 ? "filterLow" : "filterHigh", { part: format.number(Math.abs(filter), { style: "percent" }) })}
              onChange={({ target }) => turn(Number(target.value))}
              onDoubleClick={() => turn(0)}
            />
          </label>
          <div className="lab-booth-hands">
            <Hold pressed={echo} className="border border-line bg-raised" onStart={() => ring(true)} onEnd={() => ring(false)}>
              {t("echo")}
            </Hold>
            <Hold pressed={rising === "up"} disabled={!running || !count || rising === "wait"} className="button-primary" onStart={climb} onEnd={drop}>
              {t(rising === "up" ? "letGo" : "climb")}
            </Hold>
            <button type="button" onClick={() => void record()} className="button border border-line bg-raised">
              {recording === null ? <Circle aria-hidden className="size-4 fill-current text-accent" /> : <Square aria-hidden className="size-4 fill-current text-accent" />}
              {recording === null ? t("record") : t("recording", { seconds: Math.max(0, TAPE - recording) })}
            </button>
            {file && (
              <button type="button" onClick={() => void keep(file, `${t("file")}.wav`)} className="button border border-line bg-raised">
                <Download aria-hidden className="size-4.5" />
                {t("save")}
              </button>
            )}
          </div>
        </div>
      </Controls>
    </>
  );
}
