"use client";

import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react";
import { AudioLines, Drum, Eraser, Guitar, Hand, ImageDown, Pause, Piano, Play, Shuffle, Trash2, Undo2 } from "lucide-react";
import { Bricolage_Grotesque } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { useAwakeScreen } from "@/components/lab/use-awake-screen";
import { useEngine } from "@/components/lab/use-engine";
import { toneNow, useStill, useTone } from "@/components/lab/use-tone";
import { loadPiano } from "@/lab/audio/piano";
import { keepCanvas } from "@/lab/keep";
import { cellsOf, drumAt, DRUMS, INKS, notesOf, RINGS, SLEEVES, STEPS, TUNES, type Ink, type Stroke } from "@/lab/vinyl/press";
import { createDeck, type Deck } from "@/lab/vinyl/sound";
import { mountDeck, type DeckView, type Paint } from "@/lab/vinyl/view";
import { cn } from "@/lib/utils";

const poster = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], weight: ["500", "700"], preload: false });
const PAINT: Record<"light" | "dark", Paint> = {
  light: { table: "#ffc61a", shade: "rgba(122, 74, 0, 0.28)", disc: "#fff8e6", groove: "#e6d7b2", edge: "#e9dbb8", label: "#ff5a36", print: "#2a0f08", metal: "#ffe9a8", dark: "#24122b", inks: { piano: "#2346e0", bass: "#24122b", drums: "#e3342f", chords: "#0a9367" } },
  dark: { table: "#321058", shade: "rgba(8, 0, 20, 0.45)", disc: "#17101f", groove: "#2c2238", edge: "#3a2d4a", label: "#ff7a4d", print: "#210a2e", metal: "#f3d9ff", dark: "#0c0612", inks: { piano: "#7fa2ff", bass: "#ffd23f", drums: "#ff6b5e", chords: "#52e0a4" } },
};
const ICONS: Record<Ink, typeof Piano> = { piano: Piano, bass: Guitar, drums: Drum, chords: AudioLines };
const ACTS = { spin: Play, undo: Undo2, clear: Trash2, another: Shuffle, save: ImageDown } as const;
type Tool = Ink | "wipe" | "hand";
const TAU = Math.PI * 2;
/** Um traço novo só ganha um ponto depois de andar isto, em partes da volta e do raio. */
const NEAR = 0.0035;
const MOST = 160;
/** O teclado arranha em oitavos de volta. */
const NUDGE = 1 / 8;

export default function VinylLab() {
  const t = useTranslations("lab.items.vinyl");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const deck = useRef<Deck | null>(null);
  const view = useRef<DeckView | null>(null);
  const [tool, setTool] = useState<Tool>("piano");
  const [strokes, setStrokes] = useState<readonly Stroke[]>([]);
  const [playing, setPlaying] = useState(false);
  const [spinning, setSpinning] = useState(true);
  const [sleeve, setSleeve] = useState(0);
  const all = useRef<readonly Stroke[]>([]);
  const held = useRef(new Map<number, { stroke: Stroke; heard: Set<string> } | { goal: number; angle: number }>());
  /** O que o disco toca agora, e se a borracha andou desde então. */
  const score = useRef("");
  const rubbed = useRef(false);
  const ring = useRef(6);
  const intro = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  const settle = (next: readonly Stroke[], { hurry = false, redraw = true } = {}) => {
    all.current = next.slice(-MOST);
    setStrokes(all.current);
    const notes = notesOf(all.current);
    score.current = JSON.stringify(notes);
    deck.current?.press(notes, hurry);
    view.current?.hear(notes);
    if (redraw) view.current?.draw(all.current);
  };
  const go = async () => {
    await deck.current?.wake().catch(() => {});
    if (deck.current) setPlaying(true);
  };
  const hush = () => clearInterval(intro.current);
  /** Um disco pronto se desenha sozinho, traço por traço. */
  const show = (which: number) => {
    hush();
    setSleeve(which);
    const whole = SLEEVES[which % SLEEVES.length];
    if (still) return settle(whole, { hurry: true });
    // A música já nasce inteira: quem ouve não espera o pincel.
    settle(whole, { hurry: true, redraw: false });
    view.current?.draw([]);
    let [at, dot] = [0, 0];
    intro.current = setInterval(() => {
      for (let quick = 0; quick < 7; quick++) {
        const stroke = whole[at];
        if (!stroke) return hush();
        const part: Stroke = { ink: stroke.ink, dots: stroke.dots.slice(0, dot + 1) };
        view.current?.grow(part, dot);
        if (++dot >= stroke.dots.length) [at, dot] = [at + 1, 0];
      }
    }, 16);
  };
  const begin = useRef({ show, go });
  useEffect(() => void (begin.current = { show, go }));

  const { failed } = useEngine(host, async (node) => {
    await document.fonts.load(`700 40px ${poster.style.fontFamily}`).catch(() => {});
    const sound = createDeck();
    deck.current = sound;
    const made = mountDeck(node, {
      paint: PAINT[toneNow()],
      still,
      font: poster.style.fontFamily,
      label: [t("side"), t("speed")],
      turn(seconds) {
        sound.step(seconds);
        return { pos: sound.pos, speed: sound.speed };
      },
      foot: () => (document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? node.clientHeight) - node.getBoundingClientRect().top,
    });
    view.current = made;
    void sound.ready.then(() => {
      if (deck.current !== sound) return;
      begin.current.show(0);
      if (navigator.userActivation?.hasBeenActive) void begin.current.go();
    });
    // Sem o piano gravado, as outras três tintas tocam do mesmo jeito.
    loadPiano().then((strings) => deck.current === sound && sound.give(strings), () => {});
    return {
      stop() {
        clearInterval(intro.current);
        deck.current = view.current = null;
        made.stop();
        sound.stop();
      },
    };
  });
  useEffect(() => view.current?.paint(PAINT[tone]), [tone]);
  useAwakeScreen(playing);

  const place = (event: React.PointerEvent) => {
    const box = host.current!.getBoundingClientRect();
    return view.current!.at(event.clientX - box.left, event.clientY - box.top, deck.current!.pos);
  };
  /** O que o pincel encosta soa na hora, sem esperar a volta. */
  const hear = (stroke: Stroke, heard: Set<string>) => {
    if (stroke.ink === "wipe") return;
    for (const [, at] of cellsOf(stroke.dots.slice(-2))) {
      const key = stroke.ink === "drums" ? `${drumAt(at)}` : `${at}`;
      if (heard.has(key)) continue;
      heard.clear();
      heard.add(key);
      deck.current?.touch({ ink: stroke.ink, note: stroke.ink === "piano" || stroke.ink === "bass" ? TUNES[stroke.ink][at] : stroke.ink === "chords" ? Math.min(5, at >> 1) : DRUMS.indexOf(drumAt(at)) });
    }
  };
  const down = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!view.current || !deck.current) return;
    void go();
    const { dot, angle, zone } = place(event);
    if (zone === "out") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    hush();
    if (tool === "hand" || zone === "hold") {
      const goal = deck.current.pos;
      held.current.set(event.pointerId, { goal, angle });
      deck.current.hold(goal);
      return;
    }
    // O desenho pronto podia estar no meio: aparece inteiro antes do primeiro traço.
    view.current.draw(all.current);
    const one = { stroke: { ink: tool, dots: [dot] } as Stroke, heard: new Set<string>() };
    held.current.set(event.pointerId, one);
    view.current.grow(one.stroke, 0);
    if (tool === "wipe") rubbed.current = true;
    hear(one.stroke, one.heard);
  };
  const move = (event: React.PointerEvent) => {
    const one = held.current.get(event.pointerId);
    if (!one || !view.current || !deck.current) return;
    const { dot, angle } = place(event);
    if ("goal" in one) {
      const by = Math.atan2(Math.sin(angle - one.angle), Math.cos(angle - one.angle));
      one.goal += by / TAU;
      one.angle = angle;
      deck.current.hold(one.goal);
      return;
    }
    const last = one.stroke.dots.at(-1)!;
    if (Math.hypot(dot.turn - last.turn, dot.far - last.far) < NEAR) return;
    one.stroke.dots.push(dot);
    view.current.grow(one.stroke, one.stroke.dots.length - 1);
    if (one.stroke.ink === "wipe") rubbed.current = true;
    hear(one.stroke, one.heard);
  };
  /** A borracha cala enquanto apaga. Só prensa de novo quando alguma nota mudou. */
  const rub = () => {
    if (!rubbed.current) return;
    rubbed.current = false;
    const wipes = [...held.current.values()].flatMap((one) => ("stroke" in one && one.stroke.ink === "wipe" ? [one.stroke] : []));
    const notes = notesOf([...all.current, ...wipes]);
    const next = JSON.stringify(notes);
    if (!wipes.length || next === score.current) return;
    score.current = next;
    deck.current?.rub(notes);
    view.current?.hear(notes);
  };
  // O dedo parado continua riscando: é o disco que anda debaixo dele.
  const resting = useRef(new Map<number, { clientX: number; clientY: number }>());
  const rest = useEffectEvent(() => {
    resting.current.forEach((point, pointerId) => move({ ...point, pointerId } as React.PointerEvent));
    rub();
  });
  useEffect(() => {
    const often = setInterval(() => rest(), 30);
    return () => clearInterval(often);
  }, []);
  const up = (event: React.PointerEvent) => {
    const one = held.current.get(event.pointerId);
    resting.current.delete(event.pointerId);
    if (!one) return;
    held.current.delete(event.pointerId);
    if ("goal" in one) {
      if (![...held.current.values()].some((other) => "goal" in other)) deck.current?.hold(null);
      return;
    }
    settle([...all.current, one.stroke]);
  };
  const toggle = () => {
    deck.current?.spin(!spinning);
    setSpinning(!spinning);
  };
  const clear = () => {
    hush();
    settle([], { hurry: true });
  };
  const act = (what: "spin" | "undo" | "clear" | "another" | "save") => {
    if (what === "spin") return toggle();
    if (what === "clear") return clear();
    if (what === "save") return view.current && void keepCanvas(view.current.cover(t("cover"), t("coverLine", { count: notesOf(all.current).length })), `${t("file")}.png`);
    if (what === "another") {
      void go();
      return show(sleeve + 1);
    }
    hush();
    settle(all.current.slice(0, -1));
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("a, input")) return;
    const number = Number(event.key) - 1;
    if (INKS[number]) return setTool(INKS[number]);
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      ring.current = Math.min(RINGS - 1, Math.max(0, ring.current + (event.key === "ArrowUp" ? 1 : -1)));
      return view.current?.point(ring.current);
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      if (!deck.current) return;
      void go();
      deck.current.hold(deck.current.pos + (event.key === "ArrowRight" ? NUDGE : -NUDGE));
      clearTimeout(letGo.current);
      letGo.current = setTimeout(() => deck.current?.hold(null), 240);
      return;
    }
    if (event.code !== "Space" || event.repeat || (event.target as Element).closest?.("button")) return;
    event.preventDefault();
    if (!deck.current) return;
    void go();
    hush();
    view.current?.point(ring.current);
    const ink = tool === "hand" ? "piano" : tool;
    const stroke: Stroke = { ink, dots: [{ turn: Math.round(deck.current.pos * STEPS) / STEPS, far: (ring.current + 0.5) / RINGS }] };
    hear(stroke, new Set());
    settle([...all.current, stroke]);
  });
  const letGo = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const key = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("keydown", key);
      clearTimeout(letGo.current);
    };
  }, []);

  const pick = "lab-vinyl-tool";
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-strokes={strokes.length}
        data-running={playing}
        className={cn("lab-stage touch-none", tool === "hand" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair")}
        onPointerDown={(event) => {
          resting.current.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
          down(event);
        }}
        onPointerMove={(event) => {
          if (resting.current.has(event.pointerId)) resting.current.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
          move(event);
        }}
        onPointerUp={up}
        onPointerCancel={up}
      />
      {failed && <Failed />}
      <Controls>
        {!playing && (
          <button type="button" onClick={() => void go()} className="button button-primary">
            <Play aria-hidden className="size-4.5" />
            {t("drop")}
          </button>
        )}
        <div className="lab-vinyl-case">
          <div role="group" aria-label={t("inks")} className="flex">
            {INKS.map((ink) => {
              const Icon = ICONS[ink];
              return (
                <button key={ink} type="button" aria-pressed={tool === ink} onClick={() => setTool(ink)} className={pick} style={{ "--ink-of": PAINT[tone].inks[ink] } as CSSProperties}>
                  <span aria-hidden className="lab-vinyl-pot" data-ink={ink}>
                    <Icon className="size-4.5" />
                  </span>
                  <span>{t(`ink.${ink}`)}</span>
                </button>
              );
            })}
            <button type="button" aria-pressed={tool === "wipe"} onClick={() => setTool("wipe")} className={pick}>
              <span aria-hidden className="lab-vinyl-pot">
                <Eraser className="size-4.5" />
              </span>
              <span>{t("wipe")}</span>
            </button>
            <button type="button" aria-pressed={tool === "hand"} onClick={() => setTool("hand")} className={pick}>
              <span aria-hidden className="lab-vinyl-pot">
                <Hand className="size-4.5" />
              </span>
              <span>{t("scratch")}</span>
            </button>
          </div>
          <div className="flex justify-between">
            {(["spin", "undo", "clear", "another", "save"] as const).map((what) => {
              const Icon = what === "spin" && spinning ? Pause : ACTS[what];
              const name = t(what === "spin" && spinning ? "brake" : what);
              return (
                <button key={what} type="button" onClick={() => act(what)} disabled={!strokes.length && what !== "spin" && what !== "another"} title={name} className="icon-button hover:bg-surface disabled:opacity-40">
                  <Icon aria-hidden className="size-5" />
                  <span className="sr-only">{name}</span>
                </button>
              );
            })}
          </div>
        </div>
        <p role="status" className="sr-only">
          {t("count", { count: strokes.length })}
        </p>
      </Controls>
    </>
  );
}
