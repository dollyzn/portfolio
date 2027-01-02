import { createLoop, grain, onSize } from "../loop";
import { bodyOf, drawFish, drawLily, follow, type Body } from "./koi";
import { awake, contains, covers, createShoal, invite, leaderOf, liliesIn, pack, SHOAL, swim, unpack, viewOf, type Fish, type Peer, type Point, type Rect } from "./pond";
import { createSurface, RIPPLES, type Ripple, type Water } from "./water";

/** O que a página conta ao lado do lago. */
export type Census = { here: number; there: number; windows: number; covered: boolean };

const PLIP = 26;
/** Mexeu mais que isto, foi para arrastar. */
const DRAG = 6;
const CHANNEL = "nsantos:lab-lago";

type Note =
  | { kind: "here"; id: string; born: number; rect: Rect }
  | { kind: "bye"; id: string }
  | { kind: "pond"; id: string; shoal: number[][]; food: Point[] }
  | ({ kind: "drop"; food: boolean } & Point);

type Options = {
  water: Water;
  still: boolean;
  panes: boolean;
  /** Peixes que já estavam nadando nesta tela. */
  seed?: Fish[] | null;
  /** O que sobra da página para as duas janelas de mentira, longe do topo e dos textos. */
  room(): { top: number; bottom: number };
  onCensus(census: Census): void;
  /** Um peixe entrou (ou saiu) desta janela. */
  onCross(into: boolean): void;
  onDrop(): void;
};

export function mountLake(host: HTMLElement, { water, still, panes, seed, room, onCensus, onCross, onDrop }: Options) {
  const surface = createSurface(host, water);
  const { canvas, swimmers, garden } = surface;

  const me = { id: crypto.randomUUID(), born: Date.now() };
  const channel = "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null;
  const say = (note: Note) => !split && channel?.postMessage(note);
  let peers: Peer[] = [];
  let measured: Point | null = null;
  let split = panes;
  let view: Rect = { x: 0, y: 0, width: 1, height: 1 };
  let frames: Rect[] = [];
  let shoal: Fish[] = [];
  let bodies: Body[] = [];
  let inside: boolean[] = [];
  let food: Point[] = [];
  let drops: Ripple[] = [];
  let level = 0;
  let planted = "";
  let told = 0;
  let before = 0;
  let census = "";
  let colours = water;

  const paint = (next: Water) => {
    colours = next;
    planted = "";
    surface.paint(next);
  };

  const scale = () => Math.min(devicePixelRatio, [2, 1.25, 0.8][level]) * grain();
  const resize = () => {
    surface.resize(view, scale());
    planted = "";
  };
  const setFrames = () => {
    const { top, bottom } = room();
    const tall = Math.max(180, view.height - top - bottom);
    const wide = view.width - 32;
    frames =
      view.width < 640
        ? [{ x: 16, y: top, width: wide * 0.66, height: tall * 0.45 }, { x: 16 + wide * 0.34, y: top + tall * 0.55, width: wide * 0.66, height: tall * 0.45 }]
        : [{ x: view.width * 0.08, y: top + tall * 0.02, width: view.width * 0.36, height: tall * 0.78 }, { x: view.width * 0.55, y: top + tall * 0.2, width: view.width * 0.36, height: tall * 0.78 }];
  };
  const place = () => {
    const before = view;
    view = split ? { x: 0, y: 0, width: host.clientWidth, height: host.clientHeight } : { ...viewOf(window, measured), width: host.clientWidth, height: host.clientHeight };
    return before.x !== view.x || before.y !== view.y || before.width !== view.width || before.height !== view.height;
  };
  const rects = () => (split ? frames : [view, ...peers.map(({ rect }) => rect)]);
  const settle = () => {
    shoal = seed && !split ? seed.map((fish) => ({ ...fish, x: fish.x + view.x, y: fish.y + view.y, goal: { x: fish.goal.x + view.x, y: fish.goal.y + view.y } })) : createShoal(rects(), Math.random, view.width < 640 && split ? 8 : SHOAL);
    seed = null;
    bodies = shoal.map(bodyOf);
    inside = [];
  };
  const stopSizing = onSize(host, () => {
    place();
    resize();
    if (split) {
      setFrames();
      settle();
    }
  });

  const here = () => !document.hidden && say({ kind: "here", ...me, rect: view });
  const ripple = (point: Point, force: number) => {
    drops.push({ ...point, since: performance.now(), force: still ? force * 0.4 : force });
    drops = drops.slice(-RIPPLES);
  };
  const leading = () => leaderOf([{ ...me, rect: view, seen: 0 }, ...peers])?.id === me.id;
  const drop = (point: Point, crumb: boolean) => {
    ripple(point, crumb ? 1 : 0.6);
    if (crumb && food.length < PLIP) food.push(point);
  };

  if (channel) {
    channel.onmessage = ({ data }: MessageEvent<Note>) => {
      if (split) return;
      const now = performance.now();
      if (data.kind === "bye") peers = peers.filter(({ id }) => id !== data.id);
      if (data.kind === "drop") drop({ x: data.x, y: data.y }, data.food);
      if (data.kind === "here") {
        const known = peers.find(({ id }) => id === data.id);
        if (known) Object.assign(known, { rect: data.rect, seen: now });
        else {
          peers.push({ id: data.id, born: data.born, rect: data.rect, seen: now });
          here();
          if (leading() && shoal.length) {
            // Janela nova: alguns peixes vão conhecer, e uma onda avisa que o lago é o mesmo.
            invite(shoal, data.rect, 4, Math.random);
            const middle = { x: data.rect.x + data.rect.width / 2, y: data.rect.y + data.rect.height / 2 };
            say({ kind: "drop", ...middle, food: false });
            drop(middle, false);
          }
        }
      }
      if (data.kind === "pond" && (document.hidden || !leading())) {
        const next = unpack(data.shoal);
        // Entre um recado e outro o peixe segue sozinho: a correção vem aos poucos.
        if (shoal.length === next.length)
          next.forEach((fish, at) => {
            const old = shoal[at];
            if (Math.hypot(old.x - fish.x, old.y - fish.y) < 60) Object.assign(fish, { x: old.x + (fish.x - old.x) * 0.35, y: old.y + (fish.y - old.y) * 0.35 });
          });
        shoal = next;
        if (bodies.length !== shoal.length) bodies = shoal.map(bodyOf);
        food = data.food;
      }
    };
  }

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = next;
      resize();
    },
    step(seconds, now) {
      const moved = place();
      peers = awake(peers, now);
      if (!split && (moved || now - told > 250)) {
        told = now;
        here();
      }
      // Quem chega espera um instante: pode ser que o lago já exista em outra janela.
      if (!shoal.length && (split || Date.now() - me.born > 450)) settle();
      // Com poucos quadros, vários passos curtos: os peixes não ficam lentos junto com a tela.
      const passed = before ? Math.min(0.3, (now - before) / 1000) : seconds;
      before = now;
      const pace = still ? passed * 0.45 : passed;
      if (split || leading()) {
        for (let rest = pace; rest > 0; rest -= 0.05) swim(shoal, rects(), food, Math.min(0.05, rest), Math.random);
        if (peers.length && shoal.length) say({ kind: "pond", id: me.id, shoal: pack(shoal), food });
      } else
        for (const fish of shoal) {
          fish.x += Math.cos(fish.angle) * fish.speed * pace;
          fish.y += Math.sin(fish.angle) * fish.speed * pace;
        }

      const ratio = scale();
      const key = `${view.x},${view.y},${canvas.width},${canvas.height}`;
      if (planted !== key) {
        planted = key;
        garden.begin(ratio, view);
        for (const lily of liliesIn(view)) drawLily(garden.paint, lily, colours.greens);
        garden.send();
      }
      swimmers.begin(ratio, view);
      const windows = split ? frames : [view];
      shoal.forEach((fish, at) => {
        follow(bodies[at], fish, at, pace);
        if (contains(view, fish, 160)) drawFish(swimmers.paint, bodies[at], fish, at, colours.shade);
        const seen = contains(windows[0], fish);
        if (inside[at] !== undefined && inside[at] !== seen) onCross(seen);
        inside[at] = seen;
      });
      swimmers.paint.fillStyle = "#ffdf9e";
      for (const crumb of food) {
        swimmers.paint.beginPath();
        swimmers.paint.arc(crumb.x, crumb.y, 4, 0, Math.PI * 2);
        swimmers.paint.fill();
      }
      swimmers.send();

      const counted = inside.filter(Boolean).length;
      const others = split ? [frames[1]] : peers.map(({ rect }) => rect);
      const next: Census = { here: counted, there: shoal.filter((fish, at) => !inside[at] && others.some((rect) => contains(rect, fish))).length, windows: split ? 2 : peers.length + 1, covered: !split && peers.some(({ rect }) => covers(view, rect)) };
      if (census !== JSON.stringify(next)) {
        census = JSON.stringify(next);
        onCensus(next);
      }

      drops = drops.filter(({ since }) => now - since < 5000);
      // O relógio do computador é o mesmo nas duas janelas, e a luz no fundo também.
      surface.draw({ view, drops, now, time: Date.now() / 1000, still, panes: split ? frames : null });
    },
  });

  const local = ({ clientX, clientY }: PointerEvent): Point => {
    const { left, top } = host.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  };
  const shift = (frame: Rect, dx: number, dy: number) => {
    frame.x = Math.max(8, Math.min(view.width - frame.width - 8, frame.x + dx));
    frame.y = Math.max(60, Math.min(view.height - frame.height - 8, frame.y + dy));
  };
  const feed = (point: Point) => {
    drop(point, true);
    say({ kind: "drop", ...point, food: true });
    onDrop();
  };
  let grip: { at: Point; frame?: Rect; moved: boolean } | null = null;
  let stirred: Point = { x: 0, y: 0 };
  const onDown = (event: PointerEvent) => {
    const at = local(event);
    grip = { at, frame: split ? [...frames].reverse().find((frame) => contains(frame, at)) : undefined, moved: false };
    host.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    const at = local(event);
    const border = { x: event.screenX - event.clientX - window.screenX, y: event.screenY - event.clientY - window.screenY };
    // Com zoom ou outra escala, a conta sai absurda: aí vale a borda estimada.
    if (!split && Math.min(border.x, border.y) >= 0 && Math.max(border.x, border.y) < 320) measured = border;
    if (grip) {
      const [dx, dy] = [at.x - grip.at.x, at.y - grip.at.y];
      if (!grip.moved && Math.hypot(dx, dy) < DRAG) return;
      if (grip.frame) shift(grip.frame, dx, dy);
      grip = { ...grip, at, moved: true };
    } else if (event.pointerType === "mouse" && Math.hypot(at.x - stirred.x, at.y - stirred.y) > 70) {
      stirred = at;
      ripple({ x: at.x + view.x, y: at.y + view.y }, 0.22);
    }
    if (split) host.style.cursor = frames.some((frame) => contains(frame, at)) ? "grab" : "";
  };
  const onUp = (event: PointerEvent) => {
    const at = local(event);
    if (grip && !grip.moved && (!split || grip.frame)) feed({ x: at.x + view.x, y: at.y + view.y });
    grip = null;
  };
  const onCancel = () => (grip = null);
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[event.key];
    if (!step || !split) return;
    event.preventDefault();
    shift(frames[1], step[0], step[1]);
  };
  // Escondida, a janela sai do lago; as outras ficam com os peixes na mesma hora.
  const leave = () => channel?.postMessage({ kind: "bye", id: me.id } satisfies Note);
  const onHide = () => (document.hidden ? leave() : here());
  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerup", onUp);
  host.addEventListener("pointercancel", onCancel);
  addEventListener("keydown", onKey);
  addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", onHide);

  return {
    paint,
    /** Para o raio X: cada peixe, o rumo dele e as janelas abertas, medidos desta tela. */
    chart: () => ({
      fish: shoal.map(({ x, y, angle, speed, goal }) => ({ x: x - view.x, y: y - view.y, angle, speed, goal: { x: goal.x - view.x, y: goal.y - view.y } })),
      panes: split ? frames.map((frame) => ({ ...frame, x: frame.x - view.x, y: frame.y - view.y })) : [],
    }),
    /** Troca entre o lago inteiro e as duas janelas de mentira. */
    split(next: boolean) {
      if (next === split) return;
      if (next) leave();
      split = next;
      peers = [];
      food = [];
      place();
      host.style.cursor = "";
      if (split) setFrames();
      settle();
    },
    /** Joga comida no meio, para quem não usa o cursor. */
    feed() {
      const target = split ? frames[Math.floor(Math.random() * 2)] : view;
      for (let crumb = 0; crumb < 3; crumb++) feed({ x: target.x + target.width * (0.35 + Math.random() * 0.3), y: target.y + target.height * (0.35 + Math.random() * 0.3) });
    },
    stop() {
      leave();
      channel?.close();
      loop.stop();
      stopSizing();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onCancel);
      removeEventListener("keydown", onKey);
      removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", onHide);
      surface.stop();
    },
  };
}
