import { createLoop, onSize } from "../loop";
import { createFlight, LONG, RATE, smoothed, type Flight, type Point } from "./flight";

export type Inks = { sky: [string, string]; far: [string, string]; near: string; dots: string; line: string; sun: string; bird: string; throat: string; belly: string };
type Options = {
  inks: Inks;
  still: boolean;
  /** Pede o som deste quadro: a nota ouvida, ou a do cursor. */
  hear(): { note: number; loud: number; free?: { low: number; high: number } } | null;
  /** A nota que deve soar agora, ou nada. */
  sing(point: Point | null): void;
  onState(state: "waiting" | "flying" | "resting" | "over", note: number | null): void;
};
type Stroke = CanvasRenderingContext2D;

/** Segundos para as montanhas subirem depois do voo. */
const RISE = 2.6;
const soft = (part: number) => 1 - (1 - Math.min(1, Math.max(0, part))) ** 3;

/** A andorinha, virada para a direita. `flap` vai de -1 a 1. */
export function drawSwallow(paint: Stroke, { bird, throat, belly }: Pick<Inks, "bird" | "throat" | "belly">, x: number, y: number, size: number, turn: number, flap: number) {
  paint.save();
  paint.translate(x, y);
  paint.rotate(turn);
  paint.scale(size, size);
  const shape = (colour: string, start: [number, number], ...curves: number[][]) => {
    paint.fillStyle = colour;
    paint.beginPath();
    paint.moveTo(...start);
    for (const curve of curves) {
      if (curve.length === 4) paint.quadraticCurveTo(curve[0], curve[1], curve[2], curve[3]);
      else paint.lineTo(curve[0], curve[1]);
    }
    paint.closePath();
    paint.fill();
  };
  const tip = -flap * 62;
  // A asa de trás, a cauda em duas pontas, o corpo, e a asa da frente por cima.
  shape(bird, [14, -4], [16, tip * 0.55 - 6, -30, tip * 1.02 - 8], [-12, tip * 0.42 + 2, -10, 0]);
  shape(bird, [-16, -5], [-44, -9, -86, -24], [-58, -5, -40, 1], [-62, 5, -92, 14], [-48, 14, -14, 6]);
  shape(bird, [44, -3], [30, -16, 6, -10], [-10, -8, -26, -1], [-6, 12, 16, 10], [34, 9, 44, -3]);
  shape(belly, [30, 5], [12, 15, -20, 1], [0, 4, 30, 5]);
  shape(throat, [41, 0], [30, 10, 19, 6], [27, -1, 41, 0]);
  shape(bird, [42, -5], [56, -2], [42, 0]);
  shape(bird, [18, -6], [10, tip * 0.7 - 4, -44, tip * 1.24 - 4], [-20, tip * 0.5 + 6, -14, 3]);
  paint.fillStyle = belly;
  paint.beginPath();
  paint.arc(34, -6, 1.9, 0, 7);
  paint.fill();
  paint.restore();
}

export function mountSky(host: HTMLElement, { inks: first, still, hear, sing, onState }: Options) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const paint = canvas.getContext("2d", { alpha: false })!;
  let inks = first;
  let [width, height, ratio] = [1, 1, 1];
  let dots: CanvasPattern | null = null;
  const print = () => {
    // A trama de pontos da impressão em duas tintas.
    const cell = Math.round(7 * ratio);
    const tile = Object.assign(document.createElement("canvas"), { width: cell * 2, height: cell * 2 });
    const brush = tile.getContext("2d")!;
    brush.fillStyle = inks.dots;
    for (const [x, y] of [[0.5, 0.5], [1.5, 1.5]]) {
      brush.beginPath();
      brush.arc(x * cell, y * cell, cell * 0.36, 0, 7);
      brush.fill();
    }
    dots = paint.createPattern(tile, "repeat");
  };
  const stopSizing = onSize(host, (nextWidth, nextHeight) => {
    [width, height] = [nextWidth, nextHeight];
    ratio = Math.min(devicePixelRatio, 2);
    [canvas.width, canvas.height] = [Math.round(width * ratio), Math.round(height * ratio)];
    print();
  });

  let flight: Flight = createFlight();
  let state = "";
  let time = 0;
  let ended = 0;
  /** O segundo da música que está tocando de volta, ou nada. */
  let replay: number | null = null;
  /** A altura de cada ponto quando o voo termina, já lisa. */
  let crest: number[] = [];
  let back: number[][] = [];
  const bird = { x: 0, y: 0, turn: 0, flap: 0, speed: 1 };

  const box = () => {
    const tall = height > width;
    return { left: width * 0.09, right: width * 0.91, top: height * (tall ? 0.15 : 0.16), low: height * (tall ? 0.5 : 0.62) };
  };
  const spot = (part: number, high: number) => {
    const { left, right, top, low } = box();
    return { x: left + (right - left) * part, y: low - (low - top) * high };
  };
  /** Uma serra: a linha, estendida até as bordas e fechada embaixo. */
  const range = (heights: readonly number[], { tall, lift }: { tall: number; lift: number }) => {
    const { top, low } = box();
    paint.beginPath();
    paint.moveTo(-4, height + 4);
    const at = (part: number, high: number) => {
      const place = spot(part, 0.04 + high * tall);
      return { x: place.x, y: place.y + lift };
    };
    // Para fora da linha, a encosta desce em curva até a borda do papel.
    const [start, end] = [at(0.0001, heights[0]), at(0.9999, heights[heights.length - 1])];
    const slope = (low - top) * 0.2;
    paint.lineTo(-4, start.y + slope);
    paint.quadraticCurveTo(start.x * 0.55, start.y + slope * 0.95, start.x, start.y);
    heights.forEach((high, index) => {
      const place = at(Math.min(0.9999, Math.max(0.0001, index / (heights.length - 1))), high);
      paint.lineTo(place.x, place.y);
    });
    paint.quadraticCurveTo(width - (width - end.x) * 0.55, end.y + slope * 0.95, width + 4, end.y + slope);
    paint.lineTo(width + 4, height + 4);
    paint.closePath();
  };
  const settle = () => {
    const heights = flight.points.map(({ note }) => flight.heightOf(note));
    crest = smoothed(heights, 3);
    // As serras de trás são ecos da mesma linha: mais lisas, invertidas e mais altas no papel.
    back = [smoothed([...heights].reverse(), 26), smoothed(heights, 12)];
  };
  const ribbon = (from: number, to: number, colour: string, wide: number, heights?: readonly number[]) => {
    const { points } = flight;
    paint.fillStyle = colour;
    const upper: [number, number][] = [];
    const lower: [number, number][] = [];
    const place = (index: number) => spot(index / (LONG * RATE - 1), 0.04 + (heights ? heights[index] : flight.heightOf(points[index].note)) * 0.96);
    for (let index = from; index < to; index++) {
      const { x, y } = place(index);
      const [before, after] = [place(Math.max(from, index - 1)), place(Math.min(to - 1, index + 1))];
      const long = Math.max(1e-6, Math.hypot(after.x - before.x, after.y - before.y));
      const [nx, ny] = [-(after.y - before.y) / long, (after.x - before.x) / long];
      // O traço engrossa com a força do som e some nos respiros.
      const half = wide * (0.22 + points[index].loud * 0.78) * Math.min(1, (index - from + 1) / 8);
      upper.push([x - nx * half, y - ny * half]);
      lower.push([x + nx * half, y + ny * half]);
    }
    if (upper.length < 2) return;
    paint.beginPath();
    for (const [x, y] of upper) paint.lineTo(x, y);
    for (const [x, y] of lower.reverse()) paint.lineTo(x, y);
    paint.fill();
  };

  const draw = (grown: number, withBirds: boolean) => {
    paint.setTransform(ratio, 0, 0, ratio, 0, 0);
    const sky = paint.createLinearGradient(0, 0, 0, height * 0.8);
    sky.addColorStop(0, inks.sky[0]);
    sky.addColorStop(1, inks.sky[1]);
    paint.fillStyle = sky;
    paint.fillRect(0, 0, width, height);
    const { top, low } = box();
    if (grown > 0) {
      const peak = crest.indexOf(Math.max(...crest));
      const round = Math.min(width, height) * 0.13;
      // O sol nasce ao lado do ponto mais alto da melodia.
      const side = peak / crest.length > 0.5 ? -1 : 1;
      const sun = spot(Math.min(0.86, Math.max(0.14, peak / crest.length + side * 0.24)), 0.74);
      paint.fillStyle = inks.sun;
      paint.beginPath();
      paint.arc(sun.x, sun.y + (1 - soft(grown * 1.25 - 0.25)) * (height - sun.y + round), round, 0, 7);
      paint.fill();
      for (const [index, heights] of back.entries()) {
        const lift = (1 - soft(grown * 1.5 - index * 0.2)) * (height - top) - (low - top) * (0.16 - index * 0.1);
        range(heights, { tall: 0.62 + index * 0.14, lift });
        paint.fillStyle = inks.far[index];
        paint.fill();
      }
      range(crest, { tall: 0.96, lift: (1 - soft(grown * 1.4 - 0.4)) * 34 });
      paint.save();
      paint.globalAlpha = soft(grown * 1.6 - 0.35);
      paint.fillStyle = inks.near;
      paint.fill();
      if (dots) {
        // Luz do sol na encosta: pontos que se apagam para baixo.
        paint.clip();
        paint.setTransform(1, 0, 0, 1, 0, 0);
        paint.fillStyle = dots;
        paint.fillRect(0, 0, canvas.width, canvas.height);
        paint.setTransform(ratio, 0, 0, ratio, 0, 0);
        const shade = paint.createLinearGradient(0, top, 0, low + (height - low) * 0.35);
        shade.addColorStop(0, "transparent");
        shade.addColorStop(1, inks.near);
        paint.fillStyle = shade;
        paint.fillRect(0, 0, width, height);
      }
      paint.restore();
    }
    const thick = Math.max(4, Math.min(width, height) * 0.0085);
    ribbon(0, flight.points.length, inks.line, thick, grown > 0 ? crest : undefined);
    if (!withBirds) return;
    const size = Math.max(0.62, Math.min(1.25, Math.min(width / 900, height / 640) * 1.05));
    if (replay !== null)
      // Na volta, duas companheiras seguem atrás, no eco.
      for (const [late, small] of [[0.68, 0.5], [0.34, 0.66]]) {
        const at = replay - late;
        if (at < 0 || at > LONG) continue;
        const { x, y } = spot(at / LONG, 0.04 + crest[Math.min(crest.length - 1, Math.floor(at * RATE))] * 0.96);
        paint.globalAlpha = 0.85;
        drawSwallow(paint, inks, x, y - 34 * size, size * small, 0, Math.sin(time * 15 + late * 9));
        paint.globalAlpha = 1;
      }
    drawSwallow(paint, inks, bird.x, bird.y - 22 * size, size, bird.turn, bird.flap);
  };

  const loop = createLoop({
    step(seconds) {
      time += seconds;
      let goal = { x: 0, y: 0 };
      let busy = 0.4;
      if (flight.state !== "over") {
        const heard = hear();
        flight.feed(heard, seconds, heard?.free);
        const last = flight.points.at(-1);
        sing(heard?.free && last ? last : null);
        goal = spot(flight.part, flight.note === null ? 0.5 : 0.04 + flight.heightOf(flight.note) * 0.96);
        if (flight.state === "waiting" && heard) busy = 1;
        if (flight.state === "flying") busy = 1;
        if (flight.state !== "flying" && !still) goal.y += Math.sin(time * 2.1) * 9;
        if (flight.points.length >= LONG * RATE) {
          settle();
          [ended, replay] = [time, null];
          sing(null);
        }
      } else {
        const grown = time - ended;
        if (replay === null && grown > RISE && grown - seconds <= RISE) replay = 0;
        if (replay !== null) {
          replay += seconds;
          const index = Math.min(crest.length - 1, Math.floor(replay * RATE));
          goal = spot(Math.min(1, replay / LONG), 0.04 + crest[index] * 0.96);
          sing(replay < LONG ? flight.points[index] : null);
          busy = 1;
          if (replay > LONG + 0.7) replay = null;
        } else goal = { x: spot(1, 0).x + (still ? 0 : Math.sin(time * 0.7) * 10), y: spot(1, 0.04 + crest[crest.length - 1] * 0.96).y - 14 + (still ? 0 : Math.sin(time * 1.9) * 8) };
      }
      const before = bird.y;
      if (!bird.x) [bird.x, bird.y] = still ? [goal.x, goal.y] : [-120, goal.y - 60];
      const follow = 1 - Math.exp(-seconds * (Math.abs(goal.x - bird.x) > width * 0.3 ? 5 : flight.state === "waiting" ? 3 : 22));
      bird.x += (goal.x - bird.x) * follow;
      bird.y += (goal.y - bird.y) * follow;
      const climb = seconds ? (bird.y - before) / seconds : 0;
      bird.turn += (Math.max(-0.7, Math.min(0.6, climb / 520)) - bird.turn) * (1 - Math.exp(-seconds * 9));
      // Subindo, bate mais rápido; descendo, plana.
      bird.speed += ((climb < -20 ? 17 : climb > 60 ? 4 : 6 + busy * 5) - bird.speed) * (1 - Math.exp(-seconds * 6));
      if (!still) bird.flap = Math.sin((time * 11 + Math.sin(time) * 0.4) * (bird.speed / 11));
      draw(flight.state === "over" ? (still ? 1 : Math.min(1, (time - ended) / RISE)) : 0, true);
      const mark = `${flight.state}${flight.state === "flying" && flight.note !== null ? Math.round(flight.note) : ""}`;
      if (mark !== state) onState(flight.state, flight.note);
      state = mark;
    },
  });

  return {
    canvas,
    paint(next: Inks) {
      inks = next;
      print();
    },
    /** Onde está o pássaro, para o aviso ficar perto dele. */
    bird,
    replay() {
      if (flight.state === "over") [replay, ended] = [0, Math.min(ended, time - RISE)];
    },
    again() {
      flight = createFlight();
      replay = null;
      crest = [];
      sing(null);
    },
    /** O cartão, sem os pássaros por cima da linha. */
    photo() {
      draw(1, true);
      const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
      copy.getContext("2d")!.drawImage(canvas, 0, 0);
      return copy;
    },
    stop() {
      loop.stop();
      stopSizing();
      canvas.remove();
    },
  };
}
