import { createLoop, grain, onSize } from "../loop";
import { drawFish, drawLily } from "./koi";
import { liliesIn, type Point, type Rect } from "./pond";
import { longOf, spotOf, SIDES, type Side } from "./seam";
import type { Count, Twin } from "./twin";
import { createSurface, type Water } from "./water";

/** Perto assim de uma borda, o toque começa ou termina nela. */
const EDGE = 64;
/** Mexeu mais que isto, foi um arrasto. */
const DRAG = 10;

type Options = {
  twin: Twin;
  water: Water;
  still: boolean;
  /** O relógio comum aos dois aparelhos, em milissegundos. */
  now(): number;
  onCount(count: Count): void;
  /** Um peixe chegou do outro aparelho, ou foi para lá. */
  onCross(into: boolean): void;
  onDrop(): void;
};

/** Desenha o lago de um aparelho ligado a outro. As contas ficam em `twin.ts`. */
export function mountFarLake(host: HTMLElement, { twin, water, still, now: clock, onCount, onCross, onDrop }: Options) {
  twin.hooks.cross = onCross;
  const surface = createSurface(host, water);
  const { swimmers, garden } = surface;
  let view: Rect = { x: 0, y: 0, width: 1, height: 1 };
  let level = 0;
  let planted = false;
  let colours = water;
  let told = "";
  let before = 0;
  const scale = () => Math.min(devicePixelRatio, [2, 1.25, 0.8][level]) * grain();
  const resize = () => {
    surface.resize(view, scale());
    planted = false;
  };
  const stopSizing = onSize(host, (width, height) => {
    view = { x: 0, y: 0, width, height };
    twin.resize({ width, height });
    resize();
  });

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = next;
      resize();
    },
    step(seconds, frame) {
      // Com poucos quadros, os peixes não ficam lentos junto com a tela.
      twin.step(before ? Math.min(0.3, (frame - before) / 1000) : seconds);
      before = frame;
      const ratio = scale();
      if (!planted) {
        planted = true;
        garden.begin(ratio, view);
        for (const lily of liliesIn(view)) drawLily(garden.paint, lily, colours.greens);
        garden.send();
      }
      swimmers.begin(ratio, view);
      for (const fish of twin.fish) drawFish(swimmers.paint, fish.body, fish, fish.id, colours.shade);
      swimmers.paint.fillStyle = "#ffdf9e";
      for (const crumb of twin.food) {
        swimmers.paint.beginPath();
        swimmers.paint.arc(crumb.x, crumb.y, 4, 0, Math.PI * 2);
        swimmers.paint.fill();
      }
      swimmers.send();
      const count = twin.count;
      const next = JSON.stringify(count);
      if (next !== told) {
        told = next;
        onCount(count);
      }
      const now = clock();
      surface.draw({ view, drops: twin.waves.filter(({ since }) => since <= now), now, time: now / 1000, still, panes: null });
    },
  });

  const local = ({ clientX, clientY }: PointerEvent): Point => {
    const { left, top } = host.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  };
  /** O lado mais próximo, se estiver ao alcance. */
  const edgeAt = (point: Point): Side | null => {
    const [near] = SIDES.map((side) => ({ side, far: -spotOf(side, view, point).out })).sort((a, b) => a.far - b.far);
    return near.far < EDGE ? near.side : null;
  };
  const feed = (point: Point) => {
    twin.feed(point);
    onDrop();
  };
  let grip: { start: Point; last: Point; from: Side | null; moved: boolean; told: boolean } | null = null;
  let stirred: Point = { x: 0, y: 0 };
  const onDown = (event: PointerEvent) => {
    const at = local(event);
    grip = { start: at, last: at, from: event.pointerType === "mouse" ? null : edgeAt(at), moved: false, told: false };
    host.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    const at = local(event);
    if (Math.hypot(at.x - stirred.x, at.y - stirred.y) > 60 && (grip || event.pointerType === "mouse")) {
      stirred = at;
      twin.stir(at, grip ? 0.4 : 0.22);
    }
    if (!grip) return;
    grip.last = at;
    if (Math.hypot(at.x - grip.start.x, at.y - grip.start.y) > DRAG) grip.moved = true;
    // Entrou por uma borda e seguiu para dentro: o dedo veio da outra tela.
    if (grip.from && !grip.told && spotOf(grip.from, view, at).out < spotOf(grip.from, view, grip.start).out - 46) {
      grip.told = true;
      twin.swipe("in", grip.from, grip.start);
    }
  };
  const onUp = (event: PointerEvent) => {
    if (!grip) return;
    const at = event.type === "pointerup" ? local(event) : grip.last;
    const { start, moved } = grip;
    grip = null;
    if (!moved) return event.type === "pointerup" ? feed(at) : undefined;
    const side = edgeAt(at);
    // Saiu por uma borda, vindo de dentro.
    if (side && spotOf(side, view, at).out > spotOf(side, view, start).out + Math.min(90, longOf(side, view) * 0.2)) twin.swipe("out", side, at);
  };
  /** No iPhone, arrastar a partir da borda volta a página. Aqui o gesto é do lago. */
  const onTouch = (event: TouchEvent) => event.cancelable && event.preventDefault();
  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerup", onUp);
  host.addEventListener("pointercancel", onUp);
  host.addEventListener("touchstart", onTouch, { passive: false });

  return {
    /** Para o raio X: os peixes que são deste aparelho, e aonde cada um vai. */
    chart: () => ({ fish: twin.own, panes: [] }),
    paint(next: Water) {
      colours = next;
      planted = false;
      surface.paint(next);
    },
    /** Joga comida no meio, para quem não usa o cursor. */
    feed() {
      for (let crumb = 0; crumb < 3; crumb++) feed({ x: view.width * (0.35 + Math.random() * 0.3), y: view.height * (0.35 + Math.random() * 0.3) });
    },
    stop() {
      twin.hooks.cross = () => {};
      loop.stop();
      stopSizing();
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      host.removeEventListener("touchstart", onTouch);
      surface.stop();
    },
  };
}
