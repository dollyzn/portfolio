"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Download, LoaderCircle, Piano, Trash2 } from "lucide-react";
import { Rosarivo } from "next/font/google";
import { useFormatter, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { useEngine } from "@/components/lab/use-engine";
import { useMidi } from "@/components/lab/use-midi";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createDesk } from "@/lab/audio/desk";
import { loadPiano, PIANO_CREDIT } from "@/lab/audio/piano";
import { keepCanvas } from "@/lab/keep";
import { degreeOf, MOODS, noteAt, type Mood, type Said } from "@/lab/reply/mind";
import { mountPage, type Inks, type Page } from "@/lab/reply/page";
import { createTalk, type Talk, type Turn } from "@/lab/reply/talk";
import { cn } from "@/lib/utils";

const pen = Rosarivo({ subsets: ["latin"], weight: "400", style: "italic", preload: false });

const INKS: Record<"light" | "dark", Inks> = {
  light: { page: "#dcd6ec", you: "#24123a", him: "#cf3f12", faint: "#b9afd6", ivory: "#fbf9ff", ebony: "#24123a" },
  dark: { page: "#1a0f28", you: "#efe8ff", him: "#ff8a4c", faint: "#3b2a55", ivory: "#d9cdf0", ebony: "#0b0514" },
};
/** Da mão esquerda para a direita, na posição das teclas: cada uma sobe um degrau da escala. */
const KEYS = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote"];
const UPPER = ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP"];
/** Arrastando, a menor pausa entre duas notas, em ms. */
const SLIDE = 62;

type Held = { note: number; said: Said };
type State = { turn: Turn; mood: Mood | null };

export default function ReplyLab() {
  const t = useTranslations("lab.items.reply");
  const format = useFormatter();
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [part, setPart] = useState(0);
  const [lost, setLost] = useState(false);
  const [{ turn, mood }, setState] = useState<State>({ turn: "idle", mood: null });
  const [wish, setWish] = useState<Mood | "auto">("auto");
  const [drawn, setDrawn] = useState(false);
  const talk = useRef<Talk | null>(null);
  const page = useRef<Page | null>(null);
  const held = useRef(new Map<string, Held>());
  const hover = useRef<number | null>(null);
  const slid = useRef(0);

  const strike = (id: string, note: number, force: number) => {
    const player = talk.current;
    if (!player || note < 28 || note > 100) return;
    release(id);
    held.current.set(id, { note, said: player.strike(note, force) });
    setDrawn(true);
  };
  function release(id: string) {
    const one = held.current.get(id);
    if (!one) return;
    held.current.delete(id);
    talk.current?.release(one.said);
  }
  const letGo = () => [...held.current.keys()].forEach(release);
  /** A altura do dedo vira a nota mais próxima do tom da conversa. */
  const toned = (pitch: number) => {
    const key = talk.current?.memory.key;
    return key ? noteAt(degreeOf(Math.round(Math.min(86, Math.max(47, pitch))), key), key) : Math.round(pitch);
  };

  const { engine, failed } = useEngine(host, (node) => {
    const desk = createDesk({ volume: 3, limitAt: -13, room: 2.8, wet: 0.45 });
    const sheet = mountPage(node, {
      inks: INKS[tone],
      still,
      look(seconds) {
        const player = talk.current;
        player?.tick(seconds);
        const now = player?.turn ?? "idle";
        return { time: player?.time ?? 0, who: now === "you" || now === "him" ? now : null, thinking: now === "thinking", hover: now === "idle" || now === "you" ? hover.current : null };
      },
    });
    page.current = sheet;
    loadPiano(setPart).then(
      (strings) => {
        if (page.current !== sheet) return;
        talk.current = createTalk(desk, strings, {
          onOpen: sheet.open,
          onNote: sheet.note,
          onReply: sheet.reply,
          onTurn: (next, feeling) => setState((last) => ({ turn: next, mood: feeling ?? (next === "you" ? null : last.mood) })),
        });
        // Quem veio da galeria já clicou no site, e ele cumprimenta. Em link direto, o som espera o primeiro toque.
        if (navigator.userActivation?.hasBeenActive) talk.current.greet();
      },
      () => setLost(true),
    );
    return {
      paint: sheet.paint,
      stop() {
        talk.current?.stop();
        talk.current = page.current = null;
        sheet.stop();
        desk.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(INKS[tone]), [engine, tone]);

  const onDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("select, input")) return;
    if (event.code === "Space" && !(event.target as Element).closest?.("button, a")) {
      event.preventDefault();
      return talk.current?.pedal(true);
    }
    const [low, high] = [KEYS.indexOf(event.code), UPPER.indexOf(event.code)];
    const key = talk.current?.memory.key;
    if (!key || (low < 0 && high < 0)) return;
    const base = degreeOf(57, key);
    strike(event.code, noteAt(base + (low >= 0 ? low : high + 7), key), 0.52 + Math.random() * 0.14);
  });
  const onUp = useEffectEvent((event: KeyboardEvent) => {
    if (event.code === "Space") talk.current?.pedal(false);
    release(event.code);
  });
  const onBlur = useEffectEvent(letGo);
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

  const midi = useMidi({
    onNote(note, force) {
      const id = `midi-${note}`;
      if (force) strike(id, note, force);
      else release(id);
    },
    onPedal: (down) => talk.current?.pedal(down),
  });

  const waiting = part < 1 && !lost;
  const line = waiting ? null : turn === "you" ? t("listening") : turn === "thinking" ? t("thinking") : turn === "him" && mood ? t(`moods.${mood}`) : drawn ? t("yours") : t("call");

  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        className="lab-stage cursor-crosshair"
        onPointerDown={({ pointerId, clientY, currentTarget, pressure, pointerType }) => {
          currentTarget.setPointerCapture(pointerId);
          const pitch = page.current?.pitchAt(clientY);
          if (pitch === undefined) return;
          slid.current = performance.now();
          strike(`finger-${pointerId}`, toned(pitch), pointerType === "pen" ? 0.2 + pressure * 0.75 : 0.56 + Math.random() * 0.12);
        }}
        onPointerMove={({ pointerId, clientY, buttons, pointerType }) => {
          const pitch = page.current?.pitchAt(clientY);
          if (pitch === undefined) return;
          const note = toned(pitch);
          hover.current = pointerType === "mouse" ? note : null;
          const one = held.current.get(`finger-${pointerId}`);
          // Arrastar é tocar de passagem: uma nota por degrau, sem atropelo.
          if (!buttons || !one || one.note === note || performance.now() - slid.current < SLIDE) return;
          slid.current = performance.now();
          strike(`finger-${pointerId}`, note, 0.46);
        }}
        onPointerUp={({ pointerId }) => release(`finger-${pointerId}`)}
        onPointerCancel={({ pointerId }) => release(`finger-${pointerId}`)}
        onPointerLeave={() => void (hover.current = null)}
      />
      {failed && <p role="alert" className="absolute inset-0 grid place-items-center">{t("lost")}</p>}
      <p role="status" className={cn(pen.className, "lab-reply-line")} data-him={turn === "him" || turn === "thinking" || undefined}>
        {line && <span key={line}>{line}</span>}
      </p>
      <Controls>
        {waiting ? (
          <p className="flex items-center gap-2.5 rounded-full bg-raised px-4 py-2.5 text-[0.9375rem]">
            <LoaderCircle aria-hidden className="size-4.5 motion-safe:animate-spin" />
            {t("loading", { part: format.number(part, { style: "percent" }) })}
          </p>
        ) : lost ? (
          <p className="rounded-3xl bg-raised px-4 py-2.5 text-[0.9375rem]">{t("lost")}</p>
        ) : (
          <>
            <label className="button border border-line bg-raised text-[0.9375rem] hover:border-quiet">
              <span className="text-soft">{t("mood")}</span>
              <select
                value={wish}
                onChange={({ target }) => {
                  const next = target.value as Mood | "auto";
                  setWish(next);
                  if (talk.current) talk.current.mood = next === "auto" ? null : next;
                }}
                className="cursor-pointer bg-transparent font-medium text-ink outline-none"
              >
                <option value="auto">{t("auto")}</option>
                {MOODS.map((one) => (
                  <option key={one} value={one}>
                    {t(`moods.${one}`)}
                  </option>
                ))}
              </select>
            </label>
            {drawn && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const sheet = page.current?.picture();
                    if (sheet) void keepCanvas(sheet, `${t("file")}.png`);
                  }}
                  className="button border border-line bg-raised text-[0.9375rem] hover:border-quiet"
                >
                  <Download aria-hidden className="size-4.5" />
                  {t("save")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    letGo();
                    talk.current?.forget();
                    page.current?.clear();
                    setDrawn(false);
                  }}
                  className="button border border-line bg-raised text-[0.9375rem] hover:border-quiet"
                >
                  <Trash2 aria-hidden className="size-4.5" />
                  {t("clear")}
                </button>
              </>
            )}
            {midi.able && (
              <button type="button" onClick={midi.state === "on" ? midi.stop : midi.start} className="button border border-line bg-raised text-[0.9375rem] hover:border-quiet">
                <Piano aria-hidden className={cn("size-4.5", midi.state === "on" && "text-accent")} />
                {t(`midi.${midi.state}`)}
              </button>
            )}
          </>
        )}
        <p className="lab-floor-credit">{PIANO_CREDIT}</p>
      </Controls>
    </>
  );
}
