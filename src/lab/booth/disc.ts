import { createLoop, onSize } from "../loop";
import { hitsOf, LAYERS, LOOP, nextTake, type Layer, type Mix } from "./mix";

export type Paint = { page: string; disc: string; groove: string; needle: string; label: string; mark: string; tape: string } & Record<Layer, string>;
export type Look = {
  running: boolean;
  /** O passo embaixo da agulha. */
  spot: number;
  /** O que toca e o que entra no próximo compasso. */
  now: Mix;
  next: Mix;
  /** De -1 a 1. */
  filter: number;
  echo: boolean;
  rising: number | null;
  /** Segundos desde a última virada. */
  since: number;
  /** De 0 a 1, o quanto da fita já foi, ou vazio. */
  tape: number | null;
};

/** Onde cada anel mora, em partes do raio: de fora para dentro. */
export const RINGS: Record<Layer, readonly [outer: number, inner: number]> = { beat: [0.965, 0.77], bass: [0.75, 0.595], chords: [0.575, 0.42], detail: [0.4, 0.25] };
export const LABEL = 0.225;
/** O lugar de cada batida dentro do próprio anel. */
const LANE: Record<string, number> = { kick: 0.2, clap: 0.52, rim: 0.52, conga: 0.52, tumba: 0.52, hat: 0.8, open: 0.8, shaker: 0.8 };
const TAU = Math.PI * 2;

/** O anel embaixo do dedo: `label` é o meio do disco, vazio é fora dele. */
export function ringAt(far: number): Layer | "label" | null {
  if (far < LABEL) return "label";
  return LAYERS.find((layer) => far <= RINGS[layer][0] + 0.015 && far >= RINGS[layer][1] - 0.015) ?? null;
}

export function mountDisc(host: HTMLElement, { paint: first, still, look }: { paint: Paint; still: boolean; look(seconds: number): Look }) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const paint = canvas.getContext("2d")!;
  let colours = first;
  let [width, height, sharp, foot] = [1, 1, 1, 0.3];
  let [x, y, radius, wide] = [0, 0, 1, 1];
  let idle = 0;
  let clock = 0;
  let hover: Layer | "label" | null = null;
  const grown: Record<Layer, number> = { beat: 0, bass: 0, chords: 0, detail: 0 };
  /** Os brilhos que correm pelas faixas: cada batida solta um. */
  let sparks: { layer: Layer; at: number; loud: number }[] = [];
  let before = -1;

  const place = () => {
    const tall = height > width;
    const top = tall ? 64 : 20;
    const free = height * (1 - foot) - top;
    // As quatro faixas dão a volta por fora: elas contam no tamanho.
    radius = Math.max(60, Math.min(tall ? width * 0.355 : width * 0.3, free * (tall ? 0.36 : 0.375)));
    wide = radius * 0.082;
    x = width / 2;
    y = top + free / 2 + (tall ? free * 0.03 : 0);
  };
  const unsize = onSize(host, (across, down) => {
    [width, height] = [across, down];
    sharp = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(across * sharp);
    canvas.height = Math.round(down * sharp);
    place();
  });

  /** Um ponto da faixa: o zero é o meio da volta, e cada lado segue reto até a borda da tela. */
  const along = (far: number, way: number, side: 1 | -1) => {
    const tall = height > width;
    const half = (Math.PI / 2) * far;
    const angle = Math.min(way, half) / far;
    const rest = Math.max(0, way - half);
    // Em pé, a volta abre para cima; deitada, para a direita.
    if (tall) return { x: x + side * Math.sin(angle) * far, y: y + Math.cos(angle) * far - rest };
    return { x: x - Math.cos(angle) * far + rest, y: y + side * Math.sin(angle) * far };
  };
  const stripe = (far: number, from: number, to: number, side: 1 | -1) => {
    const count = Math.max(2, Math.ceil((to - from) / 14));
    paint.beginPath();
    for (let at = 0; at <= count; at++) {
      const spot = along(far, from + ((to - from) * at) / count, side);
      paint.lineTo(spot.x, spot.y);
    }
    paint.stroke();
  };

  const loop = createLoop({
    step(seconds) {
      clock += seconds;
      const { running, spot, now, next, filter, echo, rising, since, tape } = look(seconds);
      // Parado, o disco gira devagar e sem som, para mostrar o que ele é.
      if (!running && !still) idle = (idle + seconds * 3) % LOOP;
      const turn = running ? spot : idle;
      const heavy = Math.max(0, -filter);
      const thin = Math.max(0, filter);
      const climb = rising ?? 0;
      const burst = still ? 0 : Math.exp(-since * 2.2);
      paint.setTransform(sharp, 0, 0, sharp, 0, 0);
      paint.globalAlpha = 1;
      paint.fillStyle = colours.page;
      paint.fillRect(0, 0, width, height);

      if (running && turn !== before) {
        const moved = (turn - before + LOOP) % LOOP;
        if (before >= 0 && moved < 4)
          for (const layer of LAYERS)
            for (const { step, loud, sound } of hitsOf(layer, now[layer])) if ((turn - step + LOOP) % LOOP < moved && LANE[sound] !== 0.8) sparks.push({ layer, at: clock, loud });
      }
      before = running ? turn : -1;
      sparks = sparks.filter(({ at }) => clock - at < 2.2).slice(-40);

      const reach = Math.hypot(width, height);
      paint.lineCap = "butt";
      LAYERS.forEach((layer, at) => {
        const want = running && now[layer] ? 1 : 0;
        grown[layer] += still ? want - grown[layer] : (want - grown[layer]) * (1 - Math.exp(-seconds * (want ? 2.6 : 5)));
        if (grown[layer] < 0.004) return;
        // Na subida as faixas se apertam contra o disco; na virada elas se abrem.
        const gap = wide * (1 - climb * 0.62 + burst * 0.5);
        const far = radius * (1.06 + climb * 0.02) + gap * (at + 0.5);
        const long = grown[layer] ** 1.6 * reach;
        paint.strokeStyle = colours[layer];
        paint.globalAlpha = 1 - thin * 0.45;
        paint.lineWidth = gap * (1 - thin * 0.62) + 0.6;
        for (const side of [1, -1] as const) stripe(far, -1, long, side);
        paint.strokeStyle = colours.label;
        for (const spark of sparks) {
          if (spark.layer !== layer || still) continue;
          const age = clock - spark.at;
          const head = age * reach * 0.62;
          paint.globalAlpha = Math.max(0, 0.75 * spark.loud * (1 - age / 2.2));
          paint.lineWidth = gap * 0.34;
          for (const side of [1, -1] as const) if (head < long) stripe(far, Math.max(0, head - radius * 0.3 * spark.loud), head, side);
        }
        paint.globalAlpha = 1;
      });

      const size = radius * (1 + climb * 0.035 + burst * 0.03);
      paint.save();
      paint.translate(x, y);
      paint.fillStyle = colours.disc;
      paint.beginPath();
      paint.arc(0, 0, size, 0, TAU);
      paint.fill();
      paint.strokeStyle = colours.groove;
      paint.lineWidth = 1;
      paint.globalAlpha = 0.55;
      for (let line = 0.27; line < 0.99; line += 0.022) {
        paint.beginPath();
        paint.arc(0, 0, line * size, 0, TAU);
        paint.stroke();
      }
      // O brilho do vinil não gira: é a luz da sala.
      const shine = paint.createConicGradient(0.6, 0, 0);
      for (const [at, clear] of [[0, 0], [0.06, 0.13], [0.12, 0], [0.5, 0], [0.56, 0.1], [0.62, 0], [1, 0]]) shine.addColorStop(at, `rgb(255 255 255 / ${clear})`);
      paint.globalAlpha = 1;
      paint.fillStyle = shine;
      paint.beginPath();
      paint.arc(0, 0, size, 0, TAU);
      paint.fill();

      paint.lineCap = "round";
      for (const layer of LAYERS) {
        const [outer, inner] = RINGS[layer];
        const deep = outer - inner;
        const live = running && now[layer] > 0;
        const waiting = running && next[layer] !== now[layer];
        const take = live ? now[layer] : waiting ? next[layer] : nextTake(0);
        if (hover === layer || waiting) {
          paint.strokeStyle = colours[layer];
          paint.globalAlpha = waiting && !still ? 0.12 + 0.12 * Math.sin(clock * 7) : 0.13;
          paint.lineWidth = deep * size;
          paint.beginPath();
          paint.arc(0, 0, (outer - deep / 2) * size, 0, TAU);
          paint.stroke();
        }
        for (const { step, long, loud, sound } of hitsOf(layer, take)) {
          const ahead = (step - turn + LOOP) % LOOP;
          const lane = LANE[sound] ?? 0.5;
          const small = LANE[sound] === 0.8;
          const from = -Math.PI / 2 + (ahead / LOOP) * TAU;
          const past = LOOP - ahead;
          const sounding = live && past < Math.max(1.4, long);
          const muffled = small ? 1 - heavy * 0.85 : 1;
          const ghosts = echo && live && !small ? [0, 3, 6, 9] : [0];
          for (const late of ghosts) {
            paint.strokeStyle = sounding && !late ? colours.label : colours[layer];
            paint.globalAlpha = (live ? 0.35 + loud * 0.65 : 0.16) * muffled * (late ? 0.5 / (1 + late / 3) : 1);
            const thick = deep * size * (sound === "pad" ? 0.5 : small ? 0.1 : LANE[sound] ? 0.24 : 0.36) * (0.6 + loud * 0.5) * (1 + heavy * 0.7) * (1 - thin * 0.6) * (sounding && !still ? 1.45 : 1);
            paint.lineWidth = Math.max(1.2, thick);
            const start = from + (late / LOOP) * TAU;
            paint.beginPath();
            paint.arc(0, 0, (outer - deep * lane) * size, start, start + (Math.max(0.12, long * 0.82) / LOOP) * TAU);
            paint.stroke();
          }
        }
      }
      paint.globalAlpha = 1;
      // O selo: tocar, parar, a subida e a fita.
      paint.fillStyle = colours.label;
      paint.beginPath();
      paint.arc(0, 0, LABEL * size, 0, TAU);
      paint.fill();
      if (hover === "label") {
        paint.strokeStyle = colours.mark;
        paint.lineWidth = 2;
        paint.stroke();
      }
      const arc = (part: number, colour: string, far: number, thick: number) => {
        paint.strokeStyle = colour;
        paint.lineWidth = thick;
        paint.beginPath();
        paint.arc(0, 0, far * size, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(0.9999, part));
        paint.stroke();
      };
      if (rising !== null) arc(rising, colours.bass, LABEL * 0.82, LABEL * size * 0.16);
      if (tape !== null) arc(tape, colours.tape, LABEL * 0.6, LABEL * size * 0.12);
      paint.fillStyle = colours.mark;
      const icon = LABEL * size * 0.3;
      if (running) {
        paint.fillRect(-icon * 0.72, -icon * 0.8, icon * 0.48, icon * 1.6);
        paint.fillRect(icon * 0.24, -icon * 0.8, icon * 0.48, icon * 1.6);
      } else {
        paint.beginPath();
        paint.moveTo(-icon * 0.55, -icon * 0.85);
        paint.lineTo(icon * 0.95, 0);
        paint.lineTo(-icon * 0.55, icon * 0.85);
        paint.fill();
      }
      // A agulha.
      paint.strokeStyle = colours.needle;
      paint.lineWidth = Math.max(2, size * 0.011);
      paint.beginPath();
      paint.moveTo(0, -size * 1.035);
      paint.lineTo(0, -size * 0.245);
      paint.stroke();
      paint.fillStyle = colours.needle;
      paint.beginPath();
      paint.arc(0, -size * 1.035, size * 0.028, 0, TAU);
      paint.fill();
      if (burst > 0.02) {
        paint.strokeStyle = colours.label;
        paint.globalAlpha = burst * 0.7;
        paint.lineWidth = size * 0.05 * burst;
        paint.beginPath();
        paint.arc(0, 0, size * (1 + since * 1.6), 0, TAU);
        paint.stroke();
      }
      paint.restore();
    },
  });
  const hit = (left: number, top: number) => {
    const box = host.getBoundingClientRect();
    return ringAt(Math.hypot(left - box.left - x, top - box.top - y) / radius);
  };
  return {
    hit,
    point(left: number, top: number) {
      hover = hit(left, top);
      return hover;
    },
    leave: () => void (hover = null),
    paint: (next: Paint) => void (colours = next),
    /** Quanto do pé da tela os botões ocupam. */
    raise(part: number) {
      foot = part;
      place();
    },
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
export type Disc = ReturnType<typeof mountDisc>;
