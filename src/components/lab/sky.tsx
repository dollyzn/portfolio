"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, MoveRight } from "lucide-react";
import { Marcellus } from "next/font/google";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { toneNow, useStill, useTone } from "@/components/lab/use-tone";
import { keepCanvas } from "@/lab/keep";
import { onScreen, openFacing } from "@/lab/senses/facing";
import { askPlace } from "@/lab/senses/place";
import { CITIES, cityOf, offsetOf } from "@/lab/sky/cities";
import { mountDome, type Atlas, type Inks, type Seen } from "@/lab/sky/dome";
import { BODIES, lightMinutes, type BodyId, type Place } from "@/lab/sky/heavens";
import { lightOfStar } from "@/lab/sky/light";
import { declination } from "@/lab/sky/north";
import { createSpeaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const marcellus = Marcellus({ subsets: ["latin", "latin-ext"], weight: "400", preload: false });
const INKS: Record<"light" | "dark", Inks> = {
  light: { sky: ["#0f5fc4", "#2f8be6", "#a9dcff"], ground: "#0b3d7aee", wind: "#d9efff", ink: "#ffffff", line: "#fff4b8", milk: "#ffffff", stars: ["#ffffff", "#ffffff", "#fffdf0", "#fff3cc", "#ffe2b8"], moon: "#ffffff", shade: "#1a63bb" },
  dark: { sky: ["#03080d", "#07202b", "#1d5560"], ground: "#010507ee", wind: "#8fc3c4", ink: "#eaf6f3", line: "#ffc978", milk: "#a8d8dc", stars: ["#a9c8ff", "#dfe9ff", "#fffaf0", "#ffdfae", "#ffb27d"], moon: "#fbf6e6", shade: "#17333c" },
};
const DAY = 86_400_000;
/** Mexeu mais que isto, em pixels, foi para girar, e não para escolher. */
const DRAG = 7;
const isDay = (value: string) => /^(19|20)\d\d-\d\d-\d\d$/.test(value);

export default function SkyLab() {
  const t = useTranslations("lab.items.sky");
  const format = useFormatter();
  const pt = useLocale() === "pt";
  const host = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [opened] = useState(() => Date.now());
  const [now, setNow] = useState(opened);
  const [city, setCity] = useState(() => cityOf(Intl.DateTimeFormat().resolvedOptions().timeZone, opened));
  const [here, setHere] = useState<Place | null>(null);
  /** Quantos dias e minutos a pessoa andou no tempo. */
  const [days, setDays] = useState(0);
  const [shift, setShift] = useState(0);
  const [seen, setSeen] = useState<Seen | null>(null);
  const [atlas, setAtlas] = useState<Atlas | null>(null);
  const grips = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const chime = useRef<(heights: number[]) => void>(() => {});
  const wake = useRef(() => {});
  const visited = useRef(0);

  const spot = CITIES[city];
  const place = useMemo(() => here ?? { lat: spot[2], lon: spot[3] }, [here, spot]);
  const zone = here ? Intl.DateTimeFormat().resolvedOptions().timeZone : spot[4];
  const time = now + days * DAY + shift * 60_000;
  const names = Object.fromEntries(BODIES.map((id) => [id, t(`bodies.${id}`)])) as Record<BodyId, string>;

  const motion = useSense((opening) => openFacing(opening, { absolute: true }), {
    onStart(compass) {
      if (compass.north) engine.current?.trust(declination(place.lat, place.lon, new Date(now).getFullYear()));
      else engine.current?.align(compass.facing);
    },
  });
  const read = useRef(motion.read);
  useEffect(() => {
    read.current = motion.read;
  });

  const { engine, failed } = useEngine(host, async (node) => {
    const [answer] = await Promise.all([
      fetch("/lab/ceu.json"),
      // Onde falta a fonte reserva, a espera dá erro mesmo com a principal pronta.
      document.fonts.load(`20px ${marcellus.style.fontFamily}`).catch(() => {}),
    ]);
    if (!answer.ok) throw new Error("estrelas");
    const stars: Atlas = await answer.json();
    setAtlas(stars);
    const speaker = createSpeaker(0.7);
    wake.current = () => void speaker.wake();
    // Cada constelação é uma caixinha de música: estrela mais alta, nota mais aguda.
    chime.current = (heights) => {
      const sound = speaker.now;
      if (!sound) return;
      const { audio, out } = sound;
      const scale = [0, 2, 4, 7, 9];
      heights.filter((_, at) => heights.length < 10 || at % Math.ceil(heights.length / 9) === 0).forEach((height, at) => {
        const step = Math.round(height * 13);
        const pitch = 392 * 2 ** ((scale[step % 5] + 12 * Math.floor(step / 5)) / 12);
        const begin = audio.currentTime + 0.05 + at * 0.13;
        const gain = audio.createGain();
        gain.gain.setValueAtTime(0.0001, begin);
        gain.gain.exponentialRampToValueAtTime(0.13, begin + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, begin + 1.7);
        gain.connect(out);
        for (const [times, loud] of [[1, 1], [3.01, 0.16]]) {
          const voice = audio.createOscillator();
          const own = audio.createGain();
          voice.frequency.value = pitch * times;
          own.gain.value = loud;
          voice.connect(own).connect(gain);
          voice.start(begin);
          voice.stop(begin + 1.8);
        }
      });
    };
    const dome = mountDome(node, stars, {
      inks: INKS[toneNow()],
      font: marcellus.style.fontFamily,
      still,
      place,
      time,
      pt,
      winds: t("windsShort").split(" "),
      bodyNames: names,
      hold() {
        const compass = read.current();
        return compass && onScreen(compass.facing, screen.orientation?.angle ?? 0);
      },
      onFocus: setSeen,
      onSpot(x, y, shown) {
        const tag = label.current;
        if (!tag) return;
        const half = tag.offsetWidth / 2;
        const inner = Math.min(node.clientWidth - half - 12, Math.max(half + 12, x));
        tag.style.opacity = shown ? "1" : "0";
        // Não cabe entre o astro e o rodapé? Vai para cima dele.
        const floor = document.querySelector<HTMLElement>(".lab-dock")?.getBoundingClientRect().top ?? node.clientHeight;
        const low = y > 330 && y + 34 + tag.offsetHeight > (node.clientWidth < 768 ? floor : node.clientHeight) - 8;
        tag.style.transform = `translate(${inner - half}px, ${low ? y - 34 - tag.offsetHeight : y + 34}px)`;
        tag.parentElement!.style.setProperty("--ring", `translate(${x}px, ${y}px)`);
      },
      onFigure: (heights) => chime.current(heights),
    });
    return {
      ...dome,
      stop() {
        dome.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(INKS[tone]), [engine, tone]);
  useEffect(() => engine.current?.go({ place, time }), [engine, place, time]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const location = useSense<Place & { stop(): void }>(async (opening) => ({ ...(await askPlace(opening)), stop: () => {} }), {
    onStart: ({ lat, lon }) => setHere({ lat, lon }),
    onStop: () => setHere(null),
  });

  useEffect(() => {
    const node = host.current;
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as Element).closest("input, select")) return;
      const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[event.key];
      if (step) engine.current?.drag(step[0], step[1]);
      else if (event.key === "+" || event.key === "=") engine.current?.zoom(0.85);
      else if (event.key === "-") engine.current?.zoom(1.18);
      else return;
      event.preventDefault();
      wake.current();
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      engine.current?.zoom(1.0014 ** event.deltaY);
    };
    addEventListener("keydown", onKey);
    node?.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      removeEventListener("keydown", onKey);
      node?.removeEventListener("wheel", onWheel);
    };
  }, [engine]);

  const visit = () => {
    wake.current();
    const sky = engine.current;
    if (!sky) return;
    const above = sky.up().filter(({ altitude }) => altitude > 0).map(({ id }) => id);
    const list = above.length ? above : BODIES;
    const current = seen?.kind === "body" ? list.indexOf(seen.id as never) : -1;
    visited.current = current === -1 ? visited.current % list.length : (current + 1) % list.length;
    sky.visit(list[visited.current]);
  };

  const date = (value: number, options: Pick<Intl.DateTimeFormatOptions, "hour" | "minute" | "hourCycle" | "dateStyle">) => format.dateTime(new Date(value), { timeZone: zone, ...options });
  const clock = date(time, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  /** A data no lugar escolhido, do jeito que o campo de data entende. */
  const dayText = (value: number) => new Date(value + offsetOf(zone, value) * 60_000).toISOString().slice(0, 10);
  const where = here ? t("here") : spot[pt ? 0 : 1];
  const winds = t("winds").split(", ");

  let title = "";
  let fact = "";
  let height = "";
  if (seen && atlas) {
    title = seen.kind === "body" ? names[seen.id] : atlas.names.find(([id]) => id === seen.id)![pt ? 1 : 2];
    height = seen.altitude > 0 ? t("up", { degrees: Math.round(seen.altitude), wind: winds[Math.round(seen.azimuth / 45) % 8] }) : t("down");
    if (seen.kind === "body") {
      const minutes = lightMinutes(seen.body);
      fact = seen.id === "moon" ? t("moonlight") : minutes < 90 ? t("minutes", { minutes: Math.round(minutes) }) : t("hours", { hours: format.number(minutes / 60, { maximumFractionDigits: 1 }) });
    } else {
      const light = lightOfStar(seen.id, new Date(time).getFullYear());
      if (light) fact = t("years", { left: String(light.left) });
    }
  }

  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        className="lab-stage cursor-grab active:cursor-grabbing"
        onPointerDown={(event) => {
          wake.current();
          event.currentTarget.setPointerCapture(event.pointerId);
          if (!grips.current.size) moved.current = 0;
          grips.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        }}
        onPointerMove={(event) => {
          const { clientX: x, clientY: y, pointerId, pointerType, currentTarget } = event;
          const held = grips.current.get(pointerId);
          if (!held) {
            const box = currentTarget.getBoundingClientRect();
            return engine.current?.hover(x - box.left, y - box.top, pointerType === "mouse");
          }
          const others = [...grips.current].filter(([id]) => id !== pointerId).map(([, spot]) => spot);
          moved.current += Math.hypot(x - held.x, y - held.y);
          if (others.length) {
            // Dois dedos: aproxima e afasta.
            const [before, after] = [Math.hypot(held.x - others[0].x, held.y - others[0].y), Math.hypot(x - others[0].x, y - others[0].y)];
            if (after > 10) engine.current?.zoom(before / after);
          } else if (moved.current > DRAG) engine.current?.drag(x - held.x, y - held.y);
          grips.current.set(pointerId, { x, y });
        }}
        onPointerUp={(event) => {
          grips.current.delete(event.pointerId);
          if (moved.current > DRAG) return;
          const box = event.currentTarget.getBoundingClientRect();
          engine.current?.pick(event.clientX - box.left, event.clientY - box.top);
        }}
        onPointerCancel={({ pointerId }) => grips.current.delete(pointerId)}
        onPointerLeave={() => engine.current?.hover(0, 0, false)}
      />
      <div className="lab-sky-spot">
        <span aria-hidden className="lab-sky-ring" data-on={Boolean(title) || undefined} />
        <div ref={label} role="status" className="lab-sky-tag">
          {title && (
            <>
              <p className={cn(marcellus.className, "text-2xl leading-tight")}>{title}</p>
              <p className="text-[0.9375rem] leading-snug">{height}</p>
              {fact && <p className="lab-sky-fact text-[0.9375rem] leading-snug text-soft">{fact}</p>}
            </>
          )}
        </div>
      </div>
      <div className="lab-sky-head">
        <label className="block">
          <span className="text-[0.9375rem]">{t("over")}</span>
          <select
            value={here ? "here" : city}
            onChange={({ target }) => {
              if (here) location.stop();
              setCity(Number(target.value));
            }}
            className={cn(marcellus.className, "lab-sky-city")}
          >
            {here && <option value="here">{where}</option>}
            {CITIES.map((one, at) => (
              <option key={one[0]} value={at}>
                {one[pt ? 0 : 1]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-2.5 text-[0.9375rem]">
          <input
            type="date"
            aria-label={t("day")}
            title={t("day")}
            min="1900-01-01"
            max="2099-12-31"
            value={dayText(time)}
            onChange={({ target: { value } }) => {
              if (isDay(value)) setDays((before) => before + Math.round((Date.parse(value) - Date.parse(dayText(time))) / DAY));
            }}
            className="lab-sky-day"
          />
          <time className="tabular-nums">{clock}</time>
          {(days !== 0 || shift !== 0) && (
            <button
              type="button"
              onClick={() => {
                setDays(0);
                setShift(0);
              }}
              className="min-h-11 underline underline-offset-4"
            >
              {t("now")}
            </button>
          )}
        </div>
      </div>
      {failed && <Failed />}
      <Controls>
        <div className="flex w-full gap-2 md:max-w-[29rem]">
        <label className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-full border border-line bg-raised px-5 text-[0.9375rem]">
          <span className="shrink-0">{t("hour")}</span>
          <input type="range" min={-720} max={720} step={5} value={shift} aria-valuetext={clock} onChange={({ target }) => setShift(Math.abs(Number(target.value)) < 12 ? 0 : Number(target.value))} className="w-full min-w-0 accent-(--accent)" />
        </label>
        <button
          type="button"
          onClick={() => {
            const shot = engine.current?.photo([t("caption", { where }), `${date(time, { dateStyle: "long" })}, ${clock}`]);
            if (shot) void keepCanvas(shot, `${t("file")}.png`);
          }}
          className="icon-button size-12 shrink-0 border border-line bg-raised hover:border-quiet"
        >
          <Download aria-hidden className="size-4.5" />
          <span className="sr-only">{t("save")}</span>
        </button>
        <button type="button" onClick={visit} className="button button-primary shrink-0 text-[0.9375rem] max-md:size-12 max-md:p-0">
          <MoveRight aria-hidden className="size-4.5" />
          <span className="max-md:sr-only">{t("visit")}</span>
        </button>
        </div>
        <SenseCard id="motion" sense={motion} why={t("motionWhy")} privacy={t("motionPrivacy")} without={t("without")} folded />
        <SenseCard id="location" sense={location} why={t("why")} privacy={t("privacy")} without={t("without")} folded />
      </Controls>
    </>
  );
}
