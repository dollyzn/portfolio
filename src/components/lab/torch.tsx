"use client";

import { useEffect, useRef, useState } from "react";
import { Crosshair, Lightbulb, LightbulbOff } from "lucide-react";
import { Fraunces } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { Pairing } from "@/components/lab/pairing";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useLink, type Pair } from "@/components/lab/use-link";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { openFacing } from "@/lab/senses/facing";
import { aimOf, centreOn, nudge, wallOf, type Aim, type Centre } from "@/lab/torch/aim";
import { isTorch, readMail, type Mail } from "@/lab/torch/mail";
import { FINDS, WALL, type Beam, type FindId } from "@/lab/torch/museum";
import { createNight } from "@/lab/torch/sound";
import { mountMuseum, type Light } from "@/lab/torch/view";
import { cn } from "@/lib/utils";

const fraunces = Fraunces({ subsets: ["latin", "latin-ext"], weight: "500", style: ["normal", "italic"], preload: false });
const LIGHTS: Record<"light" | "dark", Light> = {
  light: { lamp: [1, 0.84, 0.6], wall: ["#7d3a30", "#5a241f"] },
  dark: { lamp: [0.86, 0.94, 1], wall: ["#2c5a5c", "#183a42"] },
};
/** A luz fica acima do dedo, para ele não tapar o que ela mostra. */
const ABOVE = 90;
const STEP = 60;
const isPhone = () => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 620;

type Shared = { aim: Aim & { on: boolean }; middle: { x: number; y: number } | null; centre: boolean };

function Museum({ remote, onFind }: { /** A mira que vem do celular, quando há um. */ remote: { current: Shared | null }; onFind(id: FindId): void }) {
  const t = useTranslations("lab.items.torch");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const local = useRef<Beam | null>(null);
  const night = useRef<ReturnType<typeof createNight> | null>(null);
  const [on, setOn] = useState(true);
  const [found, setFound] = useState<FindId[]>([]);
  const lit = useRef(true);

  const { engine, failed } = useEngine(host, async (node) => {
    await document.fonts.load(`19px ${fraunces.style.fontFamily}`).catch(() => {});
    const sound = createNight();
    const view = await mountMuseum(node, {
      light: LIGHTS[tone],
      font: fraunces.style.fontFamily,
      titles: { sitter: t("works.sitter"), moons: t("works.moons"), grapes: t("works.grapes"), sea: t("works.sea"), empty: t("works.empty"), sparks: t("works.sparks"), home: "" },
      still,
      target() {
        const shared = remote.current;
        if (!shared) return local.current && { ...local.current, on: lit.current };
        if (shared.centre || !shared.middle) {
          shared.centre = false;
          shared.middle = view.middle;
        }
        return { ...wallOf(shared.aim, shared.middle), on: shared.aim.on };
      },
      onFind(id, count) {
        sound.found(count);
        setFound((old) => [...old, id]);
        onFind(id);
      },
      onHappen(one, pan, near) {
        if (one.what === "bite") sound.bite(pan, near);
        else if (one.what === "hop" && view.museum.bird.goal) sound.wings(pan, near);
        else sound.steps(pan, near, one.what === "land");
      },
    });
    night.current = sound;
    return {
      ...view,
      stop() {
        night.current = null;
        view.stop();
        sound.stop();
      },
    };
  });

  const point = ({ clientX, clientY, pointerType, currentTarget }: React.PointerEvent) => {
    const box = currentTarget.getBoundingClientRect();
    const view = engine.current;
    if (view) local.current = { ...view.wallAt(clientX - box.left, clientY - box.top - (pointerType === "touch" ? ABOVE : 0)), on: true };
  };
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const step = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[event.key];
      const view = engine.current;
      if (!step || !view || remote.current || (event.target as Element).closest?.("input")) return;
      event.preventDefault();
      night.current?.wake();
      const from = local.current ?? { ...view.beam, on: true };
      local.current = { x: Math.max(0, Math.min(WALL.width, from.x + step[0])), y: Math.max(40, Math.min(WALL.height - 40, from.y + step[1])), on: true };
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [engine, remote]);

  const last = found.at(-1);
  return (
    <>
      <div ref={host} role="img" aria-label={t("scene")} data-found={found.length} className="lab-stage bg-[#07090c]" onPointerMove={point} onPointerDown={(event) => (point(event), night.current?.wake())} />
      {failed && <Failed />}
      <Controls>
        <div className="lab-torch-plate">
          <div>
            <p className={cn(fraunces.className, "text-2xl leading-none max-sm:text-xl")}>{t("count", { found: found.length, all: FINDS.length })}</p>
            <p role="status" className="mt-1 max-w-[19rem] text-[0.9375rem] leading-snug">
              {last ? t(`finds.${last}`) : t("start")}
            </p>
          </div>
          <button
            type="button"
            aria-pressed={on}
            aria-label={t("lamp")}
            title={t("lamp")}
            onClick={() => {
              lit.current = !on;
              setOn(!on);
              night.current?.click(!on);
            }}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-current/25 hover:bg-current/10"
          >
            {on ? <Lightbulb aria-hidden className="size-5" /> : <LightbulbOff aria-hidden className="size-5" />}
          </button>
        </div>
      </Controls>
    </>
  );
}

/** O celular na mão: a lente acesa, o botão de ligar e o de centrar. */
function Handle({ pair, found }: { pair: Pair<Mail>; found: FindId[] }) {
  const t = useTranslations("lab.items.torch");
  const [on, setOn] = useState(true);
  const aim = useRef<Aim>({ yaw: 0, pitch: 0 });
  const centre = useRef<Centre | null>(null);
  const lens = useRef<HTMLButtonElement>(null);
  const grip = useRef<{ x: number; y: number; moved: number } | null>(null);
  const lit = useRef(true);
  const night = useRef<ReturnType<typeof createNight> | null>(null);
  const motion = useSense((opening) => openFacing(opening), { onStart: () => void (centre.current = null) });
  const read = useRef(motion.read);
  useEffect(() => {
    read.current = motion.read;
  });
  useEffect(() => {
    const sound = createNight();
    night.current = sound;
    return () => sound.stop();
  }, []);
  const again = () => {
    centre.current = null;
    aim.current = { yaw: 0, pitch: 0 };
    pair.read()?.send({ t: "centre" });
  };

  useEffect(() => {
    let frame = 0;
    let sent = { at: 0, text: "" };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const compass = read.current();
      if (compass) {
        centre.current ??= centreOn(compass.facing);
        aim.current = aimOf(compass.facing, centre.current);
      }
      const { yaw, pitch } = aim.current;
      lens.current?.style.setProperty("--aim-x", String(Math.max(-1, Math.min(1, yaw / 40))));
      lens.current?.style.setProperty("--aim-y", String(Math.max(-1, Math.min(1, -pitch / 30))));
      const text = `${yaw.toFixed(2)}${pitch.toFixed(2)}${lit.current}`;
      // Parado, um recado de vez em quando basta: o canal ligeiro pode perder o último.
      if (now - sent.at < (text === sent.text ? 250 : 15)) return;
      sent = { at: now, text };
      pair.read()?.cast({ t: "aim", yaw, pitch, on: lit.current });
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [pair]);

  const last = found.at(-1);
  return (
    <>
      <div className="lab-stage lab-torch-hand">
        <button
          ref={lens}
          type="button"
          aria-pressed={on}
          aria-label={t("lamp")}
          className="lab-torch-lens"
          onPointerDown={(event) => {
            grip.current = { x: event.clientX, y: event.clientY, moved: 0 };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={({ clientX, clientY }) => {
            const held = grip.current;
            if (!held) return;
            const [dx, dy] = [clientX - held.x, clientY - held.y];
            held.moved += Math.hypot(dx, dy);
            if (motion.state !== "on") aim.current = nudge(aim.current, dx, dy);
            Object.assign(held, { x: clientX, y: clientY });
          }}
          onClick={() => {
            const dragged = (grip.current?.moved ?? 0) > 12;
            grip.current = null;
            if (dragged) return;
            lit.current = !on;
            setOn(!on);
            night.current?.click(!on);
          }}
        >
          <span aria-hidden className="lab-torch-bulb" />
        </button>
        <p role="status" className="max-w-[20rem] px-6 text-center leading-snug">
          {last ? t(`finds.${last}`) : t(motion.state === "on" ? "point" : "drag")}
        </p>
      </div>
      <Controls>
        <button type="button" onClick={again} className={cn("button", motion.state === "on" ? "button-primary" : "button-quiet text-[0.9375rem]")}>
          <Crosshair aria-hidden className="size-5" />
          {t("centre")}
        </button>
        <SenseCard id="motion" sense={motion} why={t("why")} privacy={t("privacy")} without={t("without")} next />
      </Controls>
    </>
  );
}

export default function TorchLab() {
  const t = useTranslations("lab.items.torch");
  const remote = useRef<Shared | null>(null);
  const meeting = useRef({ first: false });
  const [role, setRole] = useState<"museum" | "torch" | null>(null);
  const [found, setFound] = useState<FindId[]>([]);
  const pair = useLink<Mail>({
    toy: "lanterna",
    read: readMail,
    onMeet(first) {
      meeting.current = { first };
      pair.read()?.send({ t: "role", phone: isPhone() });
    },
    onPart() {
      remote.current = null;
      setRole(null);
    },
    onHear(mail) {
      if (mail.t === "role") {
        const torch = isTorch(isPhone(), mail.phone, meeting.current.first);
        setRole(torch ? "torch" : "museum");
        setFound([]);
        remote.current = torch ? null : { aim: { yaw: 0, pitch: 0, on: true }, middle: null, centre: true };
      }
      if (mail.t === "aim" && remote.current) remote.current.aim = mail;
      if (mail.t === "centre" && remote.current) remote.current.centre = true;
      if (mail.t === "found") {
        setFound((old) => [...old, mail.id]);
        navigator.vibrate?.([30, 60, 30]);
      }
    },
  });
  return (
    <>
      {role === "torch" ? <Handle pair={pair} found={found} /> : <Museum remote={remote} onFind={(id) => void pair.read()?.send({ t: "found", id })} />}
      <Controls>
        <Pairing pair={pair} why={t("pairWhy")} tone="primary" />
      </Controls>
    </>
  );
}
