/** O raio X: se está ligado agora. Vale para o experimento que está na tela, e desliga ao sair dele. */
let on = false;
const ears = new Set<() => void>();
export const xray = {
  read: () => on,
  subscribe(ear: () => void) {
    ears.add(ear);
    return () => void ears.delete(ear);
  },
  write(next: boolean) {
    if (next === on) return;
    on = next;
    ears.forEach((ear) => ear());
  },
};

/** As tintas da chapa: o osso é o que se mede, o ouro é o que importa agora, e o resto fica quieto. */
export const BONE = "#c9f2ff";
export const GOLD = "#ffd27a";
export const DIM = "rgb(201 242 255 / 0.34)";

export type Pen = {
  c: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** Segundos desde que a chapa acendeu, para as coisas entrarem aos poucos. */
  age: number;
  /** Onde começam os textos e os botões: abaixo disto não se desenha nada que importe. */
  foot: number;
  line(points: readonly { x: number; y: number }[], colour?: string, thick?: number): void;
  dot(x: number, y: number, size: number, colour?: string): void;
  ring(x: number, y: number, size: number, part?: number, colour?: string, thick?: number): void;
  /** Um nome curto, sempre dentro da tela. */
  tag(text: string, x: number, y: number, colour?: string, align?: CanvasTextAlign): void;
};

/** O pincel de toda chapa: traço fino que brilha, e letra pequena que se lê em cima de qualquer coisa. */
export function createPen(c: CanvasRenderingContext2D, width: number, height: number, age: number, foot: number, font: string): Pen {
  const glow = (colour: string) => Object.assign(c, { strokeStyle: colour, fillStyle: colour, shadowColor: colour });
  c.lineCap = c.lineJoin = "round";
  return {
    c,
    width,
    height,
    age,
    foot,
    line(points, colour = BONE, thick = 1.5) {
      if (points.length < 2) return;
      glow(colour);
      c.lineWidth = thick;
      c.beginPath();
      points.forEach(({ x, y }, at) => (at ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    },
    dot(x, y, size, colour = BONE) {
      glow(colour);
      c.beginPath();
      c.arc(x, y, Math.max(0, size), 0, Math.PI * 2);
      c.fill();
    },
    ring(x, y, size, part = 1, colour = BONE, thick = 1.5) {
      glow(colour);
      c.lineWidth = thick;
      c.beginPath();
      c.arc(x, y, Math.max(0, size), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, part));
      c.stroke();
    },
    tag(text, x, y, colour = BONE, align = "left") {
      c.font = `500 13px ${font}`;
      c.textAlign = "left";
      c.textBaseline = "middle";
      const wide = c.measureText(text).width;
      const from = align === "center" ? x - wide / 2 : align === "right" ? x - wide : x;
      const left = Math.min(width - wide - 10, Math.max(10, from));
      c.save();
      c.shadowBlur = 0;
      c.fillStyle = "rgb(6 12 20 / 0.72)";
      c.beginPath();
      c.roundRect(left - 6, y - 10, wide + 12, 20, 10);
      c.fill();
      c.fillStyle = colour;
      c.fillText(text, left, y + 0.5);
      c.restore();
    },
  };
}
