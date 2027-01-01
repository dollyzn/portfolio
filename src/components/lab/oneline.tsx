"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Download, FastForward, ImageUp, PenLine, RotateCcw } from "lucide-react";
import { Reenie_Beanie } from "next/font/google";
import { useFormatter, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useDock } from "@/components/lab/use-dock";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createSpeaker } from "@/lab/audio/speaker";
import { keep, keepCanvas } from "@/lab/keep";
import { faceLine, nobody } from "@/lab/oneline/face";
import { mountPaper, PACE, type Live, type Paint, type Paper } from "@/lab/oneline/paper";
import { draw, metresOf, SHEET, sit, svgOf, thumbOf, type Drawings } from "@/lab/oneline/portrait";
import { createScratch } from "@/lab/oneline/scratch";
import { STYLES, type Style } from "@/lab/oneline/sketch";
import { adviceOf, steady, unlens, type Advice } from "@/lab/oneline/steady";
import { lengthOf } from "@/lab/oneline/thread";
import { openReader, type Point } from "@/lab/senses/reader";
import { openWatcher } from "@/lab/senses/watcher";
import { cn } from "@/lib/utils";

const scrawl = Reenie_Beanie({ subsets: ["latin"], weight: "400", preload: false });

const PAINT: Record<"light" | "dark", Paint> = {
  light: { page: "#f7f4ea", ink: "#1d3fbb", rule: "#d5e0ea", margin: "#eeb3ae", pen: "rgb(29 63 187 / 0.22)", tip: "#c9a24a" },
  dark: { page: "#0f1430", ink: "#dfe6ff", rule: "#1c2450", margin: "#5b2f52", pen: "rgb(223 230 255 / 0.22)", tip: "#c9a24a" },
};
/** Maior que isto, a foto só pesa: o desenho sai de uma folha pequena. */
const LARGEST = 1100;
/** Quantos quadros viram um retrato: um pouco mais de meio segundo. */
const FRAMES = 14;
/** As caras que o rosto de ninguém sabe fazer. */
const FACES = [{ smile: 0.15, gape: 0 }, { smile: 0.95, gape: 0 }, { smile: -0.3, gape: 1 }, { smile: -0.75, gape: 0 }] as const;

type Gauge = { paint: CanvasRenderingContext2D | null; at: number; light: [number, number] | null };
/** O claro de cada metade do rosto, lido quatro vezes por segundo em uma cópia de poucos pontos. */
function lightOn(meter: Gauge, face: Point[], video: HTMLVideoElement) {
  const now = performance.now();
  if (now - meter.at < 250) return meter.light;
  meter.at = now;
  meter.paint ??= Object.assign(document.createElement("canvas"), { width: 16, height: 8 }).getContext("2d", { willReadFrequently: true });
  if (!meter.paint) return null;
  const [left, right, top, low] = [Math.min(face[234].x, face[454].x), Math.max(face[234].x, face[454].x), face[151].y, face[17].y];
  meter.paint.drawImage(video, left * video.videoWidth, top * video.videoHeight, (right - left) * video.videoWidth, (low - top) * video.videoHeight, 0, 0, 16, 8);
  const { data } = meter.paint.getImageData(0, 0, 16, 8);
  const halves: [number, number] = [0, 0];
  for (let at = 0; at < 128; at++) halves[at % 16 < 8 ? 0 : 1] += (data[at * 4] * 0.3 + data[at * 4 + 1] * 0.59 + data[at * 4 + 2] * 0.11) / 255 / 64;
  return (meter.light = halves);
}

export default function OnelineLab() {
  const t = useTranslations("lab.items.oneline");
  const format = useFormatter();
  const host = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const tone = useTone();
  const still = useStill();
  const paper = useRef<Paper | null>(null);
  const scratch = useRef<ReturnType<typeof createScratch> | null>(null);
  const seen = useRef<{ face: Point[]; ratio: number } | null>(null);
  const shown = useRef<Point[] | null>(null);
  const frames = useRef<Point[][]>([]);
  const gauge = useRef<Gauge>({ paint: null, at: 0, light: null });
  const doll = useRef({ x: 0, y: 0, yaw: 0.3, pitch: 0, smile: 0, gape: 0, face: 0, clock: 0, wink: 2, wild: 0 });
  const work = useRef<AbortController | null>(null);
  const [drawn, setDrawn] = useState<Drawings | null>(null);
  const [look, setLook] = useState<Style>("loose");
  const [phase, setPhase] = useState<"open" | "reading" | "drawing" | "done">("open");
  const [part, setPart] = useState(0);
  const [count, setCount] = useState(0);
  const [extra, setExtra] = useState(1);
  const [advice, setAdvice] = useState<Advice | "lost">("lost");
  const [byCamera, setByCamera] = useState(false);
  const [broken, setBroken] = useState(false);

  const camera = useSense(
    (opening) =>
      openWatcher("portrait", opening, ([face], _, video) => {
        seen.current = face ? { face, ratio: video.videoWidth / video.videoHeight } : null;
        frames.current = face ? [...frames.current.slice(1 - FRAMES), face] : [];
        setAdvice(face ? adviceOf(face, lightOn(gauge.current, face, video)) : "lost");
      }, setExtra),
    {
      onStart: () => again(),
      onStop() {
        seen.current = shown.current = null;
        frames.current = [];
        setAdvice("lost");
        setCount(0);
      },
    },
  );
  const watched = camera.state === "on";
  const found = advice !== "lost";
  const line = drawn?.[look].line ?? null;

  const again = () => {
    work.current?.abort();
    paper.current?.clear();
    setPhase("open");
    setDrawn(null);
    setBroken(false);
  };
  const trace = async (who: ReturnType<typeof sit>) => {
    work.current?.abort();
    const mine = new AbortController();
    work.current = mine;
    try {
      const three = await draw(who, mine.signal);
      if (mine.signal.aborted) return;
      if (three.loose.line.length < 40) throw new Error("vazio");
      setDrawn(three);
      setPhase("drawing");
      paper.current?.trace(three[look], PACE[look]);
    } catch {
      if (mine.signal.aborted) return;
      again();
      setBroken(true);
    }
  };
  const shoot = async () => {
    const eye = camera.read();
    if (!eye || !seen.current) return;
    setPhase("reading");
    setByCamera(true);
    // Vários quadros viram um rosto só: nem tremor, nem olho fechado.
    const before = frames.current;
    const image = await createImageBitmap(eye.video);
    const { groups, mask } = await eye.reader.cut(await createImageBitmap(image));
    const face = groups[0] ?? before.at(-1);
    const who = sit(image, face && unlens(steady(before, face), image.width, image.height), mask, true);
    image.close();
    // A foto já está no papel: a câmera não tem mais o que fazer.
    camera.stop();
    await trace(who);
  };
  const showFile = async (chosen: Blob | undefined) => {
    if (!chosen) return;
    scratch.current?.wake();
    camera.stop();
    again();
    setPhase("reading");
    setByCamera(false);
    const mine = new AbortController();
    work.current = mine;
    try {
      const whole = await createImageBitmap(chosen);
      const size = Math.min(1, LARGEST / Math.max(whole.width, whole.height));
      const image = await createImageBitmap(whole, { resizeWidth: Math.round(whole.width * size), resizeHeight: Math.round(whole.height * size), resizeQuality: "high" });
      whole.close();
      // Sem o modelo dá para desenhar: só não dá para separar a pessoa do fundo.
      const reader = await openReader("portrait", { signal: mine.signal, progress: (value) => setPart(value * 0.7) }, undefined, (value) => setPart(0.7 + value * 0.3)).catch(() => null);
      if (mine.signal.aborted) return;
      const { groups, mask } = reader ? await reader.cut(await createImageBitmap(image)) : { groups: [], mask: null };
      reader?.stop();
      if (mine.signal.aborted) return;
      const who = sit(image, groups[0], mask, false);
      image.close();
      await trace(who);
    } catch {
      if (mine.signal.aborted) return;
      setPhase("open");
      setBroken(true);
    }
  };
  useEffect(() => () => work.current?.abort(), []);

  // Três segundos para largar o botão e olhar para a câmera.
  const click = useEffectEvent(() => {
    if (count > 1) return setCount(count - 1);
    setCount(0);
    void shoot();
  });
  useEffect(() => {
    if (!count) return;
    const wait = setTimeout(() => click(), 850);
    return () => clearTimeout(wait);
  }, [count]);

  const live = useEffectEvent((seconds: number): Live | null => {
    const sheet = paper.current;
    if (!sheet || phase === "drawing" || phase === "done") return null;
    const box = sheet.box();
    const ease = (speed: number) => 1 - Math.exp(-seconds * speed);
    const eye = watched ? seen.current : null;
    if (eye) {
      const old = shown.current;
      shown.current = eye.face.map(({ x, y }, at) => (old ? { x: old[at].x + (x - old[at].x) * ease(20), y: old[at].y + (y - old[at].y) * ease(20) } : { x, y }));
      const face = shown.current;
      // A folha enquadra o rosto: quem está longe da câmera também aparece grande.
      const tall = Math.hypot((face[10].x - face[152].x) * eye.ratio, face[10].y - face[152].y);
      const size = Math.min((box.height * 0.56) / tall, box.height * 2.4);
      const [middleX, middleY] = [face[168].x * 0.6 + 0.2, face[168].y * 0.6 + face[1].y * 0.4];
      return { box, line: faceLine((at) => ({ x: box.x + box.width / 2 - (face[at].x - middleX) * eye.ratio * size, y: box.y + box.height * 0.5 + (face[at].y - middleY) * size })) };
    }
    if (watched) return null;
    const me = doll.current;
    me.clock += seconds;
    const face = FACES[me.face];
    me.yaw += ((still ? me.x : me.x + Math.sin(me.clock * 0.7) * 0.07) * 0.62 - me.yaw) * ease(6);
    me.pitch += ((still ? me.y : me.y + Math.sin(me.clock * 0.9) * 0.05) * 0.42 - me.pitch) * ease(6);
    me.smile += (face.smile - me.smile) * ease(10);
    me.gape += (face.gape - me.gape) * ease(12);
    me.wink -= seconds;
    if (me.wink < -0.16) me.wink = 1.6 + Math.random() * 3.4;
    me.wild += ((me.gape > 0.5 ? 1.5 : 1) - me.wild) * ease(6);
    const at = nobody({ yaw: me.yaw, pitch: -me.pitch, shut: me.wink < 0 && !still ? Math.sin((-me.wink / 0.16) * Math.PI) : 0, smile: me.smile, gape: me.gape });
    const size = box.height * 0.037;
    return { box, line: faceLine((index) => ({ x: box.x + box.width / 2 + at(index).x * size, y: box.y + box.height * 0.56 + at(index).y * size }), { curls: me.wild, sway: still ? 0 : me.clock * 0.8 }) };
  });
  const finish = useEffectEvent(() => setPhase("done"));
  const hooks = useRef<{ live(seconds: number): Live | null; done(): void }>({ live: () => null, done() {} });
  useEffect(() => {
    hooks.current = { live: (seconds) => live(seconds), done: () => finish() };
  }, []);

  const { engine, failed } = useEngine(host, (node) => {
    const speaker = createSpeaker(0.7, -12);
    const pen = createScratch(speaker);
    scratch.current = pen;
    const built = mountPaper(node, { paint: PAINT[tone], still, live: (seconds) => hooks.current.live(seconds), onPen: pen.move, onDone: () => hooks.current.done() });
    paper.current = built;
    return {
      paint: built.paint,
      stop() {
        scratch.current = null;
        paper.current = null;
        built.stop();
        pen.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(PAINT[tone]), [engine, tone]);
  useDock(host, (low) => {
    paper.current?.raise(low);
    return !!paper.current;
  });

  const waiting = byCamera ? extra : part;
  const says = count ? String(count) : phase === "reading" ? (waiting > 0 && waiting < 1 ? t("loading", { part: format.number(waiting, { style: "percent" }) }) : t("reading")) : phase === "done" && line ? t("long", { metres: format.number(metresOf(lengthOf(line)), { maximumFractionDigits: 1 }) }) : phase === "open" ? (watched ? t(`advice.${advice}`) : t("nobody")) : null;

  return (
    <div
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void showFile(event.dataTransfer.files[0]);
      }}
    >
      <div
        ref={host}
        role="img"
        aria-label={t(phase === "done" ? "sceneDone" : "scene")}
        className="lab-stage"
        onPointerMove={({ clientX, clientY, currentTarget }) => {
          const box = currentTarget.getBoundingClientRect();
          Object.assign(doll.current, { x: ((clientX - box.left) / box.width) * 2 - 1, y: ((clientY - box.top) / box.height) * 2 - 0.8 });
        }}
        onClick={() => void (doll.current.face = (doll.current.face + 1) % FACES.length)}
      />
      <p role="status" className={cn(scrawl.className, "lab-oneline-says")} data-big={count || undefined}>
        {says && <span key={count || (phase === "open" && watched ? advice : phase)}>{says}</span>}
      </p>
      {failed && <Failed />}
      <Controls>
        <input ref={file} type="file" accept="image/*" tabIndex={-1} aria-hidden onChange={({ target }) => (void showFile(target.files?.[0]), (target.value = ""))} className="hidden" />
        {broken && (
          <p role="alert" className="rounded-2xl bg-raised px-4 py-2 text-[0.9375rem]">
            {t("broken")}
          </p>
        )}
        {(phase === "done" || phase === "drawing") && (
          <div role="group" aria-label={t("look")} className="lab-oneline-looks">
            {STYLES.map((one) => (
              <button
                key={one}
                type="button"
                aria-pressed={look === one}
                onClick={() => {
                  setLook(one);
                  if (!drawn) return;
                  setPhase("drawing");
                  paper.current?.trace(drawn[one], PACE[one]);
                }}
              >
                {drawn && (
                  <svg viewBox={`0 0 ${SHEET.width} ${SHEET.height}`} aria-hidden fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d={thumbOf(drawn[one].line)} />
                  </svg>
                )}
                {t(`looks.${one}`)}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-1.5 md:justify-end">
          {phase === "drawing" && (
            <button type="button" onClick={() => paper.current?.finish()} className="button button-primary">
              <FastForward aria-hidden className="size-4.5" />
              {t("finish")}
            </button>
          )}
          {phase === "done" && line && (
            <>
              <button type="button" onClick={() => paper.current && void keepCanvas(paper.current.print(), `${t("file")}.png`)} className="button button-primary">
                <Download aria-hidden className="size-4.5" />
                PNG
              </button>
              <button type="button" onClick={() => void keep(new Blob([svgOf(line, PAINT[tone].ink, PAINT[tone].page)], { type: "image/svg+xml" }), `${t("file")}.svg`)} className="button border border-line bg-raised">
                <Download aria-hidden className="size-4.5" />
                SVG
              </button>
              <button
                type="button"
                onClick={() => {
                  again();
                  if (byCamera) camera.start();
                }}
                className="button border border-line bg-raised text-[0.9375rem]"
              >
                <RotateCcw aria-hidden className="size-4.5" />
                {t("again")}
              </button>
            </>
          )}
          {phase === "open" && watched && (
            <button
              type="button"
              disabled={!found || count > 0}
              onClick={() => {
                scratch.current?.wake();
                setCount(3);
              }}
              className="button button-primary"
            >
              <PenLine aria-hidden className="size-4.5" />
              {t("shoot")}
            </button>
          )}
          {phase === "open" && !watched && (
            <button type="button" onClick={() => file.current?.click()} className="button border border-line bg-raised text-[0.9375rem]">
              <ImageUp aria-hidden className="size-4.5" />
              {t("upload")}
            </button>
          )}
          {phase === "open" && <SenseCard id="camera" sense={camera} why={t("why")} privacy={t("privacy")} without={t("without")} />}
        </div>
      </Controls>
    </div>
  );
}
