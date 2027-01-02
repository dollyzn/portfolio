"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { CloudFog, FlipHorizontal2, Type } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { Pairing } from "@/components/lab/pairing";
import { useEngine } from "@/components/lab/use-engine";
import { useLink } from "@/components/lab/use-link";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createDesk } from "@/lab/audio/desk";
import { createGuest } from "@/lab/pane/guest";
import { TONES } from "@/lab/pane/room";
import { createPencil, createReader, createWarmth, paneOf, readMail, seenFrom, type Finger, type Mail } from "@/lab/pane/share";
import { createGlassSong, type GlassSong } from "@/lab/pane/sound";
import { mountPane, type PaneView } from "@/lab/pane/view";

/** Recados por segundo com o dedo no vidro, e com ele parado. */
const PACE = { busy: 1 / 30, calm: 0.25 };
/** Sem notícia por este tempo, em segundos, a mão do outro se afasta do vidro. */
const LOST = 1.4;
const AWAY: Finger = { x: 0.5, y: 1.2, down: false, near: false };
const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function spaceOf(node: HTMLElement) {
  const box = node.getBoundingClientRect();
  const dock = document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? box.bottom;
  const low = dock - box.top - 22;
  return { top: 66, bottom: Math.max(node.clientHeight * 0.52, Math.min(node.clientHeight - 24, low)) };
}

export default function PaneLab() {
  const t = useTranslations("lab.items.pane");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [mirrored, setMirrored] = useState(true);
  const [met, setMet] = useState(false);
  const [meets, setMeets] = useState(0);
  const view = useRef<PaneView | null>(null);
  const song = useRef<GlassSong | null>(null);
  const mine = useRef<Finger>(AWAY);
  const theirs = useRef<Finger & { at: number }>({ ...AWAY, at: 0 });
  const held = useRef<{ pointer: number | "key" } | null>(null);
  const pencil = useRef(createPencil());
  const warmth = useRef(createWarmth());
  const guest = useRef<ReturnType<typeof createGuest> | null>(null);
  const reader = useRef(createReader(() => {}));
  const sent = useRef({ at: 0, x: 0, y: 0, near: false, dirty: false });
  const pace = useRef([0, 1].map(() => ({ x: 0, y: 0, speed: 0 })));
  const together = useRef(false);
  const keys = useRef(new Set<string>());
  const frameOf = useRef<(seconds: number) => { mine: Finger; theirs: Finger; warm: { x: number; y: number }; heat: number }>(() => ({ mine: AWAY, theirs: AWAY, warm: AWAY, heat: 0 }));
  const clock = () => performance.now() / 1000;

  const pair = useLink<Mail>({
    toy: "vidro",
    read: readMail,
    onMeet() {
      wipe();
      setMet(true);
      if (view.current) pair.read()?.send({ t: "shape", aspect: view.current.own() });
      pair.read()?.send({ t: "mode", mirrored });
    },
    onPart() {
      wipe();
      setMet(false);
      view.current?.shape(null);
    },
    onHear(mail) {
      const now = clock();
      if (mail.t === "draw") {
        const spot = reader.current.hear(mail);
        if (spot) theirs.current = { ...spot, down: true, near: true, at: now };
      }
      if (mail.t === "up") {
        reader.current.up(mail.id);
        theirs.current = { ...theirs.current, down: false, at: now };
      }
      // Com o dedo parado no vidro, o aviso só diz que ele continua lá.
      if (mail.t === "hover") theirs.current = theirs.current.down && mail.near ? { ...theirs.current, at: now } : { x: mail.x, y: mail.y, down: false, near: mail.near, at: now };
      if (mail.t === "shape" && view.current) view.current.shape(paneOf(view.current.own(), mail.aspect));
      if (mail.t === "mode") turn(mail.mirrored);
      if (mail.t === "fog") wipe();
    },
  });

  function wipe() {
    view.current?.fog();
    reader.current = createReader((from, to) => view.current?.line(from, to, true));
    theirs.current = { ...AWAY, at: 0 };
    guest.current = null;
  }
  function turn(next: boolean) {
    setMirrored(next);
    view.current?.mirror(next);
  }

  function press(x: number, y: number) {
    song.current?.wake();
    mine.current = { x, y, down: true, near: true };
    pencil.current.down({ x, y });
    view.current?.line({ x, y }, { x, y }, false);
    sent.current.dirty = true;
  }
  function slide(x: number, y: number) {
    const before = mine.current;
    mine.current = { ...before, x, y, near: true };
    sent.current.dirty = true;
    if (!before.down || !view.current) return;
    if (pencil.current.move({ x, y }, view.current.aspect)) view.current.line(before, { x, y }, false);
    else mine.current = { ...before, near: true };
  }
  function lift(near: boolean) {
    const id = pencil.current.up();
    mine.current = { ...mine.current, down: false, near };
    if (id !== null && met) pair.read()?.send({ t: "up", id });
    sent.current.dirty = true;
  }

  function onFrame(seconds: number) {
    const now = clock();
    const scene = view.current;
    const aspect = scene?.aspect ?? 1;
    // As setas andam com o dedo enquanto estão apertadas.
    if (keys.current.size) {
      const by = [...keys.current].reduce((sum, key) => [sum[0] + STEPS[key][0], sum[1] + STEPS[key][1]], [0, 0]);
      const from = mine.current.near ? mine.current : { x: 0.5, y: 0.5 };
      slide(Math.min(1, Math.max(0, from.x + (by[0] * seconds * 0.42) / aspect)), Math.min(1, Math.max(0, from.y + by[1] * seconds * 0.42)));
    }
    if (met) {
      if (now - theirs.current.at > LOST) theirs.current = { ...theirs.current, down: false, near: false };
      const busy = sent.current.dirty && now - sent.current.at > PACE.busy;
      if (busy || now - sent.current.at > PACE.calm) {
        sent.current.at = now;
        sent.current.dirty = false;
        const told = pencil.current.told();
        const { x, y, near } = mine.current;
        pair.read()?.cast(told ?? { t: "hover", x: Math.min(2, Math.max(-1, x)), y: Math.min(2, Math.max(-1, y)), near });
      }
    } else {
      guest.current ??= createGuest(() => view.current?.aspect ?? 1);
      // A visita pensa do lado de cá; o vidro espera o que ela tocou do lado de lá.
      const before = theirs.current;
      const next = guest.current.step(mine.current, together.current, seconds);
      const there = seenFrom(next, mirrored);
      if (next.down) scene?.line(before.down ? before : there, there, true);
      theirs.current = { ...next, ...there, at: now };
    }
    const seen: Finger = { ...theirs.current, ...seenFrom(theirs.current, mirrored) };
    const met_ = warmth.current.step(mine.current, seen, aspect, seconds);
    together.current = met_.together;
    if (met_.began) {
      setMeets((count) => count + 1);
      // Só um extra, e só onde existe: em iPhone, o navegador não deixa vibrar.
      if (matchMedia("(pointer: coarse)").matches && navigator.userActivation?.hasBeenActive) navigator.vibrate?.([18, 60, 34]);
    }
    if (met_.heat > 0.3 && host.current) host.current.dataset.warm = "yes";
    else if (host.current?.dataset.warm) delete host.current.dataset.warm;
    [mine.current, seen].forEach((finger, who) => {
      const one = pace.current[who];
      const speed = Math.hypot((finger.x - one.x) * aspect, finger.y - one.y) / Math.max(0.001, seconds);
      Object.assign(one, { x: finger.x, y: finger.y, speed: one.speed + (Math.min(3, speed) - one.speed) * (1 - Math.exp(-seconds * 10)) });
      song.current?.finger(who as 0 | 1, finger.y, one.speed, finger.down);
    });
    song.current?.warm(met_.heat);
    return { mine: mine.current, theirs: theirs.current, warm: met_.spot, heat: met_.heat };
  }
  useEffect(() => {
    frameOf.current = onFrame;
  });

  const { engine, failed } = useEngine(host, (node) => {
    const desk = createDesk({ volume: 0.85, limitAt: -12, room: 2.2, wet: 0.5 });
    song.current = createGlassSong(desk);
    const made = mountPane(node, { tone: TONES[tone], still, space: () => spaceOf(node), onFrame: (seconds) => frameOf.current(seconds) });
    view.current = made;
    made.mirror(mirrored);
    reader.current = createReader((from, to) => view.current?.line(from, to, true));
    return {
      paint: made.paint,
      stop() {
        song.current?.stop();
        song.current = view.current = null;
        made.stop();
        desk.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(TONES[tone]), [engine, tone]);

  const spotOf = (event: { clientX: number; clientY: number }, node: HTMLElement) => {
    const box = node.getBoundingClientRect();
    return view.current?.toPane(event.clientX - box.left, event.clientY - box.top);
  };
  const inside = ({ x, y }: { x: number; y: number }) => x >= 0 && x <= 1 && y >= 0 && y <= 1;
  const held01 = (value: number) => Math.min(1, Math.max(0, value));

  const onDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("button, a, input")) return;
    if (STEPS[event.key]) {
      event.preventDefault();
      keys.current.add(event.key);
    }
    if (event.code !== "Space") return;
    event.preventDefault();
    if (event.repeat || held.current) return;
    held.current = { pointer: "key" };
    const from = mine.current.near ? mine.current : { x: 0.5, y: 0.5 };
    press(from.x, from.y);
  });
  const onUp = useEffectEvent((event: KeyboardEvent) => {
    keys.current.delete(event.key);
    if (event.code !== "Space" || held.current?.pointer !== "key") return;
    held.current = null;
    lift(true);
  });
  const onBlur = useEffectEvent(() => {
    keys.current.clear();
    if (held.current) lift(false);
    held.current = null;
  });
  const onTouch = useEffectEvent(() => song.current?.wake());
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

  const end = (pointer: number, near: boolean) => {
    if (held.current?.pointer !== pointer) return;
    held.current = null;
    lift(near);
  };
  const choose = (next: boolean) => {
    turn(next);
    if (met) pair.read()?.send({ t: "mode", mirrored: next });
  };
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-far={met ? "person" : "guest"}
        data-meets={meets}
        className="lab-stage cursor-crosshair touch-none"
        onPointerDown={(event) => {
          const spot = spotOf(event, event.currentTarget);
          if (!spot || !inside(spot) || held.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          held.current = { pointer: event.pointerId };
          press(spot.x, spot.y);
        }}
        onPointerMove={(event) => {
          const mineNow = held.current?.pointer === event.pointerId;
          if (held.current && !mineNow) return;
          for (const one of mineNow ? (event.nativeEvent.getCoalescedEvents?.() ?? []) : []) {
            const spot = spotOf(one, event.currentTarget);
            if (spot) slide(held01(spot.x), held01(spot.y));
          }
          const spot = spotOf(event, event.currentTarget);
          if (!spot) return;
          if (mineNow) slide(held01(spot.x), held01(spot.y));
          else if (inside(spot)) slide(spot.x, spot.y);
          else if (mine.current.near) lift(false);
        }}
        onPointerUp={({ pointerId, pointerType }) => end(pointerId, pointerType === "mouse")}
        onPointerCancel={({ pointerId }) => end(pointerId, false)}
        onPointerLeave={() => !held.current && mine.current.near && lift(false)}
      />
      <p role="status" className="sr-only">
        {meets > 0 && t("touched", { count: meets })}
      </p>
      {failed && <Failed />}
      <Controls>
        <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
          <div role="group" aria-label={t("mode.name")} className="lab-pane-modes">
            <button type="button" aria-pressed={mirrored} onClick={() => choose(true)}>
              <FlipHorizontal2 aria-hidden className="size-4" />
              {t("mode.mirror")}
            </button>
            <button type="button" aria-pressed={!mirrored} onClick={() => choose(false)}>
              <Type aria-hidden className="size-4" />
              {t("mode.plain")}
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              wipe();
              if (met) pair.read()?.send({ t: "fog" });
            }}
            title={t("fog")}
            className="button border border-line bg-raised text-[0.9375rem] max-sm:size-11.5 max-sm:p-0"
          >
            <CloudFog aria-hidden className="size-4.5" />
            <span className="max-sm:sr-only">{t("fog")}</span>
          </button>
        </div>
        <Pairing pair={pair} why={t("pairWhy")} tone="primary" />
      </Controls>
    </>
  );
}
