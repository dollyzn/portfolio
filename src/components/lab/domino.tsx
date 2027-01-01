"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Eraser, Hand, LoaderCircle, Spline } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { useEngine } from "@/components/lab/use-engine";
import { useStill, useTone } from "@/components/lab/use-tone";
import { loadPiano, PIANO_CREDIT } from "@/lab/audio/piano";
import { lift } from "@/lab/domino/bridge";
import { createTrail, MOST, readyPath, topple, type Tile } from "@/lab/domino/path";
import { createClatter, type Clatter } from "@/lab/domino/sound";
import { mountTable, type Inks, type Table } from "@/lab/domino/table";

const INKS: Record<"light" | "dark", Inks> = {
  light: { table: "#e23d28", tile: "#fff4dc", dot: "#241512", lit: "#ffc21f", wood: "#e9b061", sun: "#fff1d8", sky: "#ffe9dc", shade: "#c2452f", bright: 2.3, fill: 1.5 },
  dark: { table: "#5a1119", tile: "#f7e6c8", dot: "#1a0c0c", lit: "#ffb400", wood: "#a86f38", sun: "#ffd9a6", sky: "#c98a86", shade: "#3c0d12", bright: 2.9, fill: 1.15 },
};
/** Depois que tudo cai, quanto espera para levantar, em ms. */
const PAUSE = 1100;
/** Menos que isto é um toque, e não um desenho, em pixels. */
const TAP = 9;

export default function DominoLab() {
  const t = useTranslations("lab.items.domino");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [count, setCount] = useState(0);
  const [falling, setFalling] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const table = useRef<Table | null>(null);
  const clatter = useRef<Clatter | null>(null);
  const live = useRef({ tiles: [] as Tile[], ready: true, kind: 0, chain: 0, trail: null as ReturnType<typeof createTrail> | null, id: -1, from: { x: 0, y: 0 }, at: 0, raise: 0 });

  const lay = (drawn: Tile[], parade = false) => {
    // Onde o caminho se cruza, a fila nova passa por cima.
    const lifts = lift(drawn);
    const tiles = drawn.map((tile, at) => Object.assign(tile, { high: lifts[at].high, open: lifts[at].open })).filter((_, at) => !lifts[at].out);
    live.current.tiles = tiles;
    table.current?.lay(tiles, parade);
    setCount(tiles.length);
  };
  const stand = () => {
    clearTimeout(live.current.raise);
    clatter.current?.hush();
    table.current?.raise();
    setFalling(false);
  };
  const offer = (kind: number) => {
    const view = table.current?.view;
    if (!view) return;
    Object.assign(live.current, { kind, ready: true, chain: 0 });
    lay(readyPath(kind, view.wide * 2 * (view.wide > 7 ? 0.78 : 0.72), view.deep * 2 * 0.72), true);
  };
  const knock = (tile: number) => {
    const { tiles } = live.current;
    if (!tiles[tile]) return;
    clearTimeout(live.current.raise);
    const falls = topple(tiles, tile);
    clatter.current?.play(tiles, falls);
    table.current?.fall(falls);
    setFalling(true);
  };

  const { engine, failed } = useEngine(host, (node) => {
    const sound = createClatter({ onEnd: () => void (live.current.raise = window.setTimeout(stand, PAUSE)) });
    clatter.current = sound;
    const made = mountTable(node, {
      inks: INKS[tone],
      still,
      foot: () => 1 - ((document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? node.clientHeight) - node.getBoundingClientRect().top) / node.clientHeight,
      beat: () => sound.beat,
    });
    table.current = made;
    offer(0);
    const done = () => setWaiting(false);
    // Sem o piano as peças ainda caem, só com o barulho delas.
    loadPiano().then((strings) => sound.give(strings)).then(done, done);
    const now = live.current;
    return {
      paint: made.paint,
      stop() {
        clearTimeout(now.raise);
        table.current = clatter.current = null;
        made.stop();
        sound.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(INKS[tone]), [engine, tone]);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("button, a, input")) return;
    if (event.code !== "Space" && event.key !== "Enter") return;
    event.preventDefault();
    knock(0);
  });
  useEffect(() => {
    const press = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  const spot = (event: React.PointerEvent) => {
    const box = host.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const end = (event: React.PointerEvent, cancelled = false) => {
    const now = live.current;
    if (event.pointerId !== now.id) return;
    now.id = -1;
    if (now.trail) {
      now.trail = null;
      return;
    }
    if (cancelled || waiting) return;
    // Um toque: a peça mais perto cai, ou a primeira de todas.
    const point = spot(event);
    const on = table.current?.touch(point.x, point.y);
    const near = on ? (table.current?.near(on) ?? -1) : -1;
    if (falling) stand();
    else knock(Math.max(0, near));
  };
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-count={count}
        data-falling={falling}
        className="lab-stage cursor-crosshair"
        onPointerDown={(event) => {
          const now = live.current;
          if (now.id >= 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          clatter.current?.wake();
          Object.assign(now, { id: event.pointerId, from: spot(event), at: event.timeStamp, trail: null });
        }}
        onPointerMove={(event) => {
          const now = live.current;
          if (event.pointerId !== now.id || !table.current) return;
          const point = spot(event);
          if (!now.trail) {
            if (Math.hypot(point.x - now.from.x, point.y - now.from.y) < TAP) return;
            const start = table.current.touch(now.from.x, now.from.y);
            if (!start) return;
            if (falling) stand();
            // O caminho pronto sai da mesa quando você desenha o seu.
            if (now.ready) Object.assign(now, { tiles: [], ready: false, chain: 0 });
            else now.chain++;
            now.trail = createTrail(now.chain, start, MOST - now.tiles.length);
            lay(now.tiles);
          }
          const to = table.current.touch(point.x, point.y);
          const { wide, deep } = table.current.view;
          if (!to || Math.abs(to.x) > wide * 1.2 || Math.abs(to.z) > deep * 1.5) return;
          const born = now.trail.move(to, (event.timeStamp - now.at) / 1000);
          now.at = event.timeStamp;
          if (!born) return;
          clatter.current?.set(born);
          lay([...now.tiles.filter(({ chain }) => chain !== now.chain), ...now.trail.tiles]);
        }}
        onPointerUp={(event) => end(event)}
        onPointerCancel={(event) => end(event, true)}
      />
      {failed && <Failed />}
      <Controls>
        {count >= MOST && (
          <p role="status" className="rounded-full bg-raised px-4 py-2.5 text-[0.9375rem]">
            {t("full")}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={waiting || !count} onClick={() => (falling ? stand() : knock(0))} className="button button-primary disabled:opacity-60">
            {waiting ? <LoaderCircle aria-hidden className="size-4.5 motion-safe:animate-spin" /> : <Hand aria-hidden className="size-4.5" />}
            {t(waiting ? "loading" : falling ? "stand" : "knock")}
          </button>
          <button
            type="button"
            onClick={() => {
              stand();
              offer(live.current.kind + 1);
            }}
            className="button button-quiet"
          >
            <Spline aria-hidden className="size-4.5" />
            {t("another")}
          </button>
          <button
            type="button"
            disabled={!count}
            onClick={() => {
              stand();
              live.current.ready = false;
              lay([]);
            }}
            className="button button-quiet disabled:opacity-60"
          >
            <Eraser aria-hidden className="size-4.5" />
            {t("clear")}
          </button>
        </div>
        <p className="lab-floor-credit">{PIANO_CREDIT}</p>
      </Controls>
    </>
  );
}
