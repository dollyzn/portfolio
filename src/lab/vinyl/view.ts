import { createLoop, grain, onSize } from "../loop";
import { INKS, RINGS, STEPS, type Dot, type Ink, type Note, type Stroke } from "./press";

export type Paint = { table: string; shade: string; disc: string; groove: string; edge: string; label: string; print: string; metal: string; dark: string; inks: Record<Ink, string> };
type Options = { paint: Paint; still: boolean; font: string; /** Anda o disco, e devolve onde a agulha está, em voltas. */ turn(seconds: number): { pos: number; speed: number }; foot(): number; /** Os dois textos do selo. */ label: [string, string] };

const TAU = Math.PI * 2;
/** O selo e a borda do que se desenha, em partes do raio. */
export const LABEL = 0.27;
export const RIM = 0.955;
/** Onde fica a agulha: em cima, à direita. */
const NEEDLE = -0.62;
/** O lado do disco guardado, em pixels. */
const SIDE = 1400;

const radius = (far: number) => LABEL + far * (RIM - LABEL);
/** Um ponto do desenho no disco guardado. */
const spot = ({ turn, far }: Dot): [number, number] => {
  const [angle, reach] = [-turn * TAU, radius(far) * (SIDE / 2)];
  return [SIDE / 2 + Math.cos(angle) * reach, SIDE / 2 + Math.sin(angle) * reach];
};

/** Cada tinta tem o próprio pincel: dá para saber quem é quem sem contar com a cor. */
function ink(c: CanvasRenderingContext2D, stroke: Stroke, from: number, tint: (ink: Ink) => string) {
  const { dots } = stroke;
  const unit = SIDE / 1400;
  c.save();
  c.lineCap = c.lineJoin = "round";
  c.globalCompositeOperation = stroke.ink === "wipe" ? "destination-out" : "source-over";
  c.strokeStyle = c.fillStyle = stroke.ink === "wipe" ? "#000" : tint(stroke.ink);
  const path = (shift = 0) => {
    c.beginPath();
    dots.slice(Math.max(0, from - 1)).forEach((dot, at) => {
      const [x, y] = spot({ turn: dot.turn, far: dot.far + shift });
      if (at) c.lineTo(x, y);
      else c.moveTo(x, y);
    });
    if (dots.length === 1) c.lineTo(...(spot({ turn: dots[0].turn + 1e-4, far: dots[0].far + shift }) as [number, number]));
    c.stroke();
  };
  if (stroke.ink === "piano") {
    c.lineWidth = 19 * unit;
    path();
  } else if (stroke.ink === "bass") {
    c.lineWidth = 44 * unit;
    path();
  } else if (stroke.ink === "chords") {
    c.lineWidth = 7.5 * unit;
    for (const shift of [-0.034, 0, 0.034]) path(shift);
  } else if (stroke.ink === "wipe") {
    c.lineWidth = 86 * unit;
    path();
  } else {
    // A bateria carimba bolinhas, com a mesma distância em qualquer velocidade da mão.
    const gap = 30 * unit;
    /** Quanto já se andou desde a última bolinha. */
    let since = 0;
    const stamp = (x: number, y: number) => {
      c.beginPath();
      c.arc(x, y, 11.5 * unit, 0, 7);
      c.fill();
    };
    dots.forEach((dot, at) => {
      const [x, y] = spot(dot);
      if (!at) return from ? undefined : stamp(x, y);
      const [fx, fy] = spot(dots[at - 1]);
      const far = Math.hypot(x - fx, y - fy);
      let along = gap - since;
      for (; along <= far; along += gap) if (at >= from) stamp(fx + ((x - fx) * along) / far, fy + ((y - fy) * along) / far);
      since = far - (along - gap);
    });
  }
  c.restore();
}

export function mountDeck(host: HTMLElement, { paint: first, still, font, turn, foot, label }: Options) {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d", { alpha: false })!;
  const sheet = (side = SIDE) => {
    const made = Object.assign(document.createElement("canvas"), { width: side, height: side });
    return [made, made.getContext("2d")!] as const;
  };
  const [vinyl, v] = sheet();
  const [inked, n] = sheet();
  const [sheen, s] = sheet(700);
  host.append(canvas);
  let paint = first;
  let strokes: readonly Stroke[] = [];
  let notes: readonly Note[] = [];
  let [width, height, sharp, covered, level] = [1, 1, 1, 0, 0];
  let disc = { x: 0, y: 0, r: 1 };
  let before: number | null = null;
  let cursor: number | null = null;
  const teeth = Array.from({ length: RINGS }, () => ({ heat: 0, ink: "piano" as Ink }));
  let drops: { x: number; y: number; vx: number; vy: number; life: number; size: number; ink: Ink }[] = [];

  const press = () => {
    const mid = SIDE / 2;
    v.clearRect(0, 0, SIDE, SIDE);
    v.fillStyle = paint.edge;
    v.beginPath();
    v.arc(mid, mid, mid, 0, 7);
    v.fill();
    v.fillStyle = paint.disc;
    v.beginPath();
    v.arc(mid, mid, mid * 0.985, 0, 7);
    v.fill();
    v.strokeStyle = paint.groove;
    for (let reach = LABEL + 0.03; reach < RIM; reach += 0.0115) {
      v.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(reach * 91));
      v.lineWidth = 1.3;
      v.beginPath();
      v.arc(mid, mid, reach * mid, 0, 7);
      v.stroke();
    }
    v.globalAlpha = 1;
    v.fillStyle = paint.label;
    v.beginPath();
    v.arc(mid, mid, (LABEL - 0.02) * mid, 0, 7);
    v.fill();
    v.strokeStyle = paint.print;
    v.lineWidth = 3;
    v.beginPath();
    v.arc(mid, mid, (LABEL - 0.045) * mid, 0, 7);
    v.stroke();
    v.fillStyle = paint.print;
    v.textAlign = "center";
    v.textBaseline = "middle";
    v.font = `600 52px ${font}`;
    v.fillText(label[0], mid, mid - 78);
    v.font = `500 34px ${font}`;
    v.fillText(label[1], mid, mid + 80, mid * (LABEL - 0.045) * 1.5);
    v.fillStyle = paint.dark;
    v.beginPath();
    v.arc(mid, mid, 15, 0, 7);
    v.fill();
  };
  const shine = () => {
    s.clearRect(0, 0, 700, 700);
    // A luz da sala não gira com o disco: dois leques, como no vinil de verdade.
    const fan = s.createConicGradient(-0.9, 350, 350);
    for (const [at, much] of [[0, 0], [0.06, 0.2], [0.12, 0], [0.46, 0], [0.55, 0.16], [0.64, 0], [1, 0]]) fan.addColorStop(at, `rgba(255, 255, 255, ${much})`);
    s.fillStyle = fan;
    s.beginPath();
    s.arc(350, 350, 344, 0, 7);
    s.arc(350, 350, 350 * LABEL, 0, 7, true);
    s.fill();
  };
  const redraw = () => {
    n.clearRect(0, 0, SIDE, SIDE);
    for (const stroke of strokes) ink(n, stroke, 0, (name) => paint.inks[name]);
  };
  const arrange = () => {
    if (!host.clientWidth || !host.clientHeight) return;
    covered = foot();
    const top = 64;
    const room = Math.max(height * 0.42, covered) - top - 14;
    const r = Math.max(70, Math.min(width * 0.475, room / 2));
    disc = { x: width / 2, y: top + Math.max(r, room / 2), r };
  };
  const size = () => {
    sharp = Math.min(2, devicePixelRatio) * grain() * [1, 0.75, 0.55][level];
    Object.assign(canvas, { width: Math.round(width * sharp), height: Math.round(height * sharp) });
    arrange();
  };
  press();
  shine();
  const unsize = onSize(host, (wide, high) => {
    [width, height] = [wide, high];
    size();
  });

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = Math.min(2, next);
      size();
    },
    step(seconds) {
      if (Math.abs(foot() - covered) > 6) arrange();
      const { pos, speed } = turn(seconds);
      const { x, y, r } = disc;
      // O que passou debaixo da agulha desde o último quadro, para qualquer lado.
      if (before !== null && Math.abs(pos - before) < 0.5 && pos !== before) {
        const [low, high] = pos > before ? [before, pos] : [pos, before];
        for (const note of notes) {
          const at = note.step / STEPS;
          if (Math.ceil(low - at) > high - at || Math.ceil(low - at) < low - at) continue;
          Object.assign(teeth[note.ring], { heat: 1, ink: note.ink });
          if (still) continue;
          const reach = radius((note.ring + 0.5) / RINGS) * r;
          for (let drop = 0; drop < 3 && drops.length < 90; drop++) {
            const way = NEEDLE - Math.PI / 2 + (Math.random() - 0.5) * 2.2;
            const fast = (60 + Math.random() * 130) * (r / 300);
            drops.push({ x: x + Math.cos(NEEDLE) * reach, y: y + Math.sin(NEEDLE) * reach, vx: Math.cos(way) * fast, vy: Math.sin(way) * fast, life: 1, size: (2.5 + Math.random() * 4.5) * (r / 300), ink: note.ink });
          }
        }
      }
      before = pos;

      c.setTransform(sharp, 0, 0, sharp, 0, 0);
      c.globalAlpha = 1;
      c.fillStyle = paint.table;
      c.fillRect(0, 0, width, height);
      // A sombra do disco na mesa, e o prato com os pontos que contam a velocidade.
      c.fillStyle = paint.shade;
      c.beginPath();
      c.ellipse(x + r * 0.03, y + r * 0.055, r * 1.045, r * 1.04, 0, 0, 7);
      c.fill();
      c.fillStyle = paint.dark;
      c.beginPath();
      c.arc(x, y, r * 1.035, 0, 7);
      c.fill();
      c.fillStyle = paint.metal;
      for (let mark = 0; mark < 72; mark++) {
        const angle = (mark / 72 + pos) * TAU;
        c.beginPath();
        c.arc(x + Math.cos(angle) * r * 1.018, y + Math.sin(angle) * r * 1.018, Math.max(0.8, r * 0.0062), 0, 7);
        c.fill();
      }
      c.save();
      c.translate(x, y);
      c.rotate(NEEDLE + pos * TAU);
      c.drawImage(vinyl, -r, -r, r * 2, r * 2);
      c.drawImage(inked, -r, -r, r * 2, r * 2);
      c.restore();
      c.drawImage(sheen, x - r, y - r, r * 2, r * 2);

      // O braço: uma barra que lê o disco inteiro, do selo à borda, com um dente por anel.
      c.save();
      c.translate(x, y);
      c.rotate(NEEDLE);
      const [from, to] = [radius(0) * r - r * 0.02, r * 1.16];
      c.fillStyle = "rgba(0, 0, 0, 0.2)";
      c.beginPath();
      c.roundRect(from, r * 0.022, to - from, r * 0.05, r * 0.025);
      c.fill();
      c.fillStyle = paint.dark;
      c.beginPath();
      c.roundRect(from, -r * 0.03, to - from, r * 0.06, r * 0.03);
      c.fill();
      teeth.forEach((tooth, at) => {
        tooth.heat = Math.max(0, tooth.heat - seconds * 4.2);
        const reach = radius((at + 0.5) / RINGS) * r;
        const size = r * (0.0145 + tooth.heat * 0.016);
        c.fillStyle = tooth.heat > 0.02 ? paint.inks[tooth.ink] : paint.metal;
        c.beginPath();
        c.arc(reach, 0, size, 0, 7);
        c.fill();
        if (tooth.heat > 0.02) {
          c.strokeStyle = paint.label;
          c.lineWidth = Math.max(1, r * 0.006);
          c.stroke();
        }
        if (cursor === at) {
          c.strokeStyle = paint.metal;
          c.lineWidth = Math.max(2, r * 0.009);
          c.beginPath();
          c.arc(reach, 0, r * 0.05, 0, 7);
          c.stroke();
        }
      });
      // O eixo do braço, fora do disco.
      c.fillStyle = paint.metal;
      c.beginPath();
      c.arc(to, 0, r * 0.062, 0, 7);
      c.fill();
      c.fillStyle = paint.dark;
      c.beginPath();
      c.arc(to, 0, r * 0.026, 0, 7);
      c.fill();
      c.restore();

      drops = drops.filter((drop) => (drop.life -= seconds * 1.7) > 0);
      for (const drop of drops) {
        drop.vy += 420 * (r / 300) * seconds;
        drop.x += drop.vx * seconds;
        drop.y += drop.vy * seconds;
        c.globalAlpha = Math.min(1, drop.life * 2);
        c.fillStyle = paint.inks[drop.ink];
        c.beginPath();
        c.arc(drop.x, drop.y, drop.size * (0.5 + drop.life * 0.5), 0, 7);
        c.fill();
      }
      c.globalAlpha = 1;
      const going = Math.abs(speed) > 0.05 ? "sim" : "não";
      if (host.dataset.spinning !== going) host.dataset.spinning = going;
    },
  });

  return {
    /** Onde o dedo está no disco, para uma posição da agulha. Fora do que se desenha, `zone` diz onde. */
    at(px: number, py: number, pos: number): { dot: Dot; angle: number; zone: "groove" | "hold" | "out" } {
      const [dx, dy] = [px - disc.x, py - disc.y];
      const [angle, reach] = [Math.atan2(dy, dx), Math.hypot(dx, dy) / disc.r];
      const far = (reach - LABEL) / (RIM - LABEL);
      return { dot: { turn: pos - (angle - NEEDLE) / TAU, far: Math.min(0.999, Math.max(0, far)) }, angle, zone: reach > 1.09 ? "out" : reach > 1 || reach < LABEL - 0.02 ? "hold" : "groove" };
    },
    /** Troca o desenho inteiro. */
    draw(next: readonly Stroke[]) {
      strokes = next;
      redraw();
    },
    /** O traço que está nascendo: só o pedaço novo é pintado. */
    grow: (stroke: Stroke, from: number) => ink(n, stroke, from, (name) => paint.inks[name]),
    hear: (next: readonly Note[]) => void (notes = next),
    /** O anel escolhido pelo teclado. */
    point: (ring: number | null) => void (cursor = ring),
    paint(next: Paint) {
      paint = next;
      press();
      redraw();
    },
    /** A capa: o desenho grande, saindo do quadro, e o nome do disco. */
    cover(title: string, line: string) {
      const shot = Object.assign(document.createElement("canvas"), { width: 1600, height: 1600 });
      const d = shot.getContext("2d")!;
      d.fillStyle = paint.table;
      d.fillRect(0, 0, 1600, 1600);
      d.save();
      d.translate(960, 660);
      d.rotate(-0.35);
      d.fillStyle = paint.shade;
      d.beginPath();
      d.arc(14, 30, 872, 0, 7);
      d.fill();
      d.drawImage(vinyl, -860, -860, 1720, 1720);
      d.drawImage(inked, -860, -860, 1720, 1720);
      d.restore();
      d.fillStyle = paint.table;
      d.fillRect(0, 1370, 1600, 230);
      d.fillStyle = paint.dark;
      d.textBaseline = "alphabetic";
      d.font = `650 104px ${font}`;
      d.fillText(title, 84, 1496, 1000);
      d.font = `500 38px ${font}`;
      d.fillText(line, 88, 1552, 1000);
      INKS.forEach((name, at) => {
        d.fillStyle = paint.inks[name];
        d.beginPath();
        d.arc(1226 + at * 92, 1484, 34, 0, 7);
        d.fill();
      });
      return shot;
    },
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
export type DeckView = ReturnType<typeof mountDeck>;
