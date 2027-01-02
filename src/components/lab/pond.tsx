"use client";

import { useEffect, useRef, useState } from "react";
import { AppWindow, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Columns2, Maximize, Move, Wheat } from "lucide-react";
import { Shippori_Mincho } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { Pairing } from "@/components/lab/pairing";
import { useEngine } from "@/components/lab/use-engine";
import { useLink } from "@/components/lab/use-link";
import { useStill, useTone } from "@/components/lab/use-tone";
import { Xray } from "@/components/lab/xray";
import { mountLake, type Census } from "@/lab/pond/lake";
import { mountFarLake } from "@/lab/pond/far";
import type { Fish } from "@/lab/pond/pond";
import type { Side } from "@/lab/pond/seam";
import { createTwin, readMail, type Count, type Mail, type Twin } from "@/lab/pond/twin";
import type { Water } from "@/lab/pond/water";
import { drawChart, type Road } from "@/lab/pond/xray";
import { breeze, createSpeaker, type Speaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const brush = Shippori_Mincho({ subsets: ["latin"], weight: "700", preload: false });

const WATERS: Record<"light" | "dark", Water> = {
  light: { deep: "#0c5a6b", shallow: "#2fa39b", stone: "#7cc4a8", light: "#f2ffe0", shade: "#06303f", paper: "#f3e9d6", greens: { pad: "#3f8f4a", rim: "#7cc062", vein: "#6fb35c", petal: "#ffd3e0", heart: "#ffc531" } },
  dark: { deep: "#03111f", shallow: "#0b3a52", stone: "#1d5a66", light: "#7fb8ff", shade: "#01060c", paper: "#100d14", greens: { pad: "#17463c", rim: "#2c6e5a", vein: "#27614f", petal: "#e9d5ff", heart: "#ffd86b" } },
};
/** Escala japonesa, para cada peixe que troca de janela. */
const KOTO = [0, 1, 5, 7, 8, 12, 13, 17];
/** A janela que esta página abriu, e não a que a pessoa já tinha. */
const SECOND = "segunda";

const note = (speaker: Speaker, from: number, to: number, volume: number, long: number, type: OscillatorType) => {
  const sound = speaker.now;
  if (!sound) return;
  const at = sound.audio.currentTime;
  const gain = sound.audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
  const voice = sound.audio.createOscillator();
  voice.type = type;
  voice.frequency.setValueAtTime(from, at);
  voice.frequency.exponentialRampToValueAtTime(to, at + long * 0.4);
  voice.connect(gain).connect(sound.out);
  voice.start(at);
  voice.stop(at + long);
};
const plop = (speaker: Speaker) => note(speaker, 420, 1150, 0.16, 0.13, "sine");
/** Uma nota para cada peixe que troca de tela: mais aguda para quem chega. */
const koto = (speaker: Speaker, into: boolean) => {
  const pitch = 220 * 2 ** (KOTO[Math.floor(Math.random() * KOTO.length)] / 12) * (into ? 2 : 1);
  note(speaker, pitch * 1.01, pitch, into ? 0.11 : 0.05, 1.6, "triangle");
};
/** O som da água correndo, a partir do primeiro toque. */
const streamOf = (speaker: Speaker) => {
  let stream: ReturnType<typeof breeze> | undefined;
  return () => {
    stream ??= breeze(speaker.wake(), "bandpass", 900, 0.6);
    stream.gain.gain.value = 0.012;
  };
};

/** O lago deste computador, dividido entre as janelas abertas nele. */
function NearLake({ seed, whole }: { /** Os peixes de quem acabou de desligar o outro aparelho. */ seed: Fish[] | null; whole: boolean }) {
  const t = useTranslations("lab.items.pond");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const second = new URLSearchParams(location.search).has(SECOND);
  // No celular não existe uma janela ao lado da outra: as duas ficam na mesma tela.
  const [alone] = useState(() => !matchMedia("(pointer: fine) and (min-width: 48rem)").matches && !second);
  const [split, setSplit] = useState(alone && !whole);
  const [blocked, setBlocked] = useState(false);
  const [census, setCensus] = useState<Census>({ here: 0, there: 0, windows: 1, covered: false });
  const wake = useRef(() => {});

  const { engine, failed } = useEngine(host, (node) => {
    const speaker = createSpeaker(0.7);
    wake.current = streamOf(speaker);
    const lake = mountLake(node, {
      water: WATERS[tone],
      still,
      panes: split,
      seed,
      room: () => ({ top: 72, bottom: (document.querySelector<HTMLElement>(".lab-dock")?.offsetHeight ?? 200) + 28 }),
      onCensus: setCensus,
      onCross: (into) => koto(speaker, into),
      onDrop: () => plop(speaker),
    });
    return {
      ...lake,
      stop() {
        lake.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(WATERS[tone]), [engine, tone]);
  useEffect(() => engine.current?.split(split), [engine, split]);
  useEffect(() => {
    if (!second) return;
    document.documentElement.dataset.labSecond = "";
    return () => void delete document.documentElement.dataset.labSecond;
  }, [second]);

  const openSecond = () => {
    wake.current();
    const { availWidth, availHeight } = screen;
    const [left, top] = [(screen as { availLeft?: number }).availLeft ?? 0, (screen as { availTop?: number }).availTop ?? 0];
    const [width, height] = [Math.min(600, Math.round(availWidth * 0.36)), Math.min(720, Math.round(availHeight * 0.7))];
    const opened = window.open(`${location.pathname}?${SECOND}`, `nsantos-lab-${SECOND}`, `popup,width=${width},height=${height},left=${left + availWidth - width - 40},top=${top + 90}`);
    setBlocked(!opened);
    setSplit(!opened);
  };

  const together = census.windows > 1 && !census.covered;
  return (
    <>
      <div ref={host} role="img" aria-label={t(split ? "sceneSplit" : "scene")} className="lab-stage" onPointerUp={() => wake.current()} />
      {failed && <Failed />}
      <Xray
        caption={t("xray.caption")}
        draw={(pen) => {
          const chart = engine.current?.chart();
          if (chart) drawChart(pen, chart, null);
        }}
      />
      <Controls>
        <div className="lab-pond-plate">
          <p className={cn(brush.className, "flex items-baseline gap-2 text-[2.5rem] leading-none tabular-nums")}>
            {census.here}
            {together && (
              <>
                <span className="text-xl text-soft">+</span>
                {census.there}
              </>
            )}
          </p>
          <p className={cn("mt-1 max-w-[17rem] text-[0.9375rem] leading-snug text-soft", split && "max-sm:sr-only")}>
            {t(split ? "countSplit" : census.covered ? (second ? "dragMe" : "covered") : together ? "countBoth" : second ? "lost" : "count")}
          </p>
          {blocked && (
            <p role="alert" className="mt-1 max-w-[17rem] text-[0.9375rem] leading-snug">
              {t("blocked")}
            </p>
          )}
        </div>
        {!second && !alone && (
          <button type="button" onClick={openSecond} className="button button-primary text-[0.9375rem]">
            <AppWindow aria-hidden className="size-4.5" />
            {t("open")}
          </button>
        )}
        {!second && !alone && (
          <button type="button" onClick={() => setSplit(!split)} className="button button-quiet text-[0.9375rem]">
            {split ? <Maximize aria-hidden className="size-4.5" /> : <Columns2 aria-hidden className="size-4.5" />}
            {t(split ? "whole" : "split")}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            wake.current();
            engine.current?.feed();
          }}
          className="button button-quiet text-[0.9375rem]"
        >
          <Wheat aria-hidden className="size-4.5" />
          {t("feed")}
        </button>
      </Controls>
    </>
  );
}

const ARROWS: [Side, typeof ArrowUp][] = [["left", ArrowLeft], ["top", ArrowUp], ["bottom", ArrowDown], ["right", ArrowRight]];

/** O lago deste aparelho, encostado no de outro. */
function FarLake({ twin, now, linked, road }: { twin: Twin; now(): number; /** O outro está ouvindo agora. */ linked: boolean; /** Por onde os recados vão agora, e quanto demoram. */ road(): { path: Road["path"]; round: number | null } }) {
  const t = useTranslations("lab.items.pond");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [count, setCount] = useState<Count>(twin.count);
  const [moving, setMoving] = useState(false);
  const wake = useRef(() => {});
  const { engine, failed } = useEngine(host, (node) => {
    const speaker = createSpeaker(0.7);
    wake.current = streamOf(speaker);
    const lake = mountFarLake(node, { twin, water: WATERS[tone], still, now, onCount: setCount, onCross: (into) => koto(speaker, into), onDrop: () => plop(speaker) });
    return {
      ...lake,
      stop() {
        lake.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(WATERS[tone]), [engine, tone]);

  const { seam, opening, placed } = count;
  const upright = seam.mine === "left" || seam.mine === "right";
  // A costura conta a partir do meio do lado, no sentido do relógio.
  const from = seam.mine === "left" || seam.mine === "bottom" ? -opening[1] : opening[0];
  const asking = linked && (!placed || moving);
  return (
    <>
      <div ref={host} role="img" aria-label={t("sceneFar")} className="lab-stage" data-here={count.here} data-passing={count.passing} data-there={count.there} data-seam={seam.mine} onPointerUp={() => wake.current()} />
      {linked && <div aria-hidden className="lab-pond-seam" data-side={seam.mine} data-asking={asking || undefined} style={{ [upright ? "top" : "left"]: `calc(50% + ${from}px)`, [upright ? "height" : "width"]: opening[1] - opening[0] }} />}
      {failed && <Failed />}
      <Xray
        caption={t(linked ? "xray.far" : "xray.caption")}
        draw={(pen) => {
          const chart = engine.current?.chart();
          if (!chart) return;
          const { path, round } = road();
          drawChart(pen, chart, { path, label: path ? t(`xray.${path}`, { ms: Math.max(1, Math.round(round ?? 1)) }) : t("xray.none"), here: t("xray.here"), there: t("xray.there"), server: t("xray.server") });
        }}
      />
      <Controls>
        <div className="lab-pond-plate">
          <p className={cn(brush.className, "flex items-baseline gap-2 text-[2.5rem] leading-none tabular-nums")}>
            {count.here}
            {linked && (
              <>
                <span className="text-xl text-soft">+</span>
                {count.there + count.passing}
              </>
            )}
          </p>
          <p className={cn("mt-1 max-w-[17rem] text-[0.9375rem] leading-snug text-soft", linked && "max-sm:sr-only")}>{t(linked ? "countFar" : "countOne")}</p>
        </div>
        {asking ? (
          <section aria-label={t("sides")} className="lab-pond-plate max-w-[22rem] text-[0.9375rem] leading-snug">
            <p className="pointer-fine:hidden">{t("swipe")}</p>
            <p className="pointer-coarse:hidden">{t("where")}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ARROWS.map(([side, Arrow]) => (
                <button
                  key={side}
                  type="button"
                  aria-pressed={seam.mine === side}
                  onClick={() => {
                    twin.place(side);
                    setMoving(false);
                  }}
                  className="button button-quiet min-h-11 px-3.5 aria-pressed:border-ink"
                >
                  <Arrow aria-hidden className="size-4.5" />
                  {t(`side.${side}`)}
                </button>
              ))}
            </div>
          </section>
        ) : (
          linked && (
            <button type="button" onClick={() => setMoving(true)} className="button button-quiet text-[0.9375rem]">
              <Move aria-hidden className="size-4.5" />
              {t("move")}
            </button>
          )
        )}
        <button
          type="button"
          onClick={() => {
            wake.current();
            engine.current?.feed();
          }}
          className="button button-quiet text-[0.9375rem]"
        >
          <Wheat aria-hidden className="size-4.5" />
          <span className={cn(linked && "max-sm:sr-only")}>{t("feed")}</span>
        </button>
      </Controls>
    </>
  );
}

export default function PondLab() {
  const t = useTranslations("lab.items.pond");
  const second = new URLSearchParams(location.search).has(SECOND);
  const still = useStill();
  const held = useRef<Twin | null>(null);
  const [lake, setLake] = useState<{ twin: Twin; turn: number } | null>(null);
  const [seed, setSeed] = useState<Fish[] | null>(null);
  const pair = useLink<Mail>({
    toy: "lago",
    read: readMail,
    onMeet(first) {
      const stage = document.querySelector(".lab-stage");
      const size = { width: Math.max(200, stage?.clientWidth ?? innerWidth), height: Math.max(200, stage?.clientHeight ?? innerHeight) };
      const made = createTwin({
        first,
        size,
        still,
        // Quem se encontra de novo com outro aparelho continua com os mesmos peixes.
        shoal: held.current?.own.toSorted((a, b) => a.id - b.id),
        send: (mail) => void pair.read()?.send(mail),
        cast: (mail) => pair.read()?.cast(mail),
        now: () => pair.read()?.now() ?? performance.now(),
        up: () => pair.read()?.view.state === "on",
      });
      held.current = made;
      made.greet();
      setLake((old) => ({ twin: made, turn: (old?.turn ?? 0) + 1 }));
    },
    onHear: (mail) => held.current?.hear(mail),
    onPart: () => held.current?.part(),
  });
  const { state } = pair.view;
  // Desligou de propósito: o lago volta a ser só deste aparelho.
  const far = state === "off" ? null : lake;
  const leave = () => {
    setSeed(held.current ? [...held.current.own] : null);
    held.current = null;
    setLake(null);
    pair.leave();
  };
  return (
    <>
      {far ? <FarLake key={far.turn} twin={far.twin} now={() => pair.read()?.now() ?? performance.now()} linked={state === "on" || state === "away"} road={() => ({ path: pair.view.path, round: pair.read()?.stats().round ?? null })} /> : <NearLake key="perto" seed={seed} whole={!!pair.invite || !!seed} />}
      {!second && (
        <Controls>
          <Pairing pair={{ ...pair, leave }} why={t("why")} />
        </Controls>
      )}
    </>
  );
}
