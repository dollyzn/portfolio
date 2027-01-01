import { createLoop, onSize } from "../loop";
import { SHEET } from "./frame";
import { REACH, type Drawn } from "./sketch";

export type Paint = { page: string; ink: string; rule: string; margin: string; pen: string; tip: string };
export type Live = { line: Float32Array; /** O quadro em que a linha foi feita. */ box: { x: number; y: number; width: number; height: number } };

/** Quanto tempo a caneta leva, em segundos. */
export const PACE = { least: 8, loose: 11, rich: 15, full: 18 } as const;
/** O espaço entre as pautas, em px. */
const RULE = 34;

export function mountPaper(host: HTMLElement, { paint: first, still, live, onPen, onDone }: { paint: Paint; still: boolean; /** A linha que se mexe, refeita a cada quadro, ou vazio. */ live(seconds: number): Live | null; /** A caneta está no papel: velocidade em telas por segundo e o quanto ela vira. */ onPen(speed: number, turn: number): void; onDone(): void }) {
  const canvas = document.createElement("canvas");
  const layer = document.createElement("canvas");
  host.append(canvas);
  const paint = canvas.getContext("2d")!;
  const dry = layer.getContext("2d")!;
  let colours = first;
  let [width, height, sharp, foot] = [1, 1, 1, 0.24];
  let drawing: { line: Float32Array; force: Float32Array; at: number; clock: number; seconds: number; over: boolean } | null = null;
  let fade = 0;

  const box = () => {
    // Em tela estreita, a frase escrita à mão fica em cima do desenho.
    const [top, low] = [width < 768 ? 104 : 64, height * (1 - foot) - 6];
    const tall = Math.min(low - top, ((width - 24) / SHEET.width) * SHEET.height);
    const wide = (tall * SHEET.width) / SHEET.height;
    return { x: (width - wide) / 2, y: top + (low - top - tall) / 2, width: wide, height: tall };
  };
  /** Um trecho da linha pronta, na tinta que não se mexe mais. */
  const lay = (to: CanvasRenderingContext2D, { line, force }: Drawn, from: number, until: number, scale: number, x: number, y: number) => {
    to.strokeStyle = colours.ink;
    to.lineCap = to.lineJoin = "round";
    const EACH = 10;
    for (let at = from; at < until; at += EACH) {
      const end = Math.min(until, at + EACH);
      // A pressão da mão muda devagar.
      // Fora da folha a linha some aos poucos: ela vem de algum lugar e continua.
      const out = Math.max(-line[at * 2], line[at * 2] - SHEET.width);
      to.globalAlpha = 0.9 * Math.min(1, Math.max(0, 1 - out / (REACH - 8)));
      to.lineWidth = scale * force[at] * (1.5 + 0.2 * Math.sin(at * 0.011) + 0.09 * Math.sin(at * 0.037));
      to.beginPath();
      to.moveTo(x + line[at * 2] * scale, y + line[at * 2 + 1] * scale);
      for (let spot = at + 1; spot <= end; spot++) to.lineTo(x + line[spot * 2] * scale, y + line[spot * 2 + 1] * scale);
      to.stroke();
    }
    to.globalAlpha = 1;
  };
  const wipe = () => {
    layer.width = canvas.width;
    layer.height = canvas.height;
    dry.setTransform(sharp, 0, 0, sharp, 0, 0);
  };
  const redo = () => {
    wipe();
    if (!drawing) return;
    const { x, y, width: wide } = box();
    lay(dry, drawing, 0, drawing.at, wide / SHEET.width, x, y);
  };
  const unsize = onSize(host, (across, down) => {
    [width, height] = [across, down];
    sharp = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(across * sharp);
    canvas.height = Math.round(down * sharp);
    redo();
  });

  const page = () => {
    paint.setTransform(sharp, 0, 0, sharp, 0, 0);
    paint.globalAlpha = 1;
    paint.fillStyle = colours.page;
    paint.fillRect(0, 0, width, height);
    paint.fillStyle = colours.rule;
    for (let y = 98; y < height; y += RULE) paint.fillRect(0, y, width, 1);
    paint.fillStyle = colours.margin;
    paint.fillRect(width > 760 ? Math.round(width * 0.11) : 26, 0, 1.5, height);
  };
  const pen = (x: number, y: number, size: number, lean: number) => {
    paint.save();
    paint.translate(x, y);
    paint.rotate(0.62 + lean);
    paint.scale(size, size);
    // Ponta, corpo e tampa de uma esferográfica comum.
    paint.fillStyle = colours.tip;
    paint.beginPath();
    paint.moveTo(0, 0);
    paint.lineTo(4, -17);
    paint.lineTo(-4, -17);
    paint.fill();
    paint.fillStyle = colours.pen;
    paint.beginPath();
    paint.moveTo(-4, -16);
    paint.lineTo(4, -16);
    paint.lineTo(8, -34);
    paint.lineTo(8, -168);
    paint.lineTo(-8, -168);
    paint.lineTo(-8, -34);
    paint.fill();
    paint.fillStyle = colours.ink;
    paint.fillRect(-1.6, -160, 3.2, 128);
    paint.beginPath();
    paint.roundRect(-9, -186, 18, 24, 5);
    paint.fill();
    paint.restore();
  };

  const loop = createLoop({
    step(seconds) {
      page();
      const moving = live(seconds);
      fade += ((drawing ? 0 : 1) - fade) * (1 - Math.exp(-seconds * 7));
      if (moving && fade > 0.02) {
        const { line, box: at } = moving;
        paint.strokeStyle = colours.ink;
        paint.lineCap = paint.lineJoin = "round";
        paint.globalAlpha = fade * 0.92;
        paint.lineWidth = Math.max(1.8, at.width * 0.0075);
        paint.beginPath();
        // A linha vem de fora da folha e sai pelo outro lado: ela só passou por aqui.
        const [x, y, endX, endY] = [line[0], line[1], line[line.length - 2], line[line.length - 1]];
        const side = x < width / 2 ? -12 : width + 12;
        paint.moveTo(side, height * (1 - foot) - 30);
        paint.bezierCurveTo(side + (x - side) * 0.75, height * (1 - foot) - 10, x - (x - side) * 0.12, y + at.width * 0.5, x, y);
        for (let spot = 2; spot < line.length; spot += 2) paint.lineTo(line[spot], line[spot + 1]);
        const far = width - side;
        paint.bezierCurveTo(endX + (far - endX) * 0.1, endY + at.width * 0.42, endX + (far - endX) * 0.4, height * (1 - foot) - 2, far, height * (1 - foot) - 36);
        paint.stroke();
        paint.globalAlpha = 1;
      }
      if (!drawing) return;
      const { x, y, width: wide } = box();
      const scale = wide / SHEET.width;
      const { line } = drawing;
      const count = line.length / 2 - 1;
      const before = drawing.at;
      if (!drawing.over) {
        drawing.clock += seconds;
        // Começa com cuidado, embala, e termina com cuidado.
        const part = Math.min(1, drawing.clock / drawing.seconds);
        const eased = part < 1 ? part ** 1.7 * (1 - part) + (1 - (1 - part) ** 1.5) * part : 1;
        drawing.at = still ? count : Math.min(count, Math.max(before, Math.round(eased * count)));
        lay(dry, drawing, before, drawing.at, scale, x, y);
        const turn = drawing.at > 8 ? Math.abs(Math.atan2(line[drawing.at * 2 + 1] - line[drawing.at * 2 - 7], line[drawing.at * 2] - line[drawing.at * 2 - 8]) - Math.atan2(line[drawing.at * 2 - 7] - line[drawing.at * 2 - 15], line[drawing.at * 2 - 8] - line[drawing.at * 2 - 16])) : 0;
        onPen(still ? 0 : ((drawing.at - before) * scale) / Math.max(seconds, 0.004) / Math.min(width, height), turn);
        if (drawing.at >= count) {
          drawing.over = true;
          onPen(0, 0);
          onDone();
        }
      }
      paint.drawImage(layer, 0, 0, width, height);
      if (!drawing.over && drawing.at > 0) {
        // A caneta acompanha com um pouco de peso: a mão não treme junto com cada fio.
        const back = Math.max(0, drawing.at - 3);
        pen(x + ((line[drawing.at * 2] + line[back * 2]) / 2) * scale, y + ((line[drawing.at * 2 + 1] + line[back * 2 + 1]) / 2) * scale, Math.max(0.7, Math.min(1.25, wide / 420)), Math.sin(drawing.clock * 1.3) * 0.06);
      }
    },
  });

  return {
    box,
    paint(next: Paint) {
      colours = next;
      redo();
    },
    raise(part: number) {
      if (Math.abs(part - foot) < 0.002) return;
      foot = part;
      redo();
    },
    /** Põe a caneta no papel. */
    trace({ line, force }: Drawn, seconds: number) {
      drawing = { line, force, at: 0, clock: 0, seconds, over: false };
      wipe();
    },
    /** Termina de uma vez. */
    finish: () => void (drawing && !drawing.over && (drawing.clock = drawing.seconds)),
    clear() {
      drawing = null;
      wipe();
    },
    /** Só o retrato, sem pauta e sem caneta, em alta. */
    print() {
      const sheet = Object.assign(document.createElement("canvas"), { width: SHEET.width * 5, height: SHEET.height * 5 });
      const to = sheet.getContext("2d")!;
      to.fillStyle = colours.page;
      to.fillRect(0, 0, sheet.width, sheet.height);
      if (drawing) lay(to, drawing, 0, drawing.line.length / 2 - 1, 5, 0, 0);
      return sheet;
    },
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
export type Paper = ReturnType<typeof mountPaper>;
