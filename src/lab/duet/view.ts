import { createLoop, onSize } from "../loop";
import { KEYS, otherOf, type Half } from "./score";

export type Inks = { ground: string; frame: string; /** A metade grave e a aguda. */ low: string; high: string; key: string; edge: string; /** A letra em cima da tecla acesa. */ lit: string; glow: string };
type Line = { half: Half; key: number; x0: number; y0: number; x1: number; y1: number };
type Ring = { /** Quanto vibra, de 0 a 1. */ loud: number; age: number; down: boolean; until: number; up: boolean };
type Knot = { x: number; y: number; low: number; high: number; /** O brilho de agora, e a marca que fica. */ glow: number; mark: number };

/** Quanto a onda leva para atravessar a corda, em segundos. */
const TRAVEL = 0.22;
const PIECES = 26;

/**
 * O piano visto por dentro: as suas teclas embaixo, as do outro em cima, e as cordas
 * cruzadas no meio, como em um piano de verdade. Onde duas cordas soam juntas, a luz fica.
 */
export function mountPiano(host: HTMLElement, { inks, font, still, letters, space }: { inks: Inks; font: string; still: boolean; /** O que escrever em cada tecla. */ letters: { near: readonly string[]; far: readonly string[] } | null; /** O espaço livre, em pixels: onde o topo começa e o pé acaba. */ space(): { top: number; bottom: number } }, step: (seconds: number) => void) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const paint = canvas.getContext("2d")!;
  let [width, height, sharp] = [1, 1, 1];
  let colours = inks;
  let mine: Half = "high";
  let linked = false;
  let near = { top: 0, bottom: 0 };
  let far = { top: 0, bottom: 0 };
  let lines: Line[] = [];
  let knots: Knot[] = [];
  let clock = 0;
  let checked = 0;
  const rings: Record<Half, Ring[]> = { low: [], high: [] };
  for (const half of ["low", "high"] as const) rings[half] = KEYS[half].map(() => ({ loud: 0, age: 9, down: false, until: 0, up: true }));

  const spanOf = (half: Half, key: number) => {
    const count = KEYS[half].length;
    const side = Math.min(width * 0.03, 22);
    // Em tela larga as teclas não viram mesas: o teclado fica no meio.
    const wide = Math.min(width - side * 2, count * 128);
    const from = (width - wide) / 2;
    return { x: from + (wide / count) * key, wide: wide / count };
  };
  /** O convite aberto pode cobrir quase tudo: o piano fica atrás dele, e não espremido. */
  const room = () => {
    const { top, bottom } = space();
    return { top, bottom: Math.max(bottom, Math.min(height - 20, top + 300)) };
  };
  const arrange = () => {
    const free = room();
    const tall = Math.max(74, Math.min(170, (free.bottom - free.top) * 0.27));
    near = { bottom: free.bottom, top: free.bottom - tall };
    far = { top: free.top, bottom: free.top + tall * (linked ? 0.34 : 0.56) };
    lines = [];
    for (const half of ["low", "high"] as const)
      KEYS[half].forEach((notes, key) =>
        notes.forEach((_, index) => {
          const { x, wide } = spanOf(half, key);
          const at = x + wide * (notes.length === 1 ? 0.5 : 0.26 + (0.48 * index) / (notes.length - 1));
          // Como no piano de verdade, as graves passam por cima das agudas, na diagonal.
          const below = half === mine;
          const lean = (below === (half === "low") ? -0.13 : 0.13) * width;
          lines.push({ half, key, x0: at, y0: below ? near.top : far.bottom, x1: width / 2 + (at - width / 2) * 0.7 + lean, y1: below ? far.bottom : near.top });
        }),
      );
    const old = knots;
    knots = [];
    for (const low of lines.filter((line) => line.half === "low"))
      for (const high of lines.filter((line) => line.half === "high")) {
        const slope = (one: Line) => (one.x1 - one.x0) / (one.y1 - one.y0);
        const [a, b] = [slope(low), slope(high)];
        if (Math.abs(a - b) < 1e-4) continue;
        const y = (high.x0 - low.x0 + a * low.y0 - b * high.y0) / (a - b);
        if (y < far.bottom + 10 || y > near.top - 10) continue;
        const same = old.find((knot) => knot.low === low.key && knot.high === high.key);
        knots.push({ x: low.x0 + a * (y - low.y0), y, low: low.key, high: high.key, glow: 0, mark: same?.mark ?? 0 });
      }
  };
  const unsize = onSize(host, (wide, high) => {
    [width, height] = [wide, high];
    sharp = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(wide * sharp);
    canvas.height = Math.round(high * sharp);
    arrange();
  });

  const drawKey = (half: Half, key: number) => {
    const ring = rings[half][key];
    const { x, wide } = spanOf(half, key);
    const below = half === mine;
    const row = below ? near : far;
    const gap = Math.min(5, wide * 0.06);
    const sink = ring.down ? (below ? 5 : 3) : 0;
    const [top, tall] = [row.top + (below ? sink : -sink), row.bottom - row.top];
    const round = Math.min(wide * 0.24, below ? 20 : 12);
    // A borda fica onde a tecla termina: embaixo nas suas, em cima nas do outro.
    const corners = below ? [4, 4, round, round] : [round, round, 4, 4];
    paint.fillStyle = colours.edge;
    paint.beginPath();
    paint.roundRect(x + gap, row.top + (below ? 7 : -7), wide - gap * 2, tall, corners);
    paint.fill();
    paint.fillStyle = ring.down ? colours[half] : colours.key;
    paint.beginPath();
    paint.roundRect(x + gap, top, wide - gap * 2, tall, corners);
    paint.fill();
    if (!letters || (!below && linked)) return;
    const text = letters[below ? "near" : "far"][key];
    if (!text) return;
    paint.fillStyle = ring.down ? colours.lit : colours.edge;
    paint.font = `600 ${below ? 15 : 12}px ${font}`;
    paint.fillText(text, x + wide / 2, below ? row.bottom - 20 + sink : row.top + 17 - sink);
  };
  const drawLine = (line: Line, index: number) => {
    const ring = rings[line.half][line.key];
    const reach = Math.min(1, ring.age / TRAVEL);
    const swing = ring.loud * (line.half === "low" ? 7 : 9);
    const [dx, dy] = [line.x1 - line.x0, line.y1 - line.y0];
    const long = Math.hypot(dx, dy);
    const [nx, ny] = [-dy / long, dx / long];
    const thick = line.half === "low" ? 2.6 : 1.7;
    paint.strokeStyle = colours[line.half];
    const shape = (at: number, side: number) => {
      // Uma corda dedilhada: a barriga corre até a ponta e depois fica no lugar.
      const body = Math.sin(Math.PI * Math.min(1, at / Math.max(0.05, reach))) * (at < reach ? 1 : 0);
      const wave = body * swing * side;
      return [line.x0 + dx * at + nx * wave, line.y0 + dy * at + ny * wave] as const;
    };
    if (!still && swing > 0.3) {
      // O borrão: a corda de um lado e do outro ao mesmo tempo, como o olho vê.
      paint.beginPath();
      for (let at = 0; at <= PIECES; at++) paint.lineTo(...shape(at / PIECES, 1));
      for (let at = PIECES; at >= 0; at--) paint.lineTo(...shape(at / PIECES, -1));
      paint.globalAlpha = 0.2 + ring.loud * 0.16;
      paint.fillStyle = colours[line.half];
      paint.fill();
    }
    paint.globalAlpha = 0.5 + Math.min(0.5, ring.loud * 1.6);
    paint.lineWidth = thick * (1 + ring.loud * (still ? 1.6 : 0.7));
    paint.beginPath();
    const beat = Math.sin(clock * (line.half === "low" ? 44 : 61) + index * 1.7);
    if (still || swing <= 0.3) {
      paint.moveTo(line.x0, line.y0);
      paint.lineTo(line.x1, line.y1);
    } else for (let at = 0; at <= PIECES; at++) paint.lineTo(...shape(at / PIECES, beat));
    paint.stroke();
    paint.globalAlpha = 1;
  };

  const draw = (seconds: number) => {
    clock += seconds;
    // Os botões do rodapé mudam de altura: o teclado acompanha.
    if (clock - checked > 0.3) {
      checked = clock;
      const free = room();
      if (Math.abs(free.bottom - near.bottom) > 1 || Math.abs(free.top - far.top) > 1) arrange();
    }
    for (const half of ["low", "high"] as const)
      for (const ring of rings[half]) {
        ring.age += seconds;
        if (ring.until && clock > ring.until) Object.assign(ring, { down: false, until: 0 });
        ring.loud *= Math.exp(-seconds * (ring.down ? 1.1 : 3.4));
        if (ring.loud < 0.008) ring.loud = 0;
      }
    for (const knot of knots) {
      const [low, high] = [rings.low[knot.low], rings.high[knot.high]];
      const both = low.age > TRAVEL * 0.5 && high.age > TRAVEL * 0.5 ? Math.sqrt(low.loud * high.loud) : 0;
      knot.glow += (both - knot.glow) * Math.min(1, seconds * 14);
      knot.mark = Math.max(knot.mark * Math.exp(-seconds / 26), both > 0.12 ? Math.min(1, knot.mark + both * seconds * 1.4) : 0);
    }

    paint.setTransform(sharp, 0, 0, sharp, 0, 0);
    paint.textAlign = "center";
    paint.textBaseline = "middle";
    paint.lineCap = "round";
    paint.lineJoin = "round";
    paint.fillStyle = colours.ground;
    paint.fillRect(0, 0, width, height);
    // A placa de ferro, com os furos e a curva da caixa.
    const [top, bottom] = [far.bottom, near.top];
    const tall = bottom - top;
    paint.fillStyle = colours.frame;
    paint.beginPath();
    paint.moveTo(0, top);
    paint.lineTo(width, top);
    paint.lineTo(width, top + tall * 0.34);
    paint.bezierCurveTo(width * 0.82, top + tall * 0.36, width * 0.78, top + tall * 0.9, width * 0.46, bottom);
    paint.lineTo(0, bottom);
    paint.fill();
    paint.fillStyle = colours.ground;
    for (const [x, y, size] of [[0.1, 0.2, 0.085], [0.27, 0.15, 0.062], [0.42, 0.12, 0.045]]) {
      paint.beginPath();
      paint.arc(width * x, top + tall * y, Math.min(width, tall * 1.6) * size, 0, 7);
      paint.fill();
    }
    lines.forEach(drawLine);
    for (const knot of knots) {
      if (knot.mark < 0.02 && knot.glow < 0.02) continue;
      const size = 2 + Math.sqrt(knot.mark) * 6;
      paint.fillStyle = colours.glow;
      paint.globalAlpha = 0.35 + knot.mark * 0.65;
      paint.beginPath();
      paint.arc(knot.x, knot.y, size, 0, 7);
      paint.fill();
      if (knot.glow > 0.03) {
        paint.globalAlpha = Math.min(0.95, knot.glow * 1.5);
        paint.beginPath();
        paint.arc(knot.x, knot.y, 5 + knot.glow * 22, 0, 7);
        paint.fill();
      }
      paint.globalAlpha = 1;
    }
    for (const half of ["low", "high"] as const) KEYS[half].forEach((_, key) => drawKey(half, key));
  };
  const loop = createLoop({
    step(seconds) {
      step(seconds);
      draw(seconds);
    },
  });

  return {
    paint(next: Inks) {
      colours = next;
    },
    /** Troca quem fica embaixo. Com outro aparelho, as teclas de cima viram só uma beirada. */
    seat(half: Half, pair: boolean) {
      [mine, linked] = [half, pair];
      knots = [];
      arrange();
    },
    sound(half: Half, key: number, force: number, down: boolean, long: number | null) {
      const ring = rings[half][key];
      if (!down) return void (ring.down = false);
      Object.assign(ring, { loud: Math.min(1, 0.45 + force * 0.75), age: 0, down: true, until: long ? clock + long : 0 });
    },
    /** A tecla que está neste ponto. Entre os dois teclados, a da corda sua mais perto. */
    at(x: number, y: number): { half: Half; key: number } | null {
      const over = !linked && y < far.bottom + 12;
      const half = over ? otherOf(mine) : mine;
      if (over || y > near.top - 8) {
        const first = spanOf(half, 0);
        const key = Math.floor((x - first.x) / first.wide);
        return KEYS[half][key] ? { half, key } : null;
      }
      let best = { key: -1, away: width * 0.12 };
      for (const line of lines) {
        if (line.half !== half) continue;
        const away = Math.abs(line.x0 + ((line.x1 - line.x0) * (y - line.y0)) / (line.y1 - line.y0) - x);
        if (away < best.away) best = { key: line.key, away };
      }
      return best.key < 0 ? null : { half, key: best.key };
    },
    get marks() {
      return knots.filter((knot) => knot.mark > 0.05).length;
    },
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
export type PianoView = ReturnType<typeof mountPiano>;
