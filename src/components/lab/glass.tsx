"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Check, Eraser, Eye, Link2, PencilLine, Send, Wind } from "lucide-react";
import { Caveat_Brush } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { toneNow, useStill, useTone } from "@/components/lab/use-tone";
import { createBreath, listen } from "@/lab/breath/blow";
import { KEY, LONGEST, pack, ROOM, sizeOf, thin, unpack, type Note, type Point } from "@/lab/glass/note";
import { createPane } from "@/lab/glass/sound";
import type { Hour } from "@/lab/glass/street";
import { mountGlass, type GlassView } from "@/lab/glass/view";
import { openMicrophone } from "@/lab/senses/media";

const finger = Caveat_Brush({ subsets: ["latin", "latin-ext"], weight: "400", preload: false });
const HOURS: Record<"light" | "dark", Hour> = {
  light: { high: "#4d7190", low: "#d98f6c", wall: "#3b3a55", far: "#6c6682", lights: ["#ffb45e", "#ffe0a8", "#ff8a5c", "#8fc4e0", "#ff6f61"], cars: ["#ffe3a6", "#ff4a36"], mist: [0.93, 0.93, 0.95], glow: 0.3 },
  dark: { high: "#0b1430", low: "#2a2350", wall: "#080b1c", far: "#141a3c", lights: ["#ffb347", "#ff5d6c", "#5ad1ff", "#ffe9a8", "#8f7bff", "#3de0b0"], cars: ["#fff0c2", "#ff2f3d"], mist: [0.42, 0.48, 0.62], glow: 0.42 },
};
/** O rostinho que se desenha sozinho, para a ideia chegar antes de qualquer texto. */
const HELLO: Point[][] = [
  [-90, -130, -92, -60].reduce<Point[]>((list, value, at, all) => (at % 2 ? [...list, { x: all[at - 1], y: value }] : list), []),
  [90, -130, 92, -60].reduce<Point[]>((list, value, at, all) => (at % 2 ? [...list, { x: all[at - 1], y: value }] : list), []),
  Array.from({ length: 19 }, (_, at) => ({ x: Math.cos(Math.PI * (0.92 - (at / 18) * 0.84)) * 190, y: 20 + Math.sin(Math.PI * (0.92 - (at / 18) * 0.84)) * 120 })),
];
const EMPTY: Note = { text: "", strokes: [] };
const arrived = () => unpack(new URLSearchParams(location.hash.slice(1)).get(KEY) ?? "");
/** Um sopro dado pelo botão, em ms. */
const PUFF = 1500;

export default function GlassLab() {
  const t = useTranslations("lab.items.glass");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  /** O bilhete que veio no endereço. Foi outra pessoa que escreveu. */
  const [received, setReceived] = useState(arrived);
  const [broken] = useState(() => location.hash.includes(`${KEY}=`) && !received);
  const [mode, setMode] = useState<"write" | "read">(received ? "read" : "write");
  const [text, setText] = useState("");
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [full, setFull] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [seen, setSeen] = useState(false);
  const view = useRef<GlassView | null>(null);
  const pane = useRef<ReturnType<typeof createPane> | null>(null);
  const live = useRef({ stroke: null as Point[] | null, id: -1, x: 0, y: 0, down: false, hover: false, speed: 0, moved: 0, puff: 0, hello: 0, busy: false, seen: false });
  const mine: Note = { text, strokes };
  const shown = mode === "read" ? (received ?? mine) : mine;

  const mic = useSense((opening) => openMicrophone(opening), { onStart: () => pane.current?.wake() });
  const reading = useRef({ mode, mic });
  useEffect(() => {
    reading.current = { mode, mic };
  });

  const { engine, failed } = useEngine(host, async (node) => {
    await document.fonts.load(`80px ${finger.style.fontFamily}`).catch(() => {});
    const sound = createPane();
    pane.current = sound;
    const breath = createBreath();
    let wave: Float32Array<ArrayBuffer> | undefined;
    let bins: Uint8Array<ArrayBuffer> | undefined;
    const glass = mountGlass(node, {
      hour: HOURS[toneNow()],
      font: finger.style.fontFamily,
      still,
      space: () => ({ top: 64, bottom: (document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? node.clientHeight) - node.getBoundingClientRect().top - 12 }),
      air(seconds) {
        const now = live.current;
        now.speed *= Math.exp(-seconds * 14);
        const writes = reading.current.mode === "write";
        if (writes && !now.busy) {
          // Ninguém tocou ainda: o rostinho se desenha.
          const all = HELLO.flat().length;
          const before = Math.floor(now.hello);
          now.hello = still ? all : Math.min(all, now.hello + seconds * 9);
          let past = 0;
          if (Math.floor(now.hello) > before)
            glass.sketch(HELLO.map((stroke) => stroke.slice(0, Math.max(0, Math.floor(now.hello) - (past += stroke.length) + stroke.length))).filter((stroke) => stroke.length));
        }
        let wind: { x: number; y: number; force: number; wide: boolean } | null = null;
        if (!writes) {
          const sensor = reading.current.mic.read();
          let force = 0;
          if (sensor) {
            const { analyser, audio } = sensor;
            wave ??= new Float32Array(analyser.fftSize);
            bins ??= new Uint8Array(analyser.frequencyBinCount);
            analyser.getFloatTimeDomainData(wave);
            analyser.getByteFrequencyData(bins);
            force = breath(listen(wave, bins, audio.sampleRate / analyser.fftSize), seconds);
          }
          const puff = now.puff > performance.now() ? 0.8 : 0;
          if (Math.max(force, puff) > 0.04) wind = { x: node.clientWidth / 2, y: node.clientHeight * 0.42, force: Math.max(force, puff), wide: true };
          else if (now.down || (now.hover && performance.now() - now.moved < 120)) wind = { x: now.x, y: now.y, force: now.down ? 1 : 0.6, wide: false };
          // Quem sopra no microfone já faz o próprio vento.
          sound.feel(now.speed * 0.5, wind && !force ? wind.force * (wind.wide ? 1 : 0.35) : 0);
        } else sound.feel(now.stroke ? now.speed : 0, 0);
        return wind;
      },
      onSeen(part) {
        node.dataset.seen = part.toFixed(1);
        if (live.current.seen || part < 0.72) return;
        live.current.seen = true;
        setSeen(true);
        sound.reveal();
      },
    });
    view.current = glass;
    if (received) glass.show(received, "read");
    return {
      paint: glass.paint,
      stop() {
        view.current = pane.current = null;
        glass.stop();
        sound.stop();
      },
    };
  });
  // Quem recebe não precisa da explicação de como escrever.
  useEffect(() => {
    if (!received) return;
    document.documentElement.dataset.labLinked = "";
    return () => void delete document.documentElement.dataset.labLinked;
  }, [received]);
  useEffect(() => engine.current?.paint(HOURS[tone]), [engine, tone]);

  const start = () => {
    if (live.current.busy) return;
    live.current.busy = true;
    view.current?.clear();
  };
  const go = (next: "write" | "read", note: Note) => {
    setMode(next);
    setSeen(false);
    setLink(null);
    live.current.seen = false;
    live.current.busy = true;
    view.current?.show(note, next);
  };
  const onHash = useEffectEvent(() => {
    const note = arrived();
    if (!note) return;
    setReceived(note);
    go("read", note);
  });
  useEffect(() => {
    const change = () => onHash();
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);

  const make = () => {
    const url = `${location.origin}${location.pathname}#${KEY}=${pack(mine)}`;
    setLink(url);
    pane.current?.wake();
    pane.current?.sent();
  };
  const canShare = typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;
  const send = async () => {
    if (!link) return;
    if (canShare) return navigator.share({ url: link }).catch(() => {});
    await navigator.clipboard.writeText(link).then(
      () => setCopied(true),
      () => {},
    );
    setTimeout(() => setCopied(false), 2500);
  };
  const leave = () => {
    // Responder: o bilhete de antes sai do endereço.
    history.replaceState(history.state, "", location.pathname + location.search);
    setReceived(null);
    mic.stop();
    go("write", mine);
  };

  const place = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top, width: box.width };
  };
  const end = () => {
    const now = live.current;
    now.down = false;
    const stroke = now.stroke;
    now.stroke = null;
    if (!stroke) return;
    const next = [...strokes, thin(stroke)];
    setStrokes(next);
    view.current?.finish(next);
  };
  const empty = !text.trim() && !strokes.length;
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t(mode === "write" ? "sceneWrite" : "sceneRead")}
        data-mode={mode}
        data-strokes={strokes.length}
        className="lab-stage cursor-crosshair"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          pane.current?.wake();
          const { x, y } = place(event);
          const now = live.current;
          if (now.stroke) return;
          Object.assign(now, { x, y, id: event.pointerId, down: true, moved: performance.now() });
          if (mode !== "write" || !view.current) return;
          start();
          if (full) return;
          setLink(null);
          now.stroke = [view.current.toNote(x, y)];
          view.current.trace(now.stroke, 0);
        }}
        onPointerMove={(event) => {
          const now = live.current;
          if (now.down && event.pointerId !== now.id) return;
          const { x, y, width } = place(event);
          const [time, far] = [performance.now(), Math.hypot(x - now.x, y - now.y)];
          now.speed += (far / width / Math.max(0.008, (time - now.moved) / 1000) - now.speed) * 0.3;
          Object.assign(now, { x, y, moved: time, hover: event.pointerType === "mouse" });
          const stroke = now.stroke;
          if (!stroke || !view.current) return;
          const point = view.current.toNote(x, y);
          const last = stroke[stroke.length - 1];
          if (Math.hypot(point.x - last.x, point.y - last.y) < 5) return;
          stroke.push(point);
          view.current.trace(stroke, stroke.length - 1);
          if (stroke.length % 12 || sizeOf({ text, strokes: [...strokes, thin(stroke)] }) < ROOM - 40) return;
          setFull(true);
          end();
        }}
        onPointerUp={end}
        onPointerCancel={end}
      />
      {failed && <Failed />}
      <Controls>
        {mode === "write" ? (
          link ? (
            <section aria-label={t("made")} className="w-[24rem] max-w-full rounded-3xl bg-raised p-4.5 text-[0.9375rem] leading-snug">
              <p role="status" className="font-medium">
                {t("made")}
              </p>
              <p className="mt-1 text-soft">{t("anyone")}</p>
              <div className="mt-3.5 flex flex-wrap gap-2">
                <button type="button" onClick={() => void send()} className="button button-primary min-h-11 px-4.5">
                  {copied ? <Check aria-hidden className="size-4.5" /> : canShare ? <Send aria-hidden className="size-4.5" /> : <Link2 aria-hidden className="size-4.5" />}
                  <span aria-live="polite">{t(copied ? "copied" : canShare ? "share" : "copy")}</span>
                </button>
                <button type="button" onClick={() => go("read", mine)} className="button button-quiet min-h-11 px-4.5">
                  <Eye aria-hidden className="size-4.5" />
                  {t("preview")}
                </button>
                <button type="button" onClick={() => setLink(null)} className="button min-h-11 px-4.5 hover:bg-surface">
                  {t("more")}
                </button>
              </div>
            </section>
          ) : (
            <>
              {(broken || full) && (
                <p role="status" className="rounded-3xl bg-raised px-4 py-2.5 text-[0.9375rem]">
                  {t(full ? "full" : "broken")}
                </p>
              )}
              <div className="flex w-[24rem] max-w-full items-center gap-2 rounded-full bg-raised p-1.5">
                <input
                  value={text}
                  maxLength={LONGEST}
                  aria-label={t("type")}
                  placeholder={t("type")}
                  autoComplete="off"
                  onFocus={start}
                  onChange={({ target }) => {
                    start();
                    setText(target.value);
                    view.current?.word(target.value);
                  }}
                  className="h-11 min-w-0 flex-1 rounded-full bg-transparent px-4 text-base placeholder:text-quiet"
                />
                <button
                  type="button"
                  disabled={empty}
                  onClick={() => {
                    setText("");
                    setStrokes([]);
                    setFull(false);
                    view.current?.show(EMPTY, "write");
                  }}
                  className="icon-button hover:bg-surface disabled:opacity-40"
                >
                  <Eraser aria-hidden className="size-5" />
                  <span className="sr-only">{t("clear")}</span>
                </button>
              </div>
              <button type="button" disabled={empty} onClick={make} className="button button-primary disabled:opacity-50">
                <Link2 aria-hidden className="size-4.5" />
                {t("make")}
              </button>
            </>
          )
        ) : (
          <>
            {seen && (
              <div className="w-[24rem] max-w-full rounded-3xl bg-raised px-4.5 py-3.5 text-[0.9375rem] leading-snug">
                <p role="status" className="sr-only">
                  {shown.text ? t("says", { text: shown.text }) : t("drawing")}
                </p>
                <p>{t(received ? "stranger" : "again")}</p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  pane.current?.wake();
                  live.current.puff = performance.now() + PUFF;
                }}
                className="button button-primary"
              >
                <Wind aria-hidden className="size-4.5" />
                {t("blow")}
              </button>
              <button type="button" onClick={received ? leave : () => go("write", mine)} className="button button-quiet">
                <PencilLine aria-hidden className="size-4.5" />
                {t(received ? "answer" : "back")}
              </button>
            </div>
            <SenseCard id="microphone" sense={mic} why={t("why")} privacy={t("privacy")} without={t("without")} folded={!received || seen} next={!!received && !seen} />
          </>
        )}
      </Controls>
    </>
  );
}
