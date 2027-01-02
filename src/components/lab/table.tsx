"use client";

import { useEffect, useRef, useState } from "react";
import { Clapperboard, Square, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Clip } from "@/components/lab/clip";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useAwakeScreen } from "@/components/lab/use-awake-screen";
import { useDock } from "@/components/lab/use-dock";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { Xray } from "@/components/lab/xray";
import { createLoop, grain, onSize } from "@/lab/loop";
import { film, videoKind, type Film } from "@/lab/record";
import { createBoard, PLAYS, TOYS, type Board, type Placed, type Toy } from "@/lab/table/board";
import { createLight, INKS, type Lit } from "@/lab/table/light";
import { BPM, cutOf, MOST, PARTS, play, styleOf, type Hit, type Part } from "@/lab/table/score";
import { openLookout, type Seen } from "@/lab/table/see";
import { createCombo, type Combo, type Seat } from "@/lab/table/sound";
import type { State } from "@/lab/table/track";
import { BONE, DIM, GOLD } from "@/lab/xray";

/** Onde cada coisa começa, em partes do espaço livre da mesa. As quatro primeiras já estão nela. */
const SPOTS: Record<Toy, readonly [x: number, y: number, angle: number]> = { cap: [0.17, 0.34, 0], eraser: [0.37, 0.8, -0.35], mug: [0.5, 0.27, 0.5], key: [0.8, 0.44, -0.7], pencil: [0.68, 0.78, 0.25], button: [0.25, 0.56, 0], spoon: [0.72, 0.2, 0.3], orange: [0.14, 0.78, 0] };
const FIRST: readonly Toy[] = ["cap", "eraser", "mug", "key"];
/** O arco do giro, em radianos, para cada lado. */
const ARC = 2.4;
const turnOf = (angle: number) => Math.max(-ARC, Math.min(ARC, Math.atan2(Math.sin(angle), Math.cos(angle))));
const openOf = (turn: number) => Math.log(cutOf(turn) / 190) / Math.log(15000 / 190);
const orbitOf = (radius: number) => radius * 1.32 + 15;

type Word = "place" | "touch" | "dark" | "moved" | "unsure" | "faint" | "full" | null;
/** O que a página mostra de cada objeto. O resto muda a cada quadro e fica fora do React. */
type Item = { id: number; part: Part; toy?: Toy; state: State };
type Thing = Placed & { id: number; on: boolean; turn: number; goal: { x: number; y: number } | null };
type Hold = { id: number; way: "move" | "spin"; dx: number; dy: number; from: number; moved: boolean };
const clock = () => performance.now();
const idOf = (toy: Toy) => -1 - TOYS.indexOf(toy);

export default function TableLab() {
  const t = useTranslations("lab.items.table");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const combo = useRef<Combo | null>(null);
  const board = useRef<Board | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const size = useRef({ width: 1, height: 1, foot: 0.12 });
  const toys = useRef<Thing[]>([]);
  const fresh = useRef(true);
  /** O que a câmera viu por último, e onde a tela está desenhando cada objeto agora. */
  const seen = useRef<Seen | null>(null);
  const shown = useRef(new Map<number, { x: number; y: number; angle: number; scale: number }>());
  const parts = useRef(new Map<number, Part>());
  const lit = useRef<Lit[]>([]);
  const links = useRef<[number, number][]>([]);
  const holds = useRef(new Map<number, Hold>());
  const handles = useRef(new Map<number, HTMLButtonElement>());
  const reel = useRef<Film | null>(null);
  const [items, setItems] = useState<Item[]>(() => FIRST.map((toy) => ({ id: idOf(toy), part: PLAYS[toy], toy, state: "here" })));
  const [picked, setPicked] = useState<number | null>(null);
  const [word, setWord] = useState<Word>(null);
  const [guide, setGuide] = useState(true);
  const [thumbs, setThumbs] = useState<Partial<Record<Toy, string>>>({});
  const [joined, setJoined] = useState(0);
  const [touched, setTouched] = useState(false);
  const [filming, setFilming] = useState(false);
  const [clip, setClip] = useState<Blob | null>(null);
  const until = useRef(0);

  const say = (next: Word, ms = 0) => {
    if (clock() < until.current && !ms) return;
    until.current = ms ? clock() + ms : 0;
    setWord(next);
  };

  const see = (next: Seen) => {
    const before = seen.current;
    seen.current = next;
    const changed = !before || next.things.length !== before.things.length || next.things.some(({ id, state }, at) => before.things[at]?.id !== id || before.things[at].state !== state);
    if (changed) setItems(next.things.filter(({ id }) => parts.current.has(id)).map(({ id, state }) => ({ id, state, part: parts.current.get(id)! })));
    if (next.bumped && before) say("moved", 2400);
    else if (next.light < 26) say("dark");
    else say(next.things.length ? null : "touch");
  };

  const camera = useSense((opening) => openLookout(opening, see), {
    onStart: () => {
      combo.current?.wake();
      seen.current = null;
      parts.current.clear();
      shown.current.clear();
      setItems([]);
      setPicked(null);
      setGuide(true);
      say("place", 2600);
    },
    onStop: () => {
      seen.current = null;
      fresh.current = true;
      setPicked(null);
      setWord(null);
      setItems(toys.current.filter(({ on }) => on).map(({ id, toy }) => ({ id, toy, part: parts.current.get(id) ?? PLAYS[toy], state: "here" })));
    },
  });
  const live = camera.state === "on";
  /** A imagem da câmera cobre a tela e perde as bordas: a conta de ida e a de volta. */
  const frameOf = ({ width, height }: { width: number; height: number }) => {
    const k = Math.max(size.current.width / width, size.current.height / height);
    return { k, left: (size.current.width - width * k) / 2, top: (size.current.height - height * k) / 2 };
  };
  const introduce = async (x: number, y: number) => {
    const [eye, view] = [camera.read(), seen.current];
    if (!eye || !view) return;
    if (view.things.length >= MOST) return say("full", 2600);
    const { k, left, top } = frameOf(view);
    combo.current?.tap();
    const thing = await eye.add((x - left) / k / view.width, (y - top) / k / view.height);
    if (camera.read() !== eye) return;
    if (!thing) return say("unsure", 3200);
    const taken = new Set(seen.current?.things.map(({ id }) => parts.current.get(id)));
    parts.current.set(thing.id, PARTS.find((part) => !taken.has(part)) ?? "piano");
    setItems((old) => [...old.filter(({ id }) => id !== thing.id), { id: thing.id, part: parts.current.get(thing.id)!, state: "here" }]);
    setGuide(false);
    say(thing.clear < 0.3 ? "faint" : null, thing.clear < 0.3 ? 3600 : 1);
  };
  const forget = (id: number) => {
    setPicked(null);
    if (id < 0) return toss(toys.current.find((one) => one.id === id)!);
    camera.read()?.drop(id);
    parts.current.delete(id);
    shown.current.delete(id);
    if (seen.current) seen.current = { ...seen.current, things: seen.current.things.filter((one) => one.id !== id) };
    setItems((old) => old.filter((one) => one.id !== id));
  };
  const choose = (id: number, part: Part) => {
    combo.current?.wake();
    parts.current.set(id, part);
    setItems((old) => old.map((one) => (one.id === id ? { ...one, part } : one)));
  };

  /** O espaço da mesa que os botões não cobrem. */
  const room = () => {
    const { width, height, foot } = size.current;
    return { width, height: height * (1 - Math.min(0.5, foot)), top: Math.min(64, height * 0.1) };
  };
  const spotOf = (toy: Toy) => {
    const { width, height, top } = room();
    const [x, y] = SPOTS[toy];
    return { x: width * x, y: top + (height - top) * y };
  };
  const toss = (one: Thing) => {
    one.on = false;
    fresh.current = true;
    setItems((old) => old.filter(({ id }) => id !== one.id));
  };
  const bring = (toy: Toy) => {
    combo.current?.wake();
    setTouched(true);
    const one = toys.current.find((thing) => thing.toy === toy)!;
    if (one.on) return forget(one.id);
    Object.assign(one, { on: true, x: size.current.width / 2, y: size.current.height * 1.1, lift: 1, goal: spotOf(toy) });
    toys.current = [...toys.current.filter((thing) => thing !== one), one];
    setItems((old) => [...old, { id: one.id, toy, part: parts.current.get(one.id) ?? PLAYS[toy], state: "here" }]);
  };

  const { failed } = useEngine(host, (node) => {
    const view = Object.assign(document.createElement("canvas"), { className: "absolute inset-0 size-full" });
    node.prepend(view);
    const lamp = createLight(view, still);
    const desk = createBoard();
    [canvas.current, board.current] = [view, desk];
    setThumbs(Object.fromEntries(TOYS.map((toy) => [toy, desk.thumb(toy)])));
    if (!toys.current.length) toys.current = TOYS.map((toy) => ({ id: idOf(toy), toy, x: 0, y: 0, angle: SPOTS[toy][2], turn: 0, lift: 0, on: FIRST.includes(toy), goal: null }));
    /** As batidas marcadas, à espera da hora em que se ouvem. */
    let due: { id: number; hit: Hit; at: number }[] = [];
    const made = createCombo((id, hit, at) => void due.push({ id, hit, at }));
    combo.current = made;
    let [level, silent, told, count, frame] = [0, 0, 0, -1, -1];
    const fit = () => {
      const { width, height } = size.current;
      lamp.size(width, height, Math.min(devicePixelRatio, [1.5, 1, 0.7][level]) * grain());
    };
    const placeAll = (before: { width: number; height: number } | null) => {
      for (const one of toys.current) {
        if (before) Object.assign(one, { x: (one.x / before.width) * size.current.width, y: (one.y / before.height) * size.current.height });
        else Object.assign(one, spotOf(one.toy));
      }
      fresh.current = true;
    };
    const unsize = onSize(node, (width, height) => {
      const before = size.current.width > 1 ? { ...size.current } : null;
      Object.assign(size.current, { width, height });
      desk.size(width, height, tone === "dark");
      fit();
      placeAll(before);
    });
    const loop = createLoop({
      heavy: true,
      levels: 3,
      onLevel: (next) => ((level = next), fit(), (fresh.current = true)),
      step(seconds) {
        const { width, height } = size.current;
        const eye = camera.read();
        const view = seen.current;
        const list: Lit[] = [];
        if (eye) {
          if (eye.video.currentTime !== frame) lamp.show(eye.video);
          frame = eye.video.currentTime;
          if (view) {
            const { k, left, top } = frameOf(view);
            for (const thing of view.things) {
              const part = parts.current.get(thing.id);
              if (!part) continue;
              const goal = { x: left + thing.x * k, y: top + thing.y * k, angle: thing.angle, scale: thing.scale * k };
              const mine = shown.current.get(thing.id) ?? { ...goal };
              shown.current.set(thing.id, mine);
              // A leitura chega umas quinze vezes por segundo: a tela preenche o caminho.
              const ease = Math.hypot(goal.x - mine.x, goal.y - mine.y) > 160 ? 1 : 1 - Math.exp(-seconds * 20);
              mine.x += (goal.x - mine.x) * ease;
              mine.y += (goal.y - mine.y) * ease;
              mine.scale += (goal.scale - mine.scale) * ease;
              mine.angle += Math.atan2(Math.sin(goal.angle - mine.angle), Math.cos(goal.angle - mine.angle)) * ease;
              const turn = thing.round ? 0 : turnOf(mine.angle);
              list.push({ id: thing.id, part, x: mine.x, y: mine.y, radius: thing.radius * mine.scale, angle: mine.angle, outline: thing.outline.map(([x, y]) => [x * mine.scale, y * mine.scale]), live: thing.state !== "gone", open: openOf(turn), turn, round: thing.round });
            }
          }
        } else {
          for (const one of toys.current) {
            const held = [...holds.current.values()].some(({ id, way }) => id === one.id && way === "move");
            const up = held || one.goal ? 1 : 0;
            if (Math.abs(one.lift - up) > 0.01) {
              one.lift += (up - one.lift) * Math.min(1, seconds * 14);
              fresh.current = true;
            } else one.lift = up;
            if (one.goal) {
              const ease = still ? 1 : 1 - Math.exp(-seconds * 9);
              one.x += (one.goal.x - one.x) * ease;
              one.y += (one.goal.y - one.y) * ease;
              fresh.current = true;
              if (Math.hypot(one.goal.x - one.x, one.goal.y - one.y) < 1.5) one.goal = null;
            }
            if (!one.on) continue;
            const { radius, outline } = desk.shape(one.toy);
            list.push({ id: one.id, part: parts.current.get(one.id) ?? PLAYS[one.toy], x: one.x, y: one.y, radius, angle: one.angle, outline, live: true, open: openOf(turnOf(one.turn)), turn: turnOf(one.turn), round: false });
          }
          if (fresh.current) {
            desk.draw(toys.current.filter(({ on }) => on));
            lamp.show(desk.canvas);
            fresh.current = false;
          }
        }
        lit.current = list;
        const seats: Seat[] = list.map((one) => ({ id: one.id, part: one.part, x: (one.x / width) * 2 - 1, far: Math.max(0, Math.min(1, 1 - one.y / height)), turn: one.turn, px: one.x, py: one.y, radius: one.radius, rim: one.outline.filter((_, ray) => ray % 2 === 0).map(([ox, oy]) => [one.x + ox * Math.cos(one.angle) - oy * Math.sin(one.angle), one.y + ox * Math.sin(one.angle) + oy * Math.cos(one.angle)]), live: one.live }));
        told += seconds;
        if (told > 0.045) {
          told = 0;
          made.seat(seats);
          links.current = made.links;
          setJoined(made.links.length);
        }
        const hit = (id: number, one: Hit) => {
          const who = list.find((thing) => thing.id === id);
          if (who?.live) lamp.hit(who, one);
        };
        const { audio } = made;
        if (made.step !== null && audio) {
          const now = audio.currentTime - (audio.outputLatency || audio.baseLatency || 0);
          for (const one of due) if (one.at <= now) hit(one.id, one.hit);
          due = due.filter(({ at }) => at > now);
        } else {
          // Ainda sem som: a luz já dança no mesmo compasso, para dar vontade de tocar.
          silent += (seconds * BPM) / 15;
          if (Math.floor(silent) !== count) {
            count = Math.floor(silent);
            for (const one of seats) if (one.live) for (const now of play(one.part, styleOf(one.x), count)) hit(one.id, now);
          }
        }
        lamp.draw(seconds, list, links.current, eye ? 0.4 : tone === "dark" ? 0.34 : 0.46);
        for (const { id, x, y, radius } of list) {
          const handle = handles.current.get(id);
          if (handle) Object.assign(handle.style, { transform: `translate(${x - radius - 8}px, ${y - radius - 8}px)`, width: `${radius * 2 + 16}px`, height: `${radius * 2 + 16}px` });
        }
      },
    });
    return {
      stop() {
        reel.current?.cancel();
        [combo.current, board.current, canvas.current] = [null, null, null];
        loop.stop();
        unsize();
        made.stop();
        lamp.stop();
        view.remove();
      },
    };
  });
  useEffect(() => {
    const { width, height } = size.current;
    if (!board.current || width < 2) return;
    board.current.size(width, height, tone === "dark");
    fresh.current = true;
  }, [tone]);
  useDock(host, (part) => {
    const before = size.current.foot;
    size.current.foot = part;
    // Antes de alguém mexer, tudo se ajeita no espaço que sobra.
    if (!touched && board.current && Math.abs(part - before) > 0.01) {
      for (const one of toys.current) Object.assign(one, spotOf(one.toy));
      fresh.current = true;
    }
    return !!board.current;
  });
  useAwakeScreen(live || filming);

  const pointOf = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const box = host.current!.getBoundingClientRect();
    return { x: clientX - box.left, y: clientY - box.top };
  };
  const under = (x: number, y: number) =>
    lit.current
      .filter(({ live }) => live)
      .map((one) => ({ one, far: Math.hypot(one.x - x, one.y - y) - Math.max(one.radius, 24) }))
      .filter(({ far }) => far < 10)
      .sort((a, b) => a.far - b.far)[0]?.one;
  const onDown = (event: React.PointerEvent) => {
    combo.current?.wake();
    setTouched(true);
    const { x, y } = pointOf(event);
    const one = under(x, y);
    if (live) {
      if (one) setPicked(picked === one.id ? null : one.id);
      else void introduce(x, y);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const knob = lit.current.find(({ x: cx, y: cy, radius, turn }) => Math.hypot(cx + Math.sin(turn) * orbitOf(radius) - x, cy - Math.cos(turn) * orbitOf(radius) - y) < 22);
    const target = knob ?? one ?? [...holds.current.values()].map(({ id }) => lit.current.find((thing) => thing.id === id))[0];
    if (!target) return setPicked(null);
    const toy = toys.current.find(({ id }) => id === target.id)!;
    toy.goal = null;
    // O segundo dedo no mesmo objeto gira.
    const second = [...holds.current.values()].some(({ id }) => id === target.id);
    holds.current.set(event.pointerId, { id: target.id, way: knob || second ? "spin" : "move", dx: toy.x - x, dy: toy.y - y, from: Math.atan2(y - toy.y, x - toy.x), moved: false });
    toys.current = [...toys.current.filter((thing) => thing !== toy), toy];
  };
  const spin = (one: Thing, by: number) => {
    const next = Math.max(-ARC, Math.min(ARC, one.turn + by));
    one.angle += next - one.turn;
    one.turn = next;
    fresh.current = true;
  };
  const onMove = (event: React.PointerEvent) => {
    const hold = holds.current.get(event.pointerId);
    const { x, y } = pointOf(event);
    if (!hold) return;
    const one = toys.current.find(({ id }) => id === hold.id)!;
    if (hold.way === "spin") {
      const now = Math.atan2(y - one.y, x - one.x);
      spin(one, Math.atan2(Math.sin(now - hold.from), Math.cos(now - hold.from)));
      hold.from = now;
    } else {
      if (Math.hypot(x + hold.dx - one.x, y + hold.dy - one.y) > 2) hold.moved = true;
      Object.assign(one, { x: x + hold.dx, y: y + hold.dy });
    }
    if (hold.way === "spin") hold.moved = true;
    fresh.current = true;
  };
  const onUp = (event: React.PointerEvent) => {
    const hold = holds.current.get(event.pointerId);
    holds.current.delete(event.pointerId);
    if (!hold) return;
    const one = toys.current.find(({ id }) => id === hold.id)!;
    if (!hold.moved) return setPicked(picked === one.id ? null : one.id);
    const { width, height } = size.current;
    if (one.x < 0 || one.y < 0 || one.x > width || one.y > height) forget(one.id);
  };
  useEffect(() => {
    const node = host.current!;
    const roll = (event: WheelEvent) => {
      const box = node.getBoundingClientRect();
      const one = under(event.clientX - box.left, event.clientY - box.top);
      const toy = one && toys.current.find(({ id }) => id === one.id);
      if (!toy || seen.current) return;
      event.preventDefault();
      spin(toy, Math.max(-0.3, Math.min(0.3, event.deltaY * 0.003)));
    };
    node.addEventListener("wheel", roll, { passive: false });
    return () => node.removeEventListener("wheel", roll);
  }, []);
  const onKey = (event: React.KeyboardEvent, id: number) => {
    const one = toys.current.find((thing) => thing.id === id);
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    const key = event.key.toLowerCase();
    if (key === "delete" || key === "backspace") {
      event.preventDefault();
      forget(id);
    } else if (one && (way || key === "q" || key === "e")) {
      event.preventDefault();
      combo.current?.wake();
      setTouched(true);
      one.goal = null;
      if (way) {
        const step = event.shiftKey ? 48 : 16;
        one.x = Math.max(8, Math.min(size.current.width - 8, one.x + way[0] * step));
        one.y = Math.max(8, Math.min(size.current.height - 8, one.y + way[1] * step));
      } else spin(one, key === "q" ? -0.2 : 0.2);
      fresh.current = true;
    }
  };

  const record = () => {
    if (filming) return reel.current?.stop();
    const sound = combo.current;
    sound?.wake();
    reel.current = film(canvas.current!, sound?.audio && sound.end ? { audio: sound.audio, end: sound.end } : null, (blob) => {
      reel.current = null;
      setFilming(false);
      if (blob) setClip(blob);
    });
    setFilming(!!reel.current);
  };
  const nameOf = ({ toy, id }: Item) => (toy ? t(`toys.${toy}`) : t("object", { number: items.findIndex((one) => one.id === id) + 1 }));
  const chosen = items.find(({ id }) => id === picked);
  const playing = items.filter(({ state }) => state !== "gone").length;
  return (
    <>
      <div ref={host} role="group" aria-label={live ? t("sceneCamera", { count: playing }) : t("scene", { count: playing })} data-mode={live ? "camera" : "toys"} data-things={items.map(({ part, state }) => `${part}:${state}`).join(" ")} data-links={joined} data-word={word ?? ""} className="lab-stage lab-table-stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {items.map((item) => (
          <button
            key={item.id}
            ref={(node) => void (node ? handles.current.set(item.id, node) : handles.current.delete(item.id))}
            type="button"
            aria-pressed={picked === item.id}
            aria-label={t(item.state === "gone" ? "handleGone" : item.toy ? "handleToy" : "handle", { name: nameOf(item), part: t(`parts.${item.part}`) })}
            onClick={(event) => event.detail === 0 && (combo.current?.wake(), setPicked(picked === item.id ? null : item.id))}
            onKeyDown={(event) => onKey(event, item.id)}
            className="lab-table-handle"
          />
        ))}
      </div>
      <Xray
        caption={t("xray.caption")}
        draw={(pen) => {
          const view = seen.current;
          if (view && live) {
            const { k, left, top } = frameOf(view);
            const { wide, seen: cells } = view.cells;
            const cell = (view.width / wide) * k;
            cells.forEach((what, at) => {
              if (!what) return;
              pen.c.fillStyle = what === 2 ? "rgb(201 242 255 / 0.2)" : "rgb(255 210 122 / 0.28)";
              pen.c.fillRect(left + (at % wide) * cell + 1, top + Math.floor(at / wide) * cell + 1, cell - 2, cell - 2);
            });
            for (const { x, y, radius } of view.strangers) {
              pen.ring(left + x * k, top + y * k, radius * k, 1, DIM);
              pen.tag(t("xray.stranger"), left + x * k, top + (y + radius) * k + 14, BONE, "center");
            }
          }
          for (const { id, part, x, y, angle, outline, turn, live: on, radius } of lit.current) {
            const [c, s] = [Math.cos(angle), Math.sin(angle)];
            const rim = outline.map(([ox, oy]) => ({ x: x + ox * c - oy * s, y: y + ox * s + oy * c }));
            pen.line([...rim, rim[0]], on ? GOLD : DIM, 1.5);
            for (const spot of rim) pen.dot(spot.x, spot.y, 2, on ? GOLD : DIM);
            pen.line([{ x, y }, { x: x + Math.sin(turn) * orbitOf(radius), y: y - Math.cos(turn) * orbitOf(radius) }], BONE, 1.5);
            const sure = view?.things.find((one) => one.id === id)?.sure;
            pen.tag(`${t(`parts.${part}`)}${sure && on ? ` ${Math.round(sure * 100)}%` : ""}`, x, y - radius - 22, on ? GOLD : BONE, "center");
          }
          for (const [a, b] of links.current) {
            const [one, two] = [a, b].map((id) => lit.current.find((thing) => thing.id === id));
            if (one && two) pen.line([one, two], BONE, 2);
          }
        }}
      />
      {failed && <Failed />}
      {clip && <Clip blob={clip} file={t("file")} title={t("filmed")} note={t("filmNote")} keepIt={t("keep")} drop={t("discard")} onClose={() => setClip(null)} />}
      <Controls>
        {live && guide && (
          <div className="lab-table-guide">
            <Setup />
            <ol>
              {(["first", "second", "third"] as const).map((step) => (
                <li key={step}>{t(`guide.${step}`)}</li>
              ))}
            </ol>
          </div>
        )}
        <p role="status" className="lab-table-word empty:hidden">
          {word && !(guide && (word === "place" || word === "touch")) ? t(`words.${word}`, { count: MOST }) : ""}
        </p>
        {chosen && (
          <section aria-label={t("choose", { name: nameOf(chosen) })} className="lab-table-parts">
            <div className="flex items-center justify-between gap-2 pl-2">
              <p className="font-medium">{nameOf(chosen)}</p>
              <div className="flex items-center">
                <button type="button" onClick={() => forget(chosen.id)} className="button min-h-11 px-3 text-[0.9375rem] hover:bg-surface">
                  {t(chosen.toy ? "takeOff" : "forget")}
                </button>
                <button type="button" onClick={() => setPicked(null)} title={t("close")} className="icon-button hover:bg-surface">
                  <X aria-hidden className="size-5" />
                  <span className="sr-only">{t("close")}</span>
                </button>
              </div>
            </div>
            <div role="group" aria-label={t("choose", { name: nameOf(chosen) })} className="lab-table-grid">
              {PARTS.map((part) => (
                <button key={part} type="button" aria-pressed={chosen.part === part} onClick={() => choose(chosen.id, part)}>
                  <i aria-hidden style={{ background: INKS[part] }} />
                  {t(`parts.${part}`)}
                </button>
              ))}
            </div>
          </section>
        )}
        <SenseCard id="camera" sense={camera} why={t("why")} privacy={t("privacy")} without={t("without")} folded={touched} />
        {!live && !chosen && (
          <div role="group" aria-label={t("tray")} className="lab-table-tray">
            {TOYS.map((toy) => {
              const on = items.some((one) => one.toy === toy);
              return (
                <button key={toy} type="button" aria-pressed={on} title={t(`toys.${toy}`)} onClick={() => bring(toy)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {thumbs[toy] && <img src={thumbs[toy]} alt="" />}
                  <span className="sr-only">{t(`toys.${toy}`)}</span>
                </button>
              );
            })}
          </div>
        )}
        {playing > 0 && videoKind() && !clip && !chosen && (
          <button type="button" onClick={record} className="button button-quiet text-[0.9375rem]">
            {filming ? <Square aria-hidden className="size-4 fill-current" /> : <Clapperboard aria-hidden className="size-4.5" />}
            <span className="max-md:sr-only">{filming ? t("stopFilm") : t("film")}</span>
          </button>
        )}
      </Controls>
    </>
  );
}

/** Como apoiar o celular: em pé na beirada, inclinado, com alguma coisa atrás. */
function Setup() {
  return (
    <svg viewBox="0 0 150 96" aria-hidden className="w-34 shrink-0" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 82h138" stroke="var(--quiet)" strokeWidth="3" />
      <path d="M52 28L66 80L138 80Z" fill="var(--accent)" opacity="0.18" />
      <path d="M14 82V46h16v36zM14 58h16M14 70h16" fill="var(--surface)" stroke="var(--quiet)" strokeWidth="2.5" />
      <path d="M30 78L52 20" stroke="var(--ink)" strokeWidth="7" />
      <circle cx="51" cy="27" r="2" fill="var(--accent)" />
      <path d="M78 80v-8h10v8zM98 80v-5h16v5zM124 80v-12h9v12z" fill="var(--accent)" />
    </svg>
  );
}
