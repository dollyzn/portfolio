"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ArrowDownToDot, CloudSun, Dices, Moon, RotateCcw, Sunrise, Sunset, Volume1, Volume2 } from "lucide-react";
import { Syne } from "next/font/google";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { TwoSkies } from "@/components/lab/two-skies";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { toneNow, useStill, useTone } from "@/components/lab/use-tone";
import { coarse, type Report } from "@/island/weather";
import cities from "@/lab/antipode/cities.json";
import { antipodeOf, lightOf, nearestTo, seaOffset, sunHeight, type City, type Place } from "@/lab/antipode/geo";
import { CROSSING, mountGlobe, type Atlas } from "@/lab/antipode/globe";
import { createPlaceSound } from "@/lab/antipode/sound";
import { placeAt, tunnelOf, type Moment } from "@/lab/antipode/trip";
import { askPlace } from "@/lab/senses/place";
import { createDesk } from "@/lab/audio/desk";
import { trailStore } from "@/lab/trail";
import { cn } from "@/lib/utils";

const wide = Syne({ subsets: ["latin"], weight: "700", preload: false });

const ATLASES: Record<"light" | "dark", Atlas> = {
  light: { space: "#dfe7ec", sea: "#f7f8f4", land: "#1c3fd6", night: "#0c1c5e", line: "#7d92c9", pin: "#ff4a1c", glow: "#ffffff" },
  dark: { space: "#05060f", sea: "#1b3fd1", land: "#eaf0ff", night: "#070d33", line: "#7f9bff", pin: "#ff6a3c", glow: "#6f9dff" },
};
const BRASILIA: Place = { lat: -15.8, lon: -47.9 };
const LIST = cities as City[];
/** Mexeu mais que isto, em pixels, foi para girar, e não para escolher. */
const DRAG = 6;
/** O relógio vai até meio dia para cada lado: mais que isso já é outro dia. */
const clampDay = (ms: number) => Math.max(-43_200_000, Math.min(43_200_000, ms));
const dice = (many: number) => Math.floor(Math.random() * many);
const MAP = { width: 720, height: 360 };

/** Diz se um ponto cai em terra, pelo mesmo mapa que o globo usa. */
function readLand(map: ImageBitmap) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, MAP);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(map, 0, 0, MAP.width, MAP.height);
  const { data } = context.getImageData(0, 0, MAP.width, MAP.height);
  return ({ lat, lon }: Place) => data[(Math.min(MAP.height - 1, Math.floor(((90 - lat) / 180) * MAP.height)) * MAP.width + (Math.floor(((lon + 180) / 360) * MAP.width) % MAP.width)) * 4] > 110;
}

export default function AntipodeLab() {
  const t = useTranslations("lab.items.antipode");
  const format = useFormatter();
  const locale = useLocale();
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  /** O túnel: de onde ele sai e onde ele chega. */
  const [way, setWay] = useState({ from: BRASILIA, to: antipodeOf(BRASILIA) });
  /** Escolhendo o primeiro lugar, no meio da Terra, ou já do outro lado. */
  const [phase, setPhase] = useState<"choosing" | "crossing" | "arrived">("choosing");
  const arrived = phase === "arrived";
  /** Depois de chegar, o próximo destino, marcado com as setas. */
  const [aim, setAim] = useState<Place | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** Quanto o relógio foi levado para longe de agora, em ms. */
  const [shift, setShift] = useState(0);
  const [hear, setHear] = useState<"from" | "to">("to");
  const [dug, setDug] = useState({ count: 0, km: 0 });
  const [report, setReport] = useState<Report | "asking" | "failed" | null>(null);
  const isLand = useRef<(place: Place) => boolean>(() => false);
  const [dry, setDry] = useState({ from: true, to: false });
  const grip = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const sound = useRef<ReturnType<typeof createPlaceSound> | null>(null);
  const desk = useRef<ReturnType<typeof createDesk> | null>(null);

  const aimAt = (from: Place, to: Place) => {
    engine.current?.aim(from, to);
    setWay({ from, to });
    setDry({ from: isLand.current(from), to: isLand.current(to) });
    setReport(null);
  };
  const { engine, failed } = useEngine(host, async (node) => {
    const picture = await fetch("/lab/terra.webp");
    if (!picture.ok) throw new Error("mapa");
    const map = await createImageBitmap(await picture.blob());
    isLand.current = readLand(map);
    const table = createDesk({ volume: 0.8, limitAt: -12, room: 2.2, wet: 0.35 });
    const song = createPlaceSound(table);
    desk.current = table;
    sound.current = song;
    const breath = setInterval(() => song.breathe(performance.now() / 1000), 120);
    setDry({ from: isLand.current(BRASILIA), to: isLand.current(antipodeOf(BRASILIA)) });
    const globe = mountGlobe(node, {
      atlas: ATLASES[toneNow()],
      map,
      still,
      start: BRASILIA,
      // No celular, o painel de quem chegou ocupa o alto: o globo desce para continuar inteiro.
      frame: (width, height) => (width < 768 ? { x: 0, y: 0.04 - 60 / height - (host.current?.dataset.phase === "arrived" ? 0.2 : 0), size: (width / height) * (host.current?.dataset.phase === "arrived" ? 1.12 : 1.36) } : { x: 0.24 * (width / height), y: 0.04, size: Math.min(1.12, (width / height) * 0.72) }),
      onArrive: () => {
        setPhase("arrived");
        song.land();
      },
    });
    return {
      ...globe,
      stop() {
        clearInterval(breath);
        sound.current = desk.current = null;
        globe.stop();
        table.stop();
        map.close();
      },
    };
  });
  useEffect(() => engine.current?.paint(ATLASES[tone]), [engine, tone]);
  useEffect(() => engine.current?.shift(shift), [engine, shift]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);
  const time = now + shift;
  const heard = way[hear];
  useEffect(() => {
    if (arrived) sound.current?.at(heard, dry[hear], sunHeight(heard, time));
  }, [arrived, heard, dry, hear, time]);

  /** Um túnel reto, de um ponto a outro. Opostos ou não, ele nunca faz curva. */
  const cross = (from: Place, to: Place) => {
    const globe = engine.current;
    if (!globe || globe.busy) return;
    const { km, low } = tunnelOf(from, to);
    // Perto demais, não há o que cavar.
    if (km < 60) return;
    setPhase("crossing");
    setAim(null);
    setHear("to");
    aimAt(from, to);
    setDug((was) => ({ count: was.count + 1, km: was.km + km }));
    if (dug.count) trailStore.mark("antipode", 2);
    sound.current?.wake();
    sound.current?.at(to, isLand.current(to), sunHeight(to, time));
    sound.current?.dig(still ? 0.3 : CROSSING * (0.55 + 0.45 * Math.sqrt(1 - low ** 2)), low);
    globe.cross(from, to);
  };
  const opposite = (place: Place) => cross(place, antipodeOf(place));
  /** O ponto em que é essa hora agora, de preferência em terra firme. */
  const chase = (moment: Moment) => {
    const places = Array.from({ length: 14 }, () => placeAt(moment, time, Math.random() * 100 - 45)).filter((place) => place !== null);
    const place = places.find((one) => isLand.current(one)) ?? places[0];
    if (place) cross(way.to, place);
  };
  const wander = () => {
    const far = LIST.filter(([, , lat, lon]) => tunnelOf(way.to, { lat, lon }).km > 2500);
    const [, , lat, lon] = far[dice(far.length)];
    cross(way.to, { lat, lon });
  };
  const restart = () => {
    engine.current?.clear();
    setPhase("choosing");
    setShift(0);
    setDug({ count: 0, km: 0 });
    aimAt(way.to, antipodeOf(way.to));
  };
  const location = useSense<Place & { stop(): void }>(async (opening) => ({ ...(await askPlace(opening)), stop: () => {} }), { onStart: opposite });

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const move = { ArrowLeft: [0, -10], ArrowRight: [0, 10], ArrowUp: [10, 0], ArrowDown: [-10, 0] }[event.key];
    const globe = engine.current;
    if (!move || !globe || globe.busy || (event.target as Element).closest?.("input")) return;
    event.preventDefault();
    globe.turn(move[0], move[1]);
    const place = globe.looking;
    if (!arrived) return aimAt(place, antipodeOf(place));
    setAim(place);
    globe.aim(way.to, place);
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, []);

  const other = way.to;
  const near = (place: Place) => {
    const { city, km } = nearestTo(place, LIST);
    return { km, name: city[locale === "pt" ? 0 : 1] };
  };
  const { km, name } = near(other);
  const known = typeof report === "object" ? report : null;
  const offset = known?.offset ?? seaOffset(other.lon);
  const clockAt = (seconds: number) => format.dateTime(new Date(time + seconds * 1000), { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
  const clock = clockAt(offset);
  const weekday = format.dateTime(new Date(time + offset * 1000), { weekday: "long", timeZone: "UTC" });
  const angle = (value: number, positive: string, negative: string) => `${format.number(Math.abs(value), { maximumFractionDigits: 1 })}° ${value >= 0 ? positive : negative}`;
  const round = (value: number) => format.number(Math.round(value / 10) * 10);
  const tunnel = tunnelOf(way.from, way.to);
  const lights = { from: lightOf(sunHeight(way.from, time)), to: lightOf(sunHeight(way.to, time)) };
  const minutes = Math.round(shift / 60_000);

  const askWeather = async () => {
    setReport("asking");
    try {
      const response = await fetch("/api/clima", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lat: coarse(other.lat), lon: coarse(other.lon) }) });
      const answer: Report | null = response.ok ? await response.json() : null;
      setReport(answer ?? "failed");
    } catch {
      setReport("failed");
    }
  };

  const at = ({ clientX, clientY, currentTarget }: React.PointerEvent) => {
    const { left, top } = currentTarget.getBoundingClientRect();
    return engine.current?.under(clientX - left, clientY - top) ?? null;
  };

  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-phase={phase}
        data-dug={dug.count}
        className="lab-stage cursor-crosshair"
        onPointerDown={(event) => {
          grip.current = { x: event.clientX, y: event.clientY, moved: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const held = grip.current;
          if (held) {
            const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
            if (!held.moved && Math.hypot(dx, dy) < DRAG) return;
            grip.current = { x: event.clientX, y: event.clientY, moved: true };
            engine.current?.turn(dy * 0.22, -dx * 0.22);
            return;
          }
          const place = event.pointerType === "mouse" && phase !== "crossing" && at(event);
          if (!place) return;
          if (arrived) engine.current?.aim(way.to, place);
          else aimAt(place, antipodeOf(place));
        }}
        onPointerUp={(event) => {
          const place = !grip.current?.moved && at(event);
          grip.current = null;
          if (place) cross(...(arrived ? ([way.to, place] as const) : ([place, antipodeOf(place)] as const)));
        }}
        onPointerCancel={() => (grip.current = null)}
      />
      <div className="lab-antipode-info" data-crossing={phase === "crossing" || undefined} data-arrived={arrived || undefined}>
        <div>
          <p className="text-sm md:text-[0.9375rem] text-soft">{t(arrived ? (dry.to && !known ? "thereAbout" : "there") : "under")}</p>
          <p className={cn(wide.className, "lab-antipode-clock")}>
            <time>{clock}</time>
          </p>
          <p className="mt-2 max-w-[22rem] text-base md:text-lg leading-snug" aria-live="polite">
            {arrived ? `${t(`light.${lights.to}`)} ` : ""}
            {t(km < 30 ? "city" : dry.to ? "land" : "sea", { km: round(km), city: name })}
          </p>
          <p className="mt-1 hidden text-[0.9375rem] tabular-nums text-soft md:block">
            {weekday}, {angle(other.lat, t("north"), t("south"))}, {angle(other.lon, t("east"), t("west"))}
          </p>
        </div>
        {arrived && (
          <TwoSkies from={way.from} to={way.to} time={time} label={t("skies", { there: t(`light.${lights.to}`), here: t(`light.${lights.from}`) })} onTurn={(ms) => setShift((was) => clampDay(was + ms))} className="lab-antipode-disc" />
        )}
        {arrived && (
          <div className="lab-antipode-time">
            <div role="group" aria-label={t("listen")} className="lab-antipode-ears">
              {(["to", "from"] as const).map((side) => (
                <button key={side} type="button" aria-pressed={hear === side} onClick={() => setHear(side)}>
                  {hear === side ? <Volume2 aria-hidden className="size-4" /> : <Volume1 aria-hidden className="size-4 opacity-60" />}
                  {t(side === "to" ? "earTo" : "earFrom", { time: clockAt(side === "to" ? offset : seaOffset(way.from.lon)) })}
                </button>
              ))}
            </div>
            <div className="grid gap-0.5 text-sm text-soft">
              <span className="flex min-h-6 items-center justify-between gap-2">
                {minutes ? t("shifted", { way: minutes > 0 ? "on" : "back", hours: Math.floor(Math.abs(minutes) / 60), minutes: Math.abs(minutes) % 60 }) : t("timeNow")}
                {minutes !== 0 && (
                  <button type="button" onClick={() => setShift(0)} className="link text-ink">
                    {t("toNow")}
                  </button>
                )}
              </span>
              <input type="range" min={-720} max={720} step={10} value={minutes} onChange={(event) => setShift(Number(event.target.value) * 60_000)} aria-label={t("shift")} className="w-full accent-[var(--globe-pin)]" />
            </div>
          </div>
        )}
        {arrived && (
          <div className="lab-antipode-facts">
            <p>
              {t("tunnel", { km: round(tunnel.km), depth: round(tunnel.depth) })}
              {dug.count > 1 && ` ${t("dug", { count: dug.count, km: round(dug.km) })}`}
            </p>
            {known ? (
              <p>
                {t("weather", { degrees: format.number(Math.round(known.temperature)), kind: t(`kinds.${known.kind}`) })}
                <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="link ml-2 text-soft">
                  Open-Meteo
                </a>
              </p>
            ) : (
              <details className="lab-antipode-weather">
                <summary className="button button-quiet">
                  <CloudSun aria-hidden className="size-4.5" />
                  {t("weatherThere")}
                </summary>
                <p role="status">{t(report === "failed" ? "noWeather" : "weatherNote")}</p>
                <button type="button" onClick={askWeather} aria-disabled={report === "asking"} className="button button-primary">
                  {t(report === "asking" ? "asking" : "askWeather")}
                </button>
              </details>
            )}
          </div>
        )}
      </div>
      {failed && <Failed />}
      <Controls>
        {arrived ? (
          <div role="group" aria-label={t("next")} className="lab-antipode-next">
            <button type="button" onClick={() => (aim ? cross(way.to, aim) : opposite(way.to))} className="button button-primary">
              <ArrowDownToDot aria-hidden className="size-4.5" />
              {t(aim ? "crossAim" : "crossAgain")}
            </button>
            {(["rise", "set", "midnight"] as const).map((moment) => {
              const Icon = { rise: Sunrise, set: Sunset, midnight: Moon }[moment];
              return (
                <button key={moment} type="button" onClick={() => chase(moment)} className="button button-quiet">
                  <Icon aria-hidden className="size-4.5" />
                  {t(`chase.${moment}`)}
                </button>
              );
            })}
            <button type="button" onClick={wander} className="button button-quiet">
              <Dices aria-hidden className="size-4.5" />
              {t("wander")}
            </button>
            <button type="button" onClick={restart} className="button button-quiet">
              <RotateCcw aria-hidden className="size-4.5" />
              {t("restart")}
            </button>
          </div>
        ) : (
          <>
            <button type="button" onClick={() => cross(way.from, way.to)} className="button button-quiet text-[0.9375rem]">
              <ArrowDownToDot aria-hidden className="size-4.5" />
              {t("cross")}
            </button>
            <SenseCard id="location" sense={location} why={t("why")} privacy={t("privacy")} without={t("without")} />
          </>
        )}
      </Controls>
    </>
  );
}
