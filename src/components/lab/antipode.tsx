"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownToDot, CloudSun } from "lucide-react";
import { Syne } from "next/font/google";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { coarse, type Report } from "@/island/weather";
import cities from "@/lab/antipode/cities.json";
import { antipodeOf, lightOf, nearestTo, seaOffset, sunHeight, type City, type Place } from "@/lab/antipode/geo";
import { mountGlobe, type Atlas } from "@/lab/antipode/globe";
import { askPlace } from "@/lab/senses/place";
import { breeze, createSpeaker } from "@/lab/audio/speaker";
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
  const [pin, setPin] = useState(BRASILIA);
  /** Escolhendo o lugar, no meio da Terra, ou já do outro lado. */
  const [phase, setPhase] = useState<"choosing" | "crossing" | "arrived">("choosing");
  const arrived = phase === "arrived";
  const [now, setNow] = useState(() => Date.now());
  const [report, setReport] = useState<Report | "asking" | "failed" | null>(null);
  const isLand = useRef<(place: Place) => boolean>(() => false);
  const [dry, setDry] = useState(false);
  const grip = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const rumble = useRef(() => {});

  const { engine, failed } = useEngine(host, async (node) => {
    const picture = await fetch("/lab/terra.webp");
    if (!picture.ok) throw new Error("mapa");
    const map = await createImageBitmap(await picture.blob());
    isLand.current = readLand(map);
    const speaker = createSpeaker(0.8);
    const move = (place: Place) => {
      setPin(place);
      setDry(isLand.current(antipodeOf(place)));
      setReport(null);
    };
    const globe = mountGlobe(node, {
      atlas: ATLASES[tone],
      map,
      still,
      start: BRASILIA,
      frame: (width, height) => (width < 768 ? { x: 0, y: 0.04 - 60 / height, size: (width / height) * 1.36 } : { x: 0.24 * (width / height), y: 0.04, size: Math.min(1.12, (width / height) * 0.72) }),
      onPoint: move,
      onArrive: () => {
        setPhase("arrived");
        ping();
      },
    });
    let ground: ReturnType<typeof breeze> | undefined;
    const ping = () => {
      const sound = speaker.now;
      if (!sound) return;
      const at = sound.audio.currentTime;
      [523, 784, 1047].forEach((pitch, step) => {
        const gain = sound.audio.createGain();
        gain.gain.setValueAtTime(0.0001, at + step * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.12, at + step * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.2);
        const voice = sound.audio.createOscillator();
        voice.frequency.value = pitch;
        voice.connect(gain).connect(sound.out);
        voice.start(at);
        voice.stop(at + 2.3);
      });
    };
    // A descida ronca grave, sobe até o núcleo e volta.
    rumble.current = () => {
      const sound = speaker.wake();
      ground ??= breeze(sound, "lowpass", 90, 3);
      const { currentTime } = sound.audio;
      const { gain, filter } = ground;
      gain.gain.cancelScheduledValues(currentTime);
      filter.frequency.cancelScheduledValues(currentTime);
      gain.gain.setTargetAtTime(0.9, currentTime + 0.4, 0.4);
      gain.gain.setTargetAtTime(0, currentTime + 4, 0.35);
      filter.frequency.setValueAtTime(80, currentTime);
      filter.frequency.exponentialRampToValueAtTime(620, currentTime + 2.6);
      filter.frequency.exponentialRampToValueAtTime(70, currentTime + 5);
    };
    move(BRASILIA);
    return {
      ...globe,
      stop() {
        globe.stop();
        speaker.stop();
        map.close();
      },
    };
  });
  useEffect(() => engine.current?.paint(ATLASES[tone]), [engine, tone]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);

  const cross = (place: Place) => {
    const globe = engine.current;
    if (!globe || globe.busy) return;
    setPhase("crossing");
    if (!still) rumble.current();
    globe.cross(place);
  };
  const location = useSense<Place & { stop(): void }>(async (opening) => ({ ...(await askPlace(opening)), stop: () => {} }), { onStart: cross });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const move = { ArrowLeft: [0, -10], ArrowRight: [0, 10], ArrowUp: [10, 0], ArrowDown: [-10, 0] }[event.key];
      const globe = engine.current;
      if (!move || !globe) return;
      event.preventDefault();
      globe.turn(move[0], move[1]);
      globe.point(globe.looking);
      setPhase("choosing");
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [engine]);

  const other = antipodeOf(pin);
  const { city, km } = nearestTo(other, LIST);
  const name = city[locale === "pt" ? 0 : 1];
  const known = typeof report === "object" ? report : null;
  const offset = known?.offset ?? seaOffset(other.lon);
  const clock = format.dateTime(new Date(now + offset * 1000), { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
  const weekday = format.dateTime(new Date(now + offset * 1000), { weekday: "long", timeZone: "UTC" });
  const angle = (value: number, positive: string, negative: string) => `${format.number(Math.abs(value), { maximumFractionDigits: 1 })}° ${value >= 0 ? positive : negative}`;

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
          const place = event.pointerType === "mouse" && !arrived && at(event);
          if (place) engine.current?.point(place);
        }}
        onPointerUp={(event) => {
          const place = !grip.current?.moved && at(event);
          grip.current = null;
          if (place) cross(place);
        }}
        onPointerCancel={() => (grip.current = null)}
      />
      <div className="lab-antipode-info" data-crossing={phase === "crossing" || undefined}>
        <p className="text-[0.9375rem] text-soft">{t(arrived ? "there" : "under")}</p>
        <p className={cn(wide.className, "text-[clamp(2.75rem,9vw,7.5rem)] leading-[0.92] tracking-[-0.05em] tabular-nums")}>
          <time>{clock}</time>
        </p>
        <p className="mt-2 max-w-[22rem] text-base md:text-lg leading-snug" aria-live="polite">
          {arrived ? `${t(`light.${lightOf(sunHeight(other, now))}`)} ` : ""}
          {t(dry ? "land" : "sea", { km: format.number(Math.round(km / 10) * 10), city: name })}
        </p>
        <p className="mt-1 hidden text-[0.9375rem] tabular-nums text-soft md:block">
          {weekday}, {angle(other.lat, t("north"), t("south"))}, {angle(other.lon, t("east"), t("west"))}
        </p>
        {arrived && (
          <div className="pointer-events-auto mt-3 max-w-[21rem]">
            {known ? (
              <p className="text-lg">
                {t("weather", { degrees: format.number(Math.round(known.temperature)), kind: t(`kinds.${known.kind}`) })}
                <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="link ml-2 text-[0.9375rem] text-soft">
                  Open-Meteo
                </a>
              </p>
            ) : (
              <>
                <button type="button" onClick={askWeather} aria-disabled={report === "asking"} className="button button-quiet min-h-11 px-4.5 text-[0.9375rem]">
                  <CloudSun aria-hidden className="size-4.5" />
                  {t(report === "asking" ? "asking" : "askWeather")}
                </button>
                <p role="status" className="mt-2 text-sm leading-snug text-soft">
                  {t(report === "failed" ? "noWeather" : "weatherNote")}
                </p>
              </>
            )}
          </div>
        )}
      </div>
      {failed && <Failed />}
      <Controls>
        <button type="button" onClick={() => cross(pin)} className="button button-quiet text-[0.9375rem]">
          <ArrowDownToDot aria-hidden className="size-4.5" />
          {t("cross")}
        </button>
        <SenseCard id="location" sense={location} why={t("why")} privacy={t("privacy")} without={t("without")} />
      </Controls>
    </>
  );
}
