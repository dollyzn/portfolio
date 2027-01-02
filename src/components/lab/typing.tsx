"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Download, RotateCcw } from "lucide-react";
import { Courier_Prime } from "next/font/google";
import { useFormatter, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { useEngine } from "@/components/lab/use-engine";
import { useStill, useTone } from "@/components/lab/use-tone";
import { keepCanvas } from "@/lab/keep";
import { createSpeaker, hissOf } from "@/lab/audio/speaker";
import { mountPrint, type Ink } from "@/lab/typing/print";
import { KEYS, likenessOf, mouldOf, PAUSE, rhythmOf, scarsOf, seedOf } from "@/lab/typing/rhythm";
import { cn } from "@/lib/utils";

const typed = Courier_Prime({ subsets: ["latin"], weight: "700", preload: false });

const INKS: Record<"light" | "dark", Ink> = {
  light: { paper: "#ece5d3", ink: "#1d1a33", glow: 0 },
  dark: { paper: "#07090a", ink: "#c6ff3a", glow: 1 },
};
/** O exemplo que se carimba sozinho na abertura: um ritmo qualquer, em ms, com alguma irregularidade. */
const DEMO = Array.from({ length: 24 }, (_, at) => 150 + Math.round(Math.sin(at * 2.3) * 70 + Math.sin(at * 0.9) * 45));
/** Entre um carimbo e outro do exemplo, em ms: a digital inteira aparece em pouco mais de um segundo. */
const DEMO_BEAT = 50;
/** Só para escrever o nome do arquivo e a legenda: o papel salvo tem sempre a mesma cara. */
const FILE = "digital-do-teclado.png";

/** Uma cópia pequena da folha, para ficar do lado da próxima. */
function thumbOf(sheet?: HTMLCanvasElement | null) {
  if (!sheet) return "";
  const small = Object.assign(document.createElement("canvas"), { width: 192, height: 240 });
  small.getContext("2d")!.drawImage(sheet, 0, 0, 192, 240);
  return small.toDataURL();
}

export default function TypingLab() {
  const t = useTranslations("lab.items.typing");
  const format = useFormatter();
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [gaps, setGaps] = useState<number[]>([]);
  const [started, setStarted] = useState(false);
  /** A digital pronta de antes: o ritmo, para comparar, e a miniatura dela. */
  const [past, setPast] = useState<{ gaps: number[]; picture: string } | null>(null);
  const last = useRef(0);
  const click = useRef((done: boolean) => void done);
  const done = gaps.length >= KEYS;
  const rhythm = rhythmOf(gaps);

  const { engine, failed } = useEngine(host, (node) => {
    const speaker = createSpeaker(0.7);
    click.current = (end) => {
      const { audio, out } = speaker.wake();
      const at = audio.currentTime;
      // A tecla bate no papel: um estalo curto e um baque.
      const hit = audio.createBufferSource();
      hit.buffer = hissOf(audio);
      const body = audio.createBiquadFilter();
      Object.assign(body, { type: "bandpass" });
      body.frequency.value = 1700 + Math.random() * 1500;
      body.Q.value = 1.3;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.42, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
      hit.connect(body).connect(gain).connect(out);
      hit.start(at, Math.random());
      hit.stop(at + 0.06);
      if (!end) return;
      const ring = audio.createGain();
      ring.gain.setValueAtTime(0.0001, at + 0.1);
      ring.gain.exponentialRampToValueAtTime(0.16, at + 0.105);
      ring.gain.exponentialRampToValueAtTime(0.0001, at + 1.8);
      ring.connect(out);
      for (const pitch of [2093, 5274]) {
        const bell = audio.createOscillator();
        bell.frequency.value = pitch;
        bell.connect(ring);
        bell.start(at + 0.1);
        bell.stop(at + 1.9);
      }
    };
    const print = mountPrint(node, {
      ink: INKS[tone],
      still,
      frame(width, height) {
        if (width >= 768) {
          const tall = Math.min(height * 0.84, width * 0.6);
          return { x: (width - tall * 0.8) / 2, y: (height - tall) / 2, height: tall };
        }
        // Em pé, o dedo cabe entre o texto de cima e os botões, que mudam de tamanho no fim.
        const foot = (document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? height) - node.getBoundingClientRect().top - 12;
        const tall = Math.min(foot - 178, width * 1.12);
        return { x: (width - tall * 0.8) / 2, y: height - foot, height: tall };
      },
    });
    // Uma folha vazia não explica nada: um exemplo se carimba sozinho, e a primeira tecla o apaga.
    let at = 0;
    const demo = setInterval(() => {
      const gap = DEMO[at++];
      print.press(seedOf(Math.round((at / DEMO.length) * (KEYS - 1)), gap), mouldOf(rhythmOf(DEMO)), [], at === DEMO.length);
      if (at === DEMO.length) clearInterval(demo);
    }, DEMO_BEAT);
    return {
      ...print,
      clear() {
        clearInterval(demo);
        print.clear();
      },
      stop() {
        clearInterval(demo);
        print.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(INKS[tone]), [engine, tone]);

  /** Só a hora chega aqui. Qual tecla foi, ninguém pergunta. */
  const beat = (time: number) => {
    if (!engine.current || done) return;
    if (!last.current) {
      last.current = time;
      engine.current.clear();
      setStarted(true);
      click.current(false);
      return;
    }
    const next = [...gaps, Math.max(1, time - last.current)];
    last.current = time;
    const end = next.length === KEYS;
    click.current(end);
    engine.current.press(seedOf(next.length - 1, next[next.length - 1]), mouldOf(rhythmOf(next)), scarsOf(next), end);
    setGaps(next);
  };
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    // Atalhos, setas e Tab continuam sendo do navegador; espaço em um botão continua sendo clique.
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || (event.key.length > 1 && event.key !== "Backspace")) return;
    if (event.key === " " && (event.target as Element).closest("button, a")) return;
    if (event.key === " ") event.preventDefault();
    beat(event.timeStamp);
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", listen);
    return () => removeEventListener("keydown", listen);
  }, []);

  const again = () => {
    if (done) setPast({ gaps, picture: thumbOf(engine.current?.sheet()) });
    engine.current?.clear();
    last.current = 0;
    setGaps([]);
    setStarted(false);
  };
  const facts = [t("pace", { ms: format.number(Math.round(rhythm.pace)) }), t(`patterns.${rhythm.pattern}`), t("scars", { count: rhythm.pauses })];
  const save = async () => {
    const paper = engine.current?.sheet();
    const paint = paper?.getContext("2d");
    if (!paper || !paint) return;
    paint.fillStyle = INKS[tone].ink;
    paint.font = `700 92px ${typed.style.fontFamily}`;
    paint.fillText(t("title"), 170, 250);
    paint.font = `700 50px ${typed.style.fontFamily}`;
    [...facts.slice(0, 2), format.dateTime(new Date(), { dateStyle: "long" })].forEach((line, at) => paint.fillText(line, 170, 340 + at * 66));
    paint.textAlign = "right";
    paint.fillText("nsantos.dev/lab", paper.width - 170, 250);
    await keepCanvas(paper, FILE);
  };

  const long = gaps.reduce((sum, gap) => sum + Math.min(gap, PAUSE * 1.5), 0);
  const marks = gaps.reduce<number[]>((spots, gap) => [...spots, (spots.at(-1) ?? 0) + Math.min(gap, PAUSE * 1.5)], [0]);
  return (
    <>
      <div ref={host} role="img" aria-label={t("scene")} className="lab-stage cursor-default" onPointerDown={(event) => event.button === 0 && beat(event.timeStamp)} onContextMenu={(event) => event.preventDefault()} />
      {!started && !failed && (
        <p className={cn(typed.className, "lab-typing-ask")}>
          <span className="pointer-coarse:hidden">{t("ask")}</span>
          <span className="pointer-fine:hidden">{t("askTouch")}</span>
          {!past && <small>{t("sample")}</small>}
        </p>
      )}
      <div className={cn(typed.className, "lab-typing-card")} hidden={!started}>
        <p className="tabular-nums">{t("count", { count: Math.min(KEYS, gaps.length + Number(started)), total: KEYS })}</p>
        {/* A única coisa que o site ficou sabendo: a distância entre uma tecla e outra. */}
        <svg viewBox="0 0 240 26" className="mt-2 h-6.5 w-60 max-w-full" aria-hidden>
          <path d={started ? marks.map((spot) => `M${(2 + (long ? (spot / Math.max(long, 5000)) * 236 : 0)).toFixed(1)} 2V24`).join("") : ""} stroke="currentColor" strokeWidth="1.8" />
        </svg>
        <ul className="mt-2 text-soft max-md:hidden" hidden={gaps.length < 6}>
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
        <p role="status" className="mt-2 max-w-[17rem] leading-snug">
          {done ? t("done") : ""}
        </p>
      </div>
      {past && (
        <figure className={cn(typed.className, "lab-typing-past")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- desenhada agora, no aparelho */}
          <img src={past.picture} alt="" width={96} height={120} className="rounded-lg border border-line" />
          <figcaption role="status">{done ? t("alike", { part: format.number(likenessOf(past.gaps, gaps), { style: "percent" }) }) : t("before")}</figcaption>
        </figure>
      )}
      {failed && <Failed />}
      <Controls>
        {done && (
          <button type="button" onClick={save} className="button button-primary text-[0.9375rem]">
            <Download aria-hidden className="size-4.5" />
            {t("save")}
          </button>
        )}
        {started && (
          <button type="button" onClick={again} className="button button-quiet text-[0.9375rem]">
            <RotateCcw aria-hidden className="size-4.5" />
            {t("again")}
          </button>
        )}
      </Controls>
    </>
  );
}
