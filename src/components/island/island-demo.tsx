"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { HOURS, SkyMenu, type HourId, type Trouble, type Where } from "@/components/island/sky-menu";
import { SoundMenu } from "@/components/island/sound-menu";
import { Timeline } from "@/components/island/timeline";
import { WorkIcon } from "@/components/island/work-icon";
import { useProgress } from "@/aim/store";
import { dateOf, longestRun, marksOf, RUN, timesOf } from "@/island/plan";
import { drawOcean } from "@/island/ocean";
import type { Island } from "@/island/scene";
import { inkOn, skyAt, under } from "@/island/sky";
import type { Song } from "@/island/song";
import { AIRS, clockAt, coarse, toClock, toSky, type Air, type Kind, type Report } from "@/island/weather";
import { motionFlag } from "@/lib/flag";
import type { Contributions } from "@/lib/github/contributions";
import { whenSettled } from "@/lib/morph";
import { useReducedMotion } from "@/lib/pipo/use-awake";
import { isMissingFile, renew } from "@/lib/renew";
import { cn } from "@/lib/utils";

/** Meia largura e altura do balão, com folga: a borda da tela não corta. */
const TIP_HALF = 118;
const TIP_TALL = 84;

/** O navegador às vezes recusa o 3D por um instante, ou a placa de vídeo cai: quanto esperar antes de cada nova tentativa, em ms. */
const AGAIN = [500, 2000];

/** Até o clima chegar: Brasília, sem horário de verão, em um dia comum. */
const USUAL = { offset: -10_800, sunrise: 6, sunset: 18 };

/** O clima do lugar, ou o de Brasília. A posição já sai daqui arredondada. */
async function askWeather(place: { lat: number; lon: number } | null, signal?: AbortSignal): Promise<Report | null> {
  try {
    const response = await fetch("/api/clima", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(place ?? {}), signal });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

const isNight = (hour: number, { sunrise, sunset }: Pick<Report, "sunrise" | "sunset">) => hour < sunrise || hour >= sunset;

/** O ano do GitHub em uma ilha de blocos, debaixo do céu e do clima de agora. */
export function IslandDemo({ title, start, counts, children }: Pick<Contributions, "start" | "counts"> & { title: string; children: ReactNode }) {
  const t = useTranslations("demos.island");
  const home = useTranslations("home");
  const format = useFormatter();
  const last = counts.length - 1;
  const marks = useMemo(() => marksOf(start, counts), [start, counts]);
  const streak = useMemo(() => longestRun(counts).length, [counts]);
  const sums = useMemo(() => counts.reduce<number[]>((all, count) => [...all, (all.at(-1) ?? 0) + count], []), [counts]);

  const times = useMemo(() => timesOf(counts), [counts]);
  const speed = useRef(1);

  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const balloon = useRef<HTMLDivElement>(null);
  const island = useRef<Island | null>(null);
  const song = useRef<Song | null>(null);
  const { sound, music, soundVolume, musicVolume } = useProgress();
  useEffect(() => song.current?.apply({ sound, music, soundVolume, musicVolume }), [sound, music, soundVolume, musicVolume]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [{ day, playing }, setTime] = useState({ day: last, playing: false });
  const [mark, setMark] = useState<number | null>(null);
  const [tip, setTip] = useState<number | null>(null);
  const [minute, setMinute] = useState<number | null>(null);
  const [picked, setPicked] = useState<HourId>("now");
  const [report, setReport] = useState<Report | null>(null);
  const [peek, setPeek] = useState<Kind | null>(null);
  const [where, setWhere] = useState<Where>("brasilia");
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  /** O que a cena lê a cada quadro, sem esperar o React. */
  const place = useRef<{ day: Pick<Report, "offset" | "sunrise" | "sunset">; air: Air }>({ day: USUAL, air: AIRS.clear });
  /** Cada pedido de clima cancela o anterior: vale a última escolha. */
  const turn = useRef(0);

  const awake = useSyncExternalStore(motionFlag.subscribe, motionFlag.read, () => true);
  const reduced = useReducedMotion();
  const still = useRef(false);
  useLayoutEffect(() => {
    still.current = reduced || !awake;
  }, [awake, reduced]);

  const now = () => toSky(clockAt(Date.now(), place.current.day.offset), place.current.day);
  const paint = (hour: number, ink?: "light" | "dark") => {
    const sky = under(skyAt(hour), place.current.air);
    const node = root.current;
    if (!node) return;
    node.dataset.ink = ink ?? inkOn(sky);
    setMinute(Math.floor(toClock(hour, place.current.day) * 60 + 0.02) % 1440);
  };
  /** Antes de o 3D chegar, o fundo já é o céu e o mar desta hora. */
  const foresee = () => {
    const hour = now();
    paint(hour);
    if (!root.current) return;
    root.current.style.backgroundImage = drawOcean({ hour, air: place.current.air, width: root.current.clientWidth, height: root.current.clientHeight, covered: controls.current?.offsetHeight ?? 0, still: still.current });
  };
  const first = useEffectEvent(foresee);
  useLayoutEffect(() => first(), []);

  /** Leva o céu para outro lugar. O relógio corre até a hora de lá. */
  const settle = (next: Report, travel: boolean) => {
    place.current = { day: next, air: peek ? AIRS[peek] : next.air };
    setReport(next);
    island.current?.setAir(place.current.air);
    // No meio da abertura, desenhar o mar outra vez faria a tela engasgar.
    if (!island.current) void whenSettled().then(() => !island.current && foresee());
    else if (travel && picked === "now") island.current.setHour(null);
  };
  const goHere = () => {
    if (where !== "brasilia") return;
    const mine = ++turn.current;
    const fail = (why: Trouble) => {
      if (mine !== turn.current) return;
      setWhere("brasilia");
      setTrouble(why);
    };
    if (!("geolocation" in navigator)) return fail("failed");
    setWhere("asking");
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const next = await askWeather({ lat: coarse(coords.latitude), lon: coarse(coords.longitude) });
        if (mine !== turn.current) return;
        if (!next) return fail("failed");
        settle(next, true);
        setWhere("here");
        setTrouble(null);
      },
      (error) => fail(error.code === error.PERMISSION_DENIED ? "denied" : "failed"),
      { maximumAge: 600_000, timeout: 12_000 },
    );
  };
  const goBrasilia = async () => {
    const mine = ++turn.current;
    const was = where;
    setWhere("brasilia");
    setTrouble(null);
    if (was !== "here") return;
    const next = await askWeather(null);
    if (mine === turn.current) settle(next ?? { ...USUAL, temperature: NaN, kind: "clear", air: AIRS.clear }, true);
  };
  const begin = useEffectEvent(async (next: Report | null, signal: AbortSignal) => {
    const mine = turn.current;
    // Quem já pediu outro lugar não volta para Brasília.
    if (signal.aborted || mine) return;
    if (next) settle(next, false);
    // Quem já deixou uma vez não precisa apertar de novo. Quem não deixou não vê pergunta nenhuma.
    const allowed = await navigator.permissions?.query({ name: "geolocation" }).catch(() => null);
    if (!signal.aborted && mine === turn.current && allowed?.state === "granted") goHere();
  });
  useEffect(() => {
    const leaving = new AbortController();
    void askWeather(null, leaving.signal).then((next) => begin(next, leaving.signal));
    return () => leaving.abort();
  }, []);

  const tries = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const mount = useEffectEvent((scene: typeof import("@/island/scene"), { createSong }: typeof import("@/island/song"), lost: () => void) => {
    if (!host.current) return;
    host.current.replaceChildren();
    song.current = createSong({ sound, music, soundVolume, musicVolume });
    island.current = scene.mountIsland(host.current, {
      counts,
      marks,
      still: () => still.current,
      covered: () => controls.current?.offsetHeight ?? 0,
      now,
      air: place.current.air,
      on: {
        day(next, running) {
          setTime({ day: next, playing: running });
          if (running) song.current?.film(times[next] / times[last], (times[last] - times[next]) / speed.current);
          else song.current?.rest(next === last);
        },
        hour: paint,
        tip(next) {
          setTip(next?.day ?? null);
          const node = balloon.current;
          if (!next || !node || !host.current) return;
          const x = Math.min(host.current.clientWidth - TIP_HALF, Math.max(TIP_HALF, next.x));
          node.style.translate = `calc(${x}px - 50%) calc(${Math.max(TIP_TALL, next.y - 14)}px - 100%)`;
        },
        ready: () => setState("ready"),
        lost,
      },
    });
  });
  useEffect(() => {
    let left = false;
    let timer: ReturnType<typeof setTimeout>;
    const again = () => {
      if (left) return;
      const wait = AGAIN[tries.current++];
      if (wait === undefined) return setState("failed");
      setState("loading");
      timer = setTimeout(() => setAttempt((count) => count + 1), wait);
    };
    void (async () => {
      try {
        // Baixa durante a abertura, e só monta depois dela: montar trava uns quadros.
        const [scene, song] = await Promise.all([import("@/island/scene"), import("@/island/song"), whenSettled()]);
        if (!left) mount(scene, song, again);
      } catch (error) {
        await renew(error);
        // Arquivo que não veio continua sem vir até recarregar: aí não adianta insistir.
        if (!isMissingFile(error)) again();
        else if (!left) setState("failed");
      }
    })();
    return () => {
      left = true;
      clearTimeout(timer);
      island.current?.dispose();
      island.current = null;
      song.current?.dispose();
      song.current = null;
    };
  }, [attempt]);

  const date = (at: number, year = true) => format.dateTime(dateOf(start, at), { day: "numeric", month: "long", year: year ? "numeric" : undefined, timeZone: "UTC" });
  const count = (at: number) => home("github.count", { count: counts[at] });
  const visit = (next: number | null) => {
    setMark(next);
    island.current?.visit(next);
  };
  const seen = marks.find((one) => one.day === tip);
  const ready = state === "ready";

  return (
    <div ref={root} className="island relative isolate h-full min-h-76 overflow-hidden" data-ink="dark">
      <div ref={host} role="img" aria-label={t("stage")} className={cn("absolute inset-0 touch-none transition-opacity duration-900", ready ? "cursor-grab opacity-100 active:cursor-grabbing" : "opacity-0")} />
      <div aria-hidden className="island-veil pointer-events-none absolute inset-x-0 top-0" />

      <div ref={balloon} aria-hidden className={cn("pointer-events-none absolute left-0 top-0 z-1 w-max rounded-xl bg-ink px-3 py-2 text-center leading-tight text-page transition-opacity duration-150", tip === null && "opacity-0")}>
        {tip !== null && (
          <>
            {seen && <p className="mb-0.5 text-sm font-semibold">{t(`marks.${seen.id}`, { value: seen.value })}</p>}
            <p className={cn("text-sm", !seen && "font-medium")}>{count(tip)}</p>
            <p className="mt-0.5 text-xs opacity-75">{date(tip)}</p>
          </>
        )}
      </div>

      <div className="pointer-events-none relative flex h-full min-h-76 flex-col justify-between gap-4 p-4 sm:p-7">
        <div className="island-text max-w-120 pt-13 lg:pt-0">
          <h1 className="text-[clamp(1.75rem,3.2*var(--vw),2.625rem)] text-balance max-[22.5rem]:text-2xl">{title}</h1>
          <p className="mt-2.5 tabular-nums max-sm:text-[0.9375rem] [@media(height<34rem)]:hidden">
            <strong className="font-medium">{t("total", { count: sums[day] })}</strong>. {streak >= RUN && <span className="max-[22.5rem]:hidden">{t("streak", { count: streak })}</span>}
          </p>
          {children}
          <p role="status" className={cn("mt-2", ready && "sr-only")}>
            {state === "loading" ? t("loading") : state === "failed" ? t("failed") : ""}
          </p>
          {state === "failed" && (
            <button type="button" onClick={() => location.reload()} className="pointer-events-auto mt-4 min-h-11 rounded-full bg-ink px-5 font-medium text-page">
              {t("reload")}
            </button>
          )}
        </div>

        {state !== "failed" && (
          <div ref={controls} className="grid grid-cols-1 gap-2.5">
            <Timeline
              counts={counts}
              day={day}
              playing={playing}
              ready={ready}
              date={date(day, false)}
              count={count(day)}
              onPlay={() => {
                if (day === last) setMark(null);
                island.current?.play();
              }}
              onPause={() => island.current?.pause()}
              onSeek={(next) => {
                setMark(null);
                island.current?.seek(next);
              }}
              onPace={(value) => {
                speed.current = value;
                island.current?.pace(value);
              }}
            />
            <div role="group" aria-label={t("works")} className="island-marks pointer-events-auto -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:-mx-7 sm:px-7">
              {marks.map(({ id, value, work, day: when }) => (
                <button key={when} type="button" disabled={!ready} aria-pressed={mark === when} onClick={() => visit(mark === when ? null : when)} className="island-chip">
                  <span className="island-art">
                    <WorkIcon work={work} className="size-full" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{t(`marks.${id}`, { value })}</span>
                    <span className="block truncate text-sm opacity-75">{id === "busiest" ? t("onDay", { date: date(when, false), count: counts[when] }) : date(when, false)}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {state !== "failed" && (
        <div className="absolute left-3 top-3.5 z-2 flex gap-2 max-[22.5rem]:gap-1.5 sm:left-6 sm:top-5.5 lg:left-auto lg:right-20">
          <SkyMenu
            ready={ready}
            time={minute === null ? null : format.dateTime(new Date(Date.UTC(2026, 0, 1, 0, minute)), { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" })}
            night={minute !== null && isNight(minute / 60, report ?? USUAL)}
            temperature={report && Number.isFinite(report.temperature) ? report.temperature : null}
            kind={report?.kind ?? null}
            peek={peek}
            hour={picked}
            where={where}
            trouble={trouble}
            onHour={(id) => {
              setPicked(id);
              visit(null);
              island.current?.setHour(HOURS.find((one) => one.id === id)!.hour);
            }}
            onPeek={(kind) => {
              setPeek(kind);
              place.current.air = kind ? AIRS[kind] : (report?.air ?? AIRS.clear);
              island.current?.setAir(place.current.air);
            }}
            onBrasilia={goBrasilia}
            onHere={goHere}
          />
          <SoundMenu ready={ready} />
        </div>
      )}
    </div>
  );
}
