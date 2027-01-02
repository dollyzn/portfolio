"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Flame, Music2, Sparkle, TreePine, Wind } from "lucide-react";
import { Amatic_SC } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { useAwakeScreen } from "@/components/lab/use-awake-screen";
import { useEngine } from "@/components/lab/use-engine";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createDesk } from "@/lab/audio/desk";
import { NOTES, PAUSE, type Kind } from "@/lab/fire/protocol";
import { createRing, type Ring, type RingView } from "@/lab/fire/ring";
import { createHearth, type Hearth } from "@/lab/fire/sound";
import { mountFire, type FireView, type Paint } from "@/lab/fire/view";
import { trailStore } from "@/lab/trail";
import { cn } from "@/lib/utils";

const chalk = Amatic_SC({ subsets: ["latin", "latin-ext"], weight: "700", preload: false });
const PAINTS: Record<"light" | "dark", Paint> = {
  light: { night: "#3a3a6b", dusk: "#c9727a", earth: "#6a4a58", leaf: "#3d6468", chalk: "#fff3dc" },
  dark: { night: "#0b0f1f", dusk: "#2b2547", earth: "#33262f", leaf: "#1f4043", chalk: "#f4e8d2" },
};
const DEEDS = ["glow", "blow", "log", "note"] as const;
const ICONS = { glow: Sparkle, blow: Wind, log: TreePine, note: Music2 } satisfies Record<Kind, typeof Flame>;
/** As dez notas no teclado, da esquerda para a direita. */
const LETTERS = "asdfghjklç";
/** Quem ouve a tela recebe no máximo um gesto dos outros a cada tantos ms. */
const CALM = 5000;
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const clock = () => performance.now();

const footOf = (node: HTMLElement) => {
  const box = node.getBoundingClientRect();
  const top = document.querySelector(innerWidth >= 768 ? ".lab-controls" : ".lab-dock")?.getBoundingClientRect().top ?? box.bottom - 90;
  return clamp(box.bottom - top, 60, box.height * 0.5);
};

export default function FireLab() {
  const t = useTranslations("lab.items.fire");
  const tone = useTone();
  const still = useStill();
  const host = useRef<HTMLDivElement>(null);
  const ring = useRef<Ring | null>(null);
  const hearth = useRef<Hearth | null>(null);
  const scene = useRef<FireView | null>(null);
  const grip = useRef<number | null>(null);
  const tune = useRef(3);
  const spoke = useRef(-CALM);
  const [view, setView] = useState<RingView>({ state: "joining", here: 1, all: 1 });
  const [resting, setResting] = useState(false);
  const [told, setTold] = useState("");
  const mark = (name: string, value: string | number) => void (host.current && (host.current.dataset[name] = String(value)));
  /** O nome do gesto com o número de quem o fez: serve aos testes, e não diz quem é ninguém. */
  const count = (name: string) => mark(name, Number(host.current?.dataset[name] ?? 0) + 1);

  const { engine, failed } = useEngine(host, (node) => {
    const desk = createDesk({ volume: 0.85, limitAt: -12, room: 2.6, wet: 0.5 });
    const made = createRing({
      onView: setView,
      onDeed({ id, kind, note, mine }) {
        look.deed(kind, id, note);
        sound.deed(kind, id, note, look.sideOf(id));
        count(mine ? "mine" : "theirs");
        if (mine || clock() - spoke.current < CALM) return;
        spoke.current = clock();
        setTold(t(`did.${kind}`));
      },
      onCome(id) {
        sound.come(id);
        setTold(t("came"));
      },
      onGo(id) {
        sound.go(id);
        setTold(t("went"));
      },
    });
    const sound = createHearth(desk, () => ({ heat: made.heat, sparks: [...made.sparks.values()].map(({ id, far }) => ({ id, near: 1 - far / 100, side: look.sideOf(id) })) }));
    const look = mountFire(node, {
      paint: PAINTS[tone],
      still,
      foot: () => footOf(node),
      head: () => (node.clientHeight < 480 ? 74 : 92),
      step(_, now) {
        const { heat, me, sparks } = made;
        sound.burn(now, heat);
        node.dataset.heat = heat.toFixed(2);
        return { heat, sparks: [...sparks.values()].map(({ id, turn, far }) => ({ id, turn, far, mine: id === me })) };
      },
    });
    ring.current = made;
    hearth.current = sound;
    scene.current = look;
    // Quem veio da galeria já clicou no site, e o som pode começar sozinho.
    if (navigator.userActivation?.hasBeenActive) sound.wake();
    if (!document.hidden) made.open();
    return {
      paint: look.paint,
      stop() {
        ring.current = hearth.current = scene.current = null;
        made.close();
        look.stop();
        sound.stop();
        desk.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(PAINTS[tone]), [engine, tone]);
  useAwakeScreen(view.state !== "asleep");

  /** Qualquer gesto liga o som e acorda quem ficou muito tempo parado. */
  const rouse = () => {
    hearth.current?.wake();
    ring.current?.open();
  };
  const act = (kind: Kind, note?: number) => {
    rouse();
    // Sem estrela escolhida, a melodia passeia para perto.
    if (kind === "note") tune.current = note ?? clamp(tune.current + [-2, -1, 1, 1, 2][Math.floor(Math.random() * 5)], 0, NOTES - 1);
    if (!ring.current?.act(kind, kind === "note" ? tune.current : 0)) return;
    trailStore.mark("fire", 2);
    if (kind !== "log") return;
    setResting(true);
    setTimeout(() => setResting(false), PAUSE.log);
  };
  const walk = (turn: number, far: number) => {
    const made = ring.current;
    const mine = made?.sparks.get(made.me);
    if (made && mine) made.move(mine.turn + turn, mine.far + far);
  };
  const spot = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top] as const;
  };
  const moveTo = (x: number, y: number) => {
    const seat = scene.current?.seatAt(x, y);
    if (seat) ring.current?.move(seat.turn, seat.far);
  };

  const onHide = useEffectEvent(() => {
    // Aba escondida não fica sentada à roda. E quem adormeceu só acorda se quiser.
    if (document.hidden) ring.current?.close();
    else if (view.state !== "asleep") ring.current?.open();
  });
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("input, [role=dialog]")) return;
    const way = { ArrowLeft: [9, 0], ArrowRight: [-9, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
    if (way) {
      event.preventDefault();
      rouse();
      return walk(way[0], way[1]);
    }
    if (event.repeat) return;
    const note = LETTERS.indexOf(event.key.toLowerCase());
    if (event.key.length === 1 && note >= 0) return act("note", note);
    const deed = DEEDS[Number(event.key) - 1];
    if (deed) act(deed);
  });
  useEffect(() => {
    const [hide, key] = [() => onHide(), (event: KeyboardEvent) => onKey(event)];
    document.addEventListener("visibilitychange", hide);
    addEventListener("keydown", key);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      removeEventListener("keydown", key);
    };
  }, []);

  const others = view.all - view.here;
  const status = view.state !== "in" ? t(`states.${view.state}`) : view.here < 2 ? t("only", { others }) : t("here", { here: view.here - 1, others });
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-state={view.state}
        data-here={view.here}
        data-all={view.all}
        className="lab-stage touch-none"
        onPointerDown={(event) => {
          rouse();
          const [x, y] = spot(event);
          const where = scene.current?.at(x, y, ring.current?.me ?? 0);
          if (where === "me") act("glow");
          if (where === "fire") act("blow");
          if (where === "sky") act("note", scene.current?.noteAt(x));
          if (where !== "me" && where !== "ground") return;
          if (where === "ground") moveTo(x, y);
          event.currentTarget.setPointerCapture(event.pointerId);
          grip.current = event.pointerId;
        }}
        onPointerMove={(event) => {
          if (grip.current === event.pointerId) moveTo(...spot(event));
        }}
        onPointerUp={() => void (grip.current = null)}
        onPointerCancel={() => void (grip.current = null)}
      />
      {failed && <Failed />}
      <p role="status" className="sr-only">
        {told}
      </p>
      <Controls>
        <div className="lab-fire-note">
          <p role="status" className={chalk.className}>
            {status}
          </p>
          <p>{t("privacy")}</p>
          {view.state === "asleep" && (
            <button type="button" onClick={rouse} className="button button-primary min-h-11">
              <Flame aria-hidden className="size-4.5" />
              {t("wake")}
            </button>
          )}
        </div>
        <div role="group" aria-label={t("gestures")} className="lab-fire-row">
          {DEEDS.map((kind) => {
            const Icon = ICONS[kind];
            return (
              <button key={kind} type="button" aria-disabled={kind === "log" && resting} onClick={() => act(kind)} className={cn(kind === "log" && resting && "lab-fire-rest")}>
                <Icon aria-hidden className="size-5" />
                {t(`does.${kind}`)}
              </button>
            );
          })}
        </div>
      </Controls>
    </>
  );
}
