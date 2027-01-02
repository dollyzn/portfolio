import { createLoop, onSize } from "../loop";
import { SHEET } from "../oneline/frame";
import type { Face, Portrait } from "./points";
import { createPuppet, type Puppet } from "./puppet";

export type Ink = { page: string; line: string };
export type Paint = { mine: Ink; theirs: Ink; /** A cor do papel quando os dois viram um desenho só. */ both: string; gold: string };
export const PAINTS: Record<"light" | "dark", Paint> = {
  light: { mine: { page: "#ffd6c9", line: "#951c33" }, theirs: { page: "#cbe8de", line: "#0c4f50" }, both: "#ffe7a6", gold: "#d9730d" },
  dark: { mine: { page: "#3c1a2c", line: "#ffc4b0" }, theirs: { page: "#0e3238", line: "#a9eedb" }, both: "#4a3212", gold: "#ffc65c" },
};

export type Box = { x: number; y: number; width: number; height: number };
/** Onde cada um fica: a parte da tela dele, e a folha do retrato dentro dela. */
export type Place = { area: Box; sheet: Box; scale: number };
export type Layout = { mine: Place; theirs: Place; /** Um em cima do outro, em tela de pé. */ stacked: boolean };

/** Onde começa o que fica por cima do pé de cada desenho. */
export type Feet = { mine: number; theirs: number };
/** Em tela deitada, a outra pessoa à esquerda, longe dos botões; em tela de pé, em cima. O rosto fica sempre acima do pé; os ombros podem passar por trás dos botões. */
export function layoutOf(width: number, height: number, foot: Feet, head = 56): Layout {
  const stacked = width < height * 0.95;
  const place = (area: Box, low: number, top: number): Place => {
    const scale = Math.min((low - top) / (SHEET.height * 0.76), (area.width * 1.08) / SHEET.width, 2.4);
    const sheet = { width: SHEET.width * scale, height: SHEET.height * scale, x: 0, y: 0 };
    sheet.x = area.x + (area.width - sheet.width) / 2;
    sheet.y = Math.min(top + Math.max(0, (low - top - SHEET.height * 0.76 * scale) / 2), area.y + area.height - sheet.height * 0.7) - SHEET.height * 0.02 * scale;
    return { area, sheet, scale };
  };
  if (!stacked) {
    const half = width / 2;
    return { stacked, theirs: place({ x: 0, y: 0, width: half, height }, foot.theirs, head), mine: place({ x: half, y: 0, width: width - half, height }, foot.mine, head) };
  }
  const cut = head * 0.4 + (foot.mine - head * 0.4) * 0.53;
  return { stacked, theirs: place({ x: 0, y: 0, width, height: cut }, cut + 6, head * 0.8), mine: place({ x: 0, y: cut, width, height: height - cut }, foot.mine, cut + 4) };
}

type Side = { puppet: Puppet; goal: Face | null; shown: Face; out: Float32Array; loud: number; heard: number; /** Quanto da linha já foi desenhado. */ grown: number };
const sideOf = (portrait: Portrait, grown: number): Side => ({ puppet: createPuppet(portrait), goal: null, shown: portrait.face.slice(), out: new Float32Array(portrait.line.length), loud: 0, heard: 0, grown });

/** Um coração feito de um traço só: entra e sai pela ponta. De 0 a 1. */
const heart = (part: number) => {
  const turn = Math.PI + part * Math.PI * 2;
  return { x: Math.sin(turn) ** 3, y: -(13 * Math.cos(turn) - 5 * Math.cos(2 * turn) - 2 * Math.cos(3 * turn) - Math.cos(4 * turn)) / 16 - 1 };
};
const curve = (a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], count: number) =>
  Array.from({ length: count }, (_, at) => {
    const [t, s] = [at / count, 1 - at / count];
    return { x: s ** 3 * a[0] + 3 * s * s * t * b[0] + 3 * s * t * t * c[0] + t ** 3 * d[0], y: s ** 3 * a[1] + 3 * s * s * t * b[1] + 3 * s * t * t * c[1] + t ** 3 * d[1] };
  });

const blend = (from: string, to: string, part: number) => {
  const [a, b] = [from, to].map((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)));
  return `rgb(${a.map((one, at) => Math.round(one + (b[at] - one) * part)).join(" ")})`;
};
/** Quanto dura o laço: ele se faz, fica e se desfaz. Em segundos. */
const TIE = { make: 0.9, stay: 1.5, loosen: 0.8 };
/** Do fim de cada linha até a divisa, em pontos da folha. */
const SHORT = 9;

type Options = {
  paint: Paint;
  still: boolean;
  foot(): Feet;
  /** Chamado antes de cada quadro: devolve o rosto de quem não tem câmera. */
  onFrame(seconds: number): void;
  onLayout(layout: Layout): void;
};

export function mountCall(host: HTMLElement, first: { mine: Portrait; theirs: Portrait }, { paint: colours, still, foot, onFrame, onLayout }: Options) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const c = canvas.getContext("2d")!;
  const sides = { mine: sideOf(first.mine, still ? 1 : 0), theirs: sideOf(first.theirs, still ? 1 : 0) };
  let paint = colours;
  let [width, height] = [1, 1];
  let low: Feet = { mine: 0, theirs: 0 };
  let layout = layoutOf(1, 1, { mine: 1, theirs: 1 });
  let clock = 0;
  let level = 0;
  /** Desde quando os dois estão ligados, em segundos. */
  let tied = Infinity;
  let checked = -1;

  const settle = () => {
    layout = layoutOf(width, height, low);
    onLayout(layout);
  };
  const resize = () => {
    const sharp = Math.min(devicePixelRatio, [2, 1.5, 1][level]);
    [canvas.width, canvas.height] = [Math.round(width * sharp), Math.round(height * sharp)];
    settle();
  };
  const unsize = onSize(host, (wide, tall) => {
    [width, height] = [wide, tall];
    low = foot();
    resize();
  });

  /** A linha de um lado, com a voz correndo por ela. Devolve onde ela encosta na divisa. */
  const draw = (c: CanvasRenderingContext2D, side: Side, { area, sheet, scale }: Place, ink: Ink, time: number, edge: "left" | "right", light: number | null) => {
    const { puppet, out, loud } = side;
    const { count, force, loose } = puppet;
    const shown = Math.floor(count * side.grown);
    const X = new Float32Array(count);
    const Y = new Float32Array(count);
    for (let at = 0; at < count; at++) {
      let [x, y] = [out[at * 2], out[at * 2 + 1]];
      if (loud > 0.01 && !still) {
        const back = Math.max(0, at - 1) * 2;
        const ahead = Math.min(count - 1, at + 1) * 2;
        const [dx, dy] = [out[ahead] - out[back], out[ahead + 1] - out[back + 1]];
        const long = Math.hypot(dx, dy) || 1;
        const wave = Math.sin(at * 0.42 - time * 34) * (0.55 + 0.45 * Math.sin(at * 0.031 - time * 5)) * loud * loose[at] * 6.5;
        [x, y] = [x - (dy / long) * wave, y + (dx / long) * wave];
      }
      X[at] = sheet.x + x * scale;
      Y[at] = sheet.y + y * scale;
    }
    const cut = edge === "right" ? area.x + area.width - SHORT * scale : area.x + SHORT * scale;
    c.save();
    c.beginPath();
    if (edge === "right") c.rect(area.x, area.y, cut - area.x, area.height);
    else c.rect(cut, area.y, area.x + area.width - cut, area.height);
    c.clip();
    c.lineCap = c.lineJoin = "round";
    const stroke = (from: number, to: number, heavy: (force: number) => boolean, wide: number) => {
      c.lineWidth = Math.max(1.1, wide * scale);
      c.beginPath();
      let open = false;
      for (let at = Math.max(1, from); at < to; at++) {
        if (!heavy(force[at])) {
          open = false;
          continue;
        }
        if (!open) c.moveTo((X[at - 1] + X[Math.max(0, at - 2)]) / 2, (Y[at - 1] + Y[Math.max(0, at - 2)]) / 2);
        open = true;
        c.quadraticCurveTo(X[at - 1], Y[at - 1], (X[at - 1] + X[at]) / 2, (Y[at - 1] + Y[at]) / 2);
      }
      c.stroke();
    };
    const swell = still ? 1 + loud * 0.9 : 1 + loud * 0.18;
    c.strokeStyle = ink.line;
    stroke(0, shown, (force) => force < 0.85, 1.25 * swell);
    stroke(0, shown, (force) => force >= 0.85 && force < 1.25, 1.95 * swell);
    stroke(0, shown, (force) => force >= 1.25, 2.6 * swell);
    if (light !== null && light > -0.1 && light < 1.1) {
      c.strokeStyle = paint.gold;
      stroke(Math.floor((light - 0.11) * count), Math.min(count, Math.floor(light * count)), () => true, 3.4);
    }
    c.restore();
    // O ombro que chega na divisa: é dali que o laço sai.
    let end = { x: cut, y: sheet.y + SHEET.height * 0.93 * scale };
    for (let at = 1; at < shown; at++) {
      if ((X[at - 1] - cut) * (X[at] - cut) > 0 || Y[at] < sheet.y + SHEET.height * 0.6 * scale) continue;
      end = { x: cut, y: Math.min(Y[at], area.y + area.height - 4) };
      break;
    }
    return end;
  };

  /** O laço entre os dois: sai de um ombro, faz um coração e chega no outro. */
  const lace = (c: CanvasRenderingContext2D, from: { x: number; y: number }, to: { x: number; y: number }, place: Layout, part: number, time: number) => {
    const unit = Math.min(place.mine.scale, place.theirs.scale);
    const inward = place.stacked ? -1 : 1;
    const big = Math.min(36 * unit, 64);
    const tip = place.stacked ? { x: Math.min(from.x, to.x) - big * 1.1, y: place.mine.area.y + big } : { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 4 * unit };
    const pull = place.stacked ? Math.abs(from.y - to.y) * 0.35 : Math.max(18 * unit, Math.abs(from.x - to.x) * 0.5);
    const into = place.stacked ? curve([from.x, from.y], [from.x + 12, from.y - pull * 0.2], [tip.x + 18, tip.y + pull * 0.6], [tip.x, tip.y], 24) : curve([from.x, from.y], [from.x + pull * inward, from.y], [tip.x - pull * 0.4, tip.y + pull * 0.4], [tip.x, tip.y], 24);
    const away = place.stacked ? curve([tip.x, tip.y], [tip.x + 26, tip.y - pull * 0.2], [to.x + 14, to.y + pull * 0.5], [to.x, to.y], 25) : curve([tip.x, tip.y], [tip.x + pull * 0.4, tip.y + pull * 0.4], [to.x - pull, to.y], [to.x, to.y], 25);
    const beat = still ? 1 : 1 + 0.06 * Math.sin(time * 9);
    const points = [...into, ...Array.from({ length: 61 }, (_, at) => heart(at / 60)).map(({ x, y }) => ({ x: tip.x + x * big * 0.9 * beat, y: tip.y + y * big * 0.5 * beat })), ...away];
    const shown = Math.floor(points.length * part);
    if (shown < 2) return;
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = paint.gold;
    c.lineWidth = Math.max(2, 2.8 * unit);
    c.beginPath();
    points.slice(0, shown).forEach(({ x, y }, at) => (at ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  };

  const scene = (c: CanvasRenderingContext2D, place: Layout, wide: number, tall: number, time: number, knot: number) => {
    const together = Math.min(1, knot / TIE.make, Math.max(0, TIE.make + TIE.stay + TIE.loosen - knot) / TIE.loosen);
    const soft = together > 0 ? together ** 2 * (3 - 2 * together) : 0;
    for (const who of ["mine", "theirs"] as const) {
      const { area } = place[who];
      c.fillStyle = blend(paint[who].page, paint.both, soft);
      c.fillRect(area.x, area.y, Math.max(0, area.width) + 1, Math.max(0, area.height) + 1);
    }
    c.fillStyle = blend(paint.mine.page, paint.both, soft);
    if (place.stacked) c.fillRect(0, place.mine.area.y, wide, tall - place.mine.area.y);
    const light = knot < 2.4 && !still ? knot / 1.5 : null;
    const me = draw(c, sides.mine, place.mine, paint.mine, time, place.stacked ? "right" : "left", light);
    const other = draw(c, sides.theirs, place.theirs, paint.theirs, time + 1.7, "right", light === null ? null : light - 0.25);
    if (soft > 0) lace(c, place.stacked ? me : other, place.stacked ? other : me, place, knot < TIE.make + TIE.stay ? Math.min(1, knot / TIE.make) : together, time);
  };

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = next;
      resize();
    },
    step(seconds) {
      clock += seconds;
      tied += seconds;
      if (clock - checked > 0.3) {
        checked = clock;
        const next = foot();
        if (Math.abs(next.mine - low.mine) > 1 || Math.abs(next.theirs - low.theirs) > 1) {
          low = next;
          settle();
        }
      }
      onFrame(seconds);
      const near = 1 - Math.exp(-seconds * 26);
      for (const side of [sides.mine, sides.theirs]) {
        side.grown = Math.min(1, side.grown + seconds / 1.5);
        side.loud += (side.heard - side.loud) * (1 - Math.exp(-seconds * (side.heard > side.loud ? 30 : 11)));
        if (side.goal) for (let at = 0; at < side.shown.length; at++) side.shown[at] += (side.goal[at] - side.shown[at]) * near;
        side.puppet.pose(side.shown, side.out);
      }
      const sharp = canvas.width / width;
      c.setTransform(sharp, 0, 0, sharp, 0, 0);
      scene(c, layout, width, height, clock, tied);
    },
  });

  return {
    paint: (next: Paint) => void (paint = next),
    /** Outro desenho no lugar de um dos dois. Ele se faz na frente da pessoa. */
    swap(who: "mine" | "theirs", portrait: Portrait) {
      const before = sides[who];
      sides[who] = { ...sideOf(portrait, still ? 1 : 0), loud: before.loud, heard: before.heard };
    },
    /** O rosto de agora. */
    face: (who: "mine" | "theirs", face: Face) => void (sides[who].goal = face),
    loud: (who: "mine" | "theirs", value: number) => void (sides[who].heard = value),
    tie: () => void (tied = 0),
    get layout() {
      return layout;
    },
    /** Para o raio X: um ponto do rosto na tela. */
    spots(who: "mine" | "theirs") {
      const { sheet, scale } = layout[who];
      const { shown } = sides[who];
      return Array.from({ length: shown.length / 2 }, (_, at) => ({ x: sheet.x + shown[at * 2] * scale, y: sheet.y + shown[at * 2 + 1] * scale }));
    },
    /** O retrato dos dois, com o laço feito. */
    print() {
      const [wide, tall] = [1800, 1125];
      const sheet = Object.assign(document.createElement("canvas"), { width: wide, height: tall });
      const grown = [sides.mine.grown, sides.theirs.grown];
      sides.mine.grown = sides.theirs.grown = 1;
      scene(sheet.getContext("2d")!, layoutOf(wide, tall, { mine: tall * 0.84, theirs: tall * 0.84 }, 70), wide, tall, 0, TIE.make + 0.1);
      [sides.mine.grown, sides.theirs.grown] = grown;
      return sheet;
    },
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
export type CallView = ReturnType<typeof mountCall>;
