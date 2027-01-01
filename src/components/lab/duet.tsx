"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ArrowUpDown, Drum, LoaderCircle } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { Pairing } from "@/components/lab/pairing";
import { useEngine } from "@/components/lab/use-engine";
import { useLink } from "@/components/lab/use-link";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createDesk } from "@/lab/audio/desk";
import { loadPiano, PIANO_CREDIT } from "@/lab/audio/piano";
import { createBand, type Band } from "@/lab/duet/band";
import { readMail, type Mail } from "@/lab/duet/mail";
import { createPartner } from "@/lab/duet/partner";
import { otherOf, STEP, type Half } from "@/lab/duet/score";
import { mountPiano, type Inks, type PianoView } from "@/lab/duet/view";

const INKS: Record<"light" | "dark", Inks> = {
  light: { ground: "#f7c3d0", frame: "#f0a9bd", low: "#0c4b3b", high: "#c3281c", key: "#fff6ee", edge: "#7c2340", lit: "#fff6ee", glow: "#fffbe6" },
  dark: { ground: "#0a3129", frame: "#0f4438", low: "#ffaac4", high: "#ffe08a", key: "#f6eadb", edge: "#041a15", lit: "#041a15", glow: "#ffffff" },
};
/** Pela posição da tecla, e não pela letra. A fileira do meio é a sua metade, e a de cima, a outra. */
const NEAR = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon"];
const FAR = ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP"];
const letterOf = (code: string) => (code.startsWith("Key") ? code.slice(3) : "");

export default function DuetLab() {
  const t = useTranslations("lab.items.duet");
  const format = useFormatter();
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [part, setPart] = useState(0);
  const [lost, setLost] = useState(false);
  const [mine, setMine] = useState<Half>("high");
  const [base, setBase] = useState(true);
  const [met, setMet] = useState(false);
  const [theirs, setTheirs] = useState(0);
  const band = useRef<Band | null>(null);
  const view = useRef<PianoView | null>(null);
  const held = useRef(new Map<string, { half: Half; key: number }>());
  const played = useRef(false);

  const pair = useLink<Mail>({
    toy: "piano",
    read: readMail,
    onMeet(first) {
      setMet(true);
      if (!first) return;
      seat(mine, true);
      pair.read()?.send({ t: "side", half: mine });
    },
    onPart() {
      setMet(false);
      seat(mine, false);
    },
    onHear(mail) {
      if (mail.t === "on") {
        setTheirs((count) => count + 1);
        band.current?.far(mail.half, mail.key, mail.force, mail.at);
      }
      if (mail.t === "off") band.current?.farOff(mail.half, mail.key, mail.at);
      if (mail.t === "base") {
        setBase(mail.on);
        if (band.current) band.current.base = mail.on;
      }
      if (mail.t === "side") seat(otherOf(mail.half), true);
    },
  });
  const now = () => pair.read()?.now() ?? performance.now();

  function seat(half: Half, linked: boolean) {
    letGo();
    setMine(half);
    view.current?.seat(half, linked);
    band.current?.play(linked ? null : otherOf(half));
  }
  function strike(id: string, one: { half: Half; key: number }, force: number) {
    if (!band.current) return;
    lift(id);
    held.current.set(id, one);
    played.current = true;
    const at = band.current.press(one.half, one.key, force);
    if (met) pair.read()?.send({ t: "on", ...one, at, force });
  }
  function lift(id: string) {
    const one = held.current.get(id);
    if (!one) return;
    held.current.delete(id);
    const at = band.current?.lift(one.half, one.key) ?? now();
    if (met) pair.read()?.send({ t: "off", ...one, at });
  }
  function letGo() {
    [...held.current.keys()].forEach(lift);
  }

  const { engine, failed } = useEngine(host, (node) => {
    const desk = createDesk({ volume: 1.7, limitAt: -13, room: 2.2, wet: 0.35 });
    // Antes da primeira nota, o parceiro já mexe nas teclas, calado: a ideia chega sem ler nada.
    const ghost = createPartner("low");
    ghost.hear(0);
    let shown = 0;
    let since = 0;
    const fine = matchMedia("(pointer: fine)").matches;
    const piano = mountPiano(
      node,
      {
        inks: INKS[tone],
        font: getComputedStyle(node).fontFamily,
        still,
        letters: fine ? { near: NEAR.map(letterOf), far: FAR.map(letterOf) } : null,
        space: () => ({ top: 70, bottom: (document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? node.clientHeight - 160) - node.getBoundingClientRect().top - 18 }),
      },
      (seconds) => {
        band.current?.tick();
        if (node.dataset.knots !== String(piano.marks)) node.dataset.knots = String(piano.marks);
        if (played.current || still || document.documentElement.dataset.labLinked !== undefined) return;
        since += seconds * 1000;
        while (shown * STEP < since) {
          ghost.hear(shown);
          ghost.play(shown++).forEach(({ key, force, long }) => piano.sound("low", key, force, true, (long * STEP) / 1000));
        }
      },
    );
    view.current = piano;
    loadPiano(setPart).then(
      (strings) => {
        if (view.current !== piano) return;
        band.current = createBand(desk, strings, { now, onSound: ({ half, key, force, down, long }) => piano.sound(half, key, force, down, long) });
        band.current.play("low");
      },
      () => setLost(true),
    );
    return {
      paint: piano.paint,
      stop() {
        band.current?.stop();
        band.current = view.current = null;
        piano.stop();
        desk.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(INKS[tone]), [engine, tone]);

  const onDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("select, input")) return;
    const [near, far] = [NEAR.indexOf(event.code), FAR.indexOf(event.code)];
    const half = near >= 0 ? mine : otherOf(mine);
    const key = near >= 0 ? near : far;
    if (key < 0 || (near < 0 && met) || key >= (half === "low" ? 6 : 10)) return;
    strike(event.code, { half, key }, 0.5 + Math.random() * 0.12);
  });
  const onUp = useEffectEvent((event: KeyboardEvent) => lift(event.code));
  const onBlur = useEffectEvent(letGo);
  // O som do outro só pode tocar depois de um toque nesta tela: qualquer um serve, até o do convite.
  const onTouch = useEffectEvent(() => void band.current?.wake());
  useEffect(() => {
    const [down, up, blur, touch] = [(event: KeyboardEvent) => onDown(event), (event: KeyboardEvent) => onUp(event), () => onBlur(), () => onTouch()];
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", blur);
    addEventListener("click", touch);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", blur);
      removeEventListener("click", touch);
    };
  }, []);

  const spot = (event: React.PointerEvent) => {
    const box = host.current!.getBoundingClientRect();
    return view.current?.at(event.clientX - box.left, event.clientY - box.top) ?? null;
  };
  const waiting = part < 1 && !lost;
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-half={mine}
        data-theirs={theirs}
        className="lab-stage cursor-pointer"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          const one = spot(event);
          if (one) strike(`finger-${event.pointerId}`, one, event.pointerType === "pen" ? 0.25 + event.pressure * 0.6 : 0.52 + Math.random() * 0.12);
        }}
        onPointerMove={(event) => {
          const id = `finger-${event.pointerId}`;
          const was = held.current.get(id);
          if (!was || !event.buttons) return;
          const one = spot(event);
          // Passar o dedo pelas cordas é tocar uma por uma.
          if (one && one.half === was.half && one.key !== was.key) strike(id, one, 0.42);
        }}
        onPointerUp={({ pointerId }) => lift(`finger-${pointerId}`)}
        onPointerCancel={({ pointerId }) => lift(`finger-${pointerId}`)}
      />
      {failed && <Failed />}
      <Controls>
        {waiting ? (
          <p className="flex items-center gap-2.5 rounded-full bg-raised px-4 py-2.5 text-[0.9375rem]">
            <LoaderCircle aria-hidden className="size-4.5 motion-safe:animate-spin" />
            {t("loading", { part: format.number(part, { style: "percent" }) })}
          </p>
        ) : lost ? (
          <p className="rounded-3xl bg-raised px-4 py-2.5 text-[0.9375rem]">{t("lost")}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <p role="status" className="sr-only">
              {t("role", { half: mine, with: met ? "person" : "partner" })}
            </p>
            <button
              type="button"
              onClick={() => {
                const half = otherOf(mine);
                seat(half, met);
                if (met) pair.read()?.send({ t: "side", half });
              }}
              className="button button-quiet text-[0.9375rem] max-[23rem]:gap-1.5 max-[23rem]:px-3 max-[23rem]:text-sm"
            >
              <ArrowUpDown aria-hidden className="size-4.5" />
              {t("swap")}
            </button>
            <button
              type="button"
              aria-pressed={base}
              onClick={() => {
                setBase(!base);
                if (band.current) band.current.base = !base;
                if (met) pair.read()?.send({ t: "base", on: !base });
              }}
              className="button button-quiet text-[0.9375rem] max-[23rem]:gap-1.5 max-[23rem]:px-3 max-[23rem]:text-sm aria-[pressed=false]:opacity-70"
            >
              <Drum aria-hidden className="size-4.5" />
              {t(base ? "baseOn" : "baseOff")}
            </button>
          </div>
        )}
        <Pairing pair={pair} why={t("pairWhy")} tone="primary" />
        <p className="lab-floor-credit">{PIANO_CREDIT}</p>
      </Controls>
    </>
  );
}
