import { seeded } from "./paint";

type Style = string | CanvasGradient;
/** Do que é feita uma pincelada. O que não for dito fica como o que já estava por baixo. */
export type Ink = {
  color?: Style;
  /** Relevo, brilho e metal, de 0 a 1. Pintar um deles troca os três: o que faltar vem do fundo. */
  height?: number;
  rough?: number;
  metal?: number;
  /** A cor da luz própria. Tinta por cima de luz apaga a luz. */
  glow?: Style;
};
type Shape = Path2D | ((path: Path2D) => void);
export type Brush = ReturnType<typeof createBrush>;

/** Relevo e luz não precisam da mesma nitidez da cor. */
export const COARSE = 0.5;

const board = (w: number, h: number, scale: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const context = canvas.getContext("2d", { willReadFrequently: scale !== 1 })!;
  // Sem fundo, a placa de vídeo ignora a transparência e toda luz fraca vira luz cheia.
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(canvas.width / w, canvas.height / h);
  return context;
};
const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255);
const pathOf = (shape: Shape) => {
  if (shape instanceof Path2D) return shape;
  const path = new Path2D();
  shape(path);
  return path;
};

/**
 * Um pincel que pinta três telas de uma vez: a cor, o relevo (altura em R,
 * aspereza em G, metal em B, que é como o Three.js lê) e a luz própria.
 * `u` é um centésimo da altura: desenhos em `u` ficam do mesmo tamanho em toda arma.
 * `focus` é onde nenhuma peça cobre a pintura: o lugar do motivo principal.
 */
export function createBrush(w: number, h: number, focus = w / 2, turned = false) {
  const color = board(w, h, 1);
  const relief = board(w, h, COARSE);
  const glow = board(w, h, COARSE);
  const all = [color, relief, glow];
  const under = { height: 0.5, rough: 0.5, metal: 0 };
  let lit = false;

  function dip(ink: Ink, act: (context: CanvasRenderingContext2D) => void) {
    const put = (context: CanvasRenderingContext2D, style: Style) => {
      context.fillStyle = context.strokeStyle = style;
      act(context);
    };
    if (ink.color) put(color, ink.color);
    if (ink.height !== undefined || ink.rough !== undefined || ink.metal !== undefined) {
      const { height, rough, metal } = { ...under, ...ink };
      put(relief, `rgb(${byte(height)},${byte(rough)},${byte(metal)})`);
    }
    if (ink.glow) {
      lit = true;
      put(glow, ink.glow);
    } else if (lit && ink.color) put(glow, "#000");
  }

  const brush = {
    w,
    h,
    u: h / 100,
    focus,
    /** Este desenho vai ser virado na horizontal: a boca do cano está à esquerda. */
    turned,
    color,
    relief,
    glow,
    lit: () => lit,
    /** O fundo de tudo: cor, brilho e metal da peça. */
    base(ink: Ink) {
      Object.assign(under, { height: ink.height ?? 0.5, rough: ink.rough ?? 0.5, metal: ink.metal ?? 0 });
      dip({ ...under, ...ink }, (context) => context.fillRect(0, 0, w, h));
    },
    fill: (shape: Shape, ink: Ink) => {
      const path = pathOf(shape);
      dip(ink, (context) => context.fill(path));
    },
    stroke: (shape: Shape, width: number, ink: Ink) => {
      const path = pathOf(shape);
      dip(ink, (context) => {
        context.lineWidth = width;
        context.lineCap = context.lineJoin = "round";
        context.stroke(path);
      });
    },
    rect: (x: number, y: number, width: number, height: number, ink: Ink) => dip(ink, (context) => context.fillRect(x, y, width, height)),
    text: (text: string, x: number, y: number, size: number, ink: Ink, align: CanvasTextAlign = "left") =>
      dip(ink, (context) => {
        context.font = `700 ${size}px ui-monospace, Menlo, Consolas, monospace`;
        context.textAlign = align;
        context.textBaseline = "middle";
        context.fillText(text, x, y);
      }),
    /** Tudo que for pintado dentro sai com esta força. */
    faint(alpha: number, act: () => void) {
      for (const context of all) context.globalAlpha = alpha;
      act();
      for (const context of all) context.globalAlpha = 1;
    },
    /** Tudo que for pintado dentro sai girado e deslocado. */
    at(x: number, y: number, angle: number, act: () => void) {
      for (const context of all) {
        context.save();
        context.translate(x, y);
        context.rotate(angle);
      }
      act();
      for (const context of all) context.restore();
    },
    /** Tudo que for pintado dentro só aparece na forma. */
    inside(shape: Shape, act: () => void) {
      const path = pathOf(shape);
      for (const context of all) {
        context.save();
        context.clip(path);
      }
      act();
      for (const context of all) context.restore();
    },
    /** Um calombo, ou um furo com `amount` negativo: só o relevo muda. */
    dome(x: number, y: number, radius: number, amount: number) {
      const shape = relief.createRadialGradient(x, y, 0, x, y, radius);
      const up = amount > 0;
      const tone = (part: number) => (up ? `rgb(${byte(amount * part)},0,0)` : `rgb(${byte(1 + amount * part)},255,255)`);
      for (const [stop, part] of [[0, 1], [0.5, 0.75], [0.8, 0.28], [1, 0]]) shape.addColorStop(stop, tone(part));
      relief.globalCompositeOperation = up ? "lighter" : "multiply";
      relief.fillStyle = shape;
      relief.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      relief.globalCompositeOperation = "source-over";
    },
    /** Uma luz ou uma sombra redonda por cima da cor. */
    haze(x: number, y: number, radius: number, rgb: string, alpha: number, light = false) {
      for (const context of light ? [color, glow] : [color]) {
        const shape = context.createRadialGradient(x, y, 0, x, y, radius);
        shape.addColorStop(0, `rgba(${rgb},${alpha})`);
        shape.addColorStop(0.35, `rgba(${rgb},${alpha * 0.45})`);
        shape.addColorStop(1, `rgba(${rgb},0)`);
        context.fillStyle = shape;
        context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
      lit ||= light;
    },
    down: (...stops: [number, string][]) => {
      const shape = color.createLinearGradient(0, 0, 0, h);
      for (const [at, tone] of stops) shape.addColorStop(at, tone);
      return shape;
    },
    along: (...stops: [number, string][]) => {
      const shape = color.createLinearGradient(0, 0, w, 0);
      for (const [at, tone] of stops) shape.addColorStop(at, tone);
      return shape;
    },
    /** Uma linha de encaixe entre duas chapas, funda e com um fio de luz embaixo. */
    seam(shape: Shape, width = h / 60) {
      const path = pathOf(shape);
      brush.at(0, width * 0.7, 0, () => brush.stroke(path, width, { color: "rgba(255,255,255,.16)" }));
      brush.stroke(path, width, { color: "rgba(0,0,0,.72)", height: 0.12, rough: 0.8 });
    },
    bolt(x: number, y: number, radius: number, ink: Ink) {
      brush.fill((path) => path.arc(x, y, radius * 1.25, 0, 7), { color: "rgba(0,0,0,.55)", height: 0.2, rough: 0.8 });
      brush.fill((path) => path.arc(x, y, radius, 0, 7), { height: 0.75, rough: 0.35, metal: 0.9, ...ink });
      brush.stroke((path) => { path.moveTo(x - radius * 0.6, y - radius * 0.2); path.lineTo(x + radius * 0.6, y + radius * 0.2); }, radius * 0.3, { color: "rgba(0,0,0,.7)", height: 0.35 });
    },
    /** Marcas de uso: riscos finos que mostram o metal, mais juntos nas quinas. */
    wear(amount: number, seed: number, tone = "214,220,230") {
      const random = seeded(seed);
      for (let i = 0; i < (amount * 26 * w) / h; i++) {
        const edge = random() < 0.65;
        const x = random() * w;
        const y = edge ? (random() < 0.5 ? random() ** 2 * 0.1 : 1 - random() ** 2 * 0.1) * h : random() * h;
        const long = (edge ? 2 + random() * 9 : 3 + random() * 16) * brush.u;
        brush.faint(edge ? 0.35 + random() * 0.45 : 0.08 + random() * 0.24, () =>
          brush.stroke((path) => { path.moveTo(x, y); path.lineTo(x + long, y + (random() - 0.5) * long * (edge ? 0.12 : 0.9)); }, (edge ? 0.5 + random() * 1.1 : 0.25 + random() * 0.35) * brush.u, { color: `rgb(${tone})`, height: 0.42, rough: 0.3, metal: 1 }),
        );
      }
    },
    /** Grão fino, para nenhuma cor sair lisa como tela de computador. */
    grain(alpha: number, seed: number, size = 1) {
      const random = seeded(seed);
      const count = Math.min(5200, (w * h) / 90 / size);
      for (let i = 0; i < count; i++) {
        const tone = random() < 0.5 ? 0 : 255;
        color.fillStyle = `rgba(${tone},${tone},${tone},${random() * alpha})`;
        color.fillRect(random() * w, random() * h, (1 + random() * 2.5) * size, (1 + random() * 1.5) * size);
      }
    },
  };
  return brush;
}
