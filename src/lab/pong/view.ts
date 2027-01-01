import { createLoop, grain, onSize } from "../loop";
import { arrival, BOUNCE, type Ball, type Who } from "./game";

export type Night = { sky: string; deep: string; mine: string; theirs: string; eye: string };
/** Os olhos do outro lado da mesa. */
export type Look = { lid: number; tilt: number; gap: number; size: number; tint: string | null };
type Options = {
  night: Night;
  still: boolean;
  clock(): number;
  /** Até onde a cena vai antes dos botões, em pontos. */
  low(): number;
  step(): void;
};
/** Um som que acende a mesa por onde passa. */
type Ripple = { x: number; z: number; at: number; loud: number; who: Who };

/** A mesa de verdade, em metros: metade da largura, comprimento, e a altura da rede. */
const HALF = 0.7625;
const LONG = 2.74;
const NET = 0.1525;
/** Onde as raquetes encontram a bola. */
const [MINE, THEIRS] = [-0.2, 2.95];
const SPEED = 3.1;
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));

/** As linhas em pedaços curtos: cada um acende sozinho quando a onda chega nele. */
const LINES = [
  [[-HALF, 0], [HALF, 0]],
  [[-HALF, LONG], [HALF, LONG]],
  [[-HALF, 0], [-HALF, LONG]],
  [[HALF, 0], [HALF, LONG]],
  [[0, 0], [0, LONG]],
].flatMap(([[x, z], [tx, tz]]) => {
  const parts = Math.round(Math.hypot(tx - x, tz - z) / 0.09);
  return Array.from({ length: parts }, (_, at) => [x + ((tx - x) * at) / parts, z + ((tz - z) * at) / parts, x + ((tx - x) * (at + 1)) / parts, z + ((tz - z) * (at + 1)) / parts] as const);
});
const DOTS = Array.from({ length: 15 * 29 }, (_, at) => [(((at % 15) + 0.5) / 15 - 0.5) * HALF * 2, ((Math.floor(at / 15) + 0.5) / 29) * LONG] as const);
/** A plateia que vai acordando conforme a troca dura. */
const CROWD = Array.from({ length: 11 }, (_, at) => {
  const side = at % 2 ? 1 : -1;
  return { x: side * (0.75 + ((at * 0.618) % 1) * 1.5), y: 0.5 + ((at * 0.37) % 1) * 0.95, z: 3.5 + ((at * 0.73) % 1) * 1.7, size: 0.045 + ((at * 0.29) % 1) * 0.02, lag: (at * 1.7) % 5 };
});

/** Onde a bola está agora: no ar, em metros. */
export function placeOf(ball: Ball, from: number, now: number) {
  const part = clamp((now - ball.at) / ball.long, 0, 1.12);
  const [start, end] = ball.from ? [THEIRS, MINE] : [MINE, THEIRS];
  const rise = part < BOUNCE ? part / BOUNCE : (part - BOUNCE) / (1 - BOUNCE);
  const y = part < BOUNCE ? 0.24 * (1 - rise) + 0.62 * rise * (1 - rise) : 0.95 * rise * (1 - rise * 0.78);
  // O lado é visto por quem recebe: para mim, a esquerda do outro é a direita.
  const to = ball.lane * 0.62 * (ball.from ? 1 : -1);
  return { x: from + (to - from) * part, y: Math.max(0, y), z: start + (end - start) * part, part };
}

export type PongView = ReturnType<typeof mountPong>;
export function mountPong(host: HTMLElement, { night: first, still, clock, low, step }: Options) {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d", { alpha: false })!;
  host.append(canvas);
  let night = first;
  let [width, height, scale] = [1, 1, 1];
  /** A câmera: onde fica o horizonte, quanto aproxima e a altura dos olhos. */
  let eye = { x: 0, y: 0, zoom: 1, high: 0.95, back: 1.25 };
  let ripples: Ripple[] = [];
  let flight: { ball: Ball; from: number; seen: boolean[] } | null = null;
  let lastX = 0;
  let glow = 1;
  let helped = false;
  let demo = true;
  let crowd = 0;
  let look: Look = { lid: 1, tilt: 0, gap: 1, size: 1, tint: null };
  let here = true;
  let mark: { gap: number; at: number; good: boolean } | null = null;
  let shock = -9;
  let gaze = { x: 0, y: 0 };
  let blinkAt = 2;
  let pulse = -9;

  const see = (x: number, y: number, z: number) => {
    const far = z + eye.back;
    return [eye.x + (eye.zoom * x) / far, eye.y + (eye.zoom * (eye.high - y)) / far, eye.zoom / far] as const;
  };
  const unsize = onSize(host, (w, h) => {
    [width, height, scale] = [w, h, Math.min(2, devicePixelRatio) * grain()];
    Object.assign(canvas, { width: Math.round(w * scale), height: Math.round(h * scale) });
    place();
  });
  function place() {
    const floor = clamp(low() / height, 0.38, 1) * height;
    // A borda de cá ocupa quase a largura toda em pé, e um bom pedaço dela deitado.
    const zoom = Math.min((width * 0.47 * 1.25) / HALF, ((floor * 0.66) * 1.25) / 0.95);
    eye = { ...eye, x: width / 2, zoom, y: floor - 16 - (zoom * eye.high) / eye.back };
    eye.y = Math.max(eye.y, Math.min(height * 0.2, floor * 0.42));
  }
  const lit = (x: number, z: number, now: number, who: Who) => {
    let sum = 0;
    for (const one of ripples) {
      if (one.who !== who) continue;
      const age = now - one.at;
      if (age < 0) continue;
      const reach = Math.hypot(x - one.x, z - one.z) - age * SPEED;
      // Na frente da onda é escuro. Atrás, a luz fica um pouco.
      sum += one.loud * Math.exp(-age * 1.5) * (reach > 0 ? Math.exp(-((reach / 0.09) ** 2)) : Math.exp(reach / 0.55));
    }
    return sum;
  };
  const pair = (x: number, y: number, size: number, open: number, tilt: number, gap: number, tint: string, to: { x: number; y: number }, alpha: number) => {
    const [dx, dy] = [to.x - x, to.y - y];
    const far = Math.hypot(dx, dy) || 1;
    const pull = clamp(far / (size * 9)) * size * 0.42;
    for (const side of [-1, 1]) {
      const cx = x + side * size * 1.5 * gap;
      c.save();
      c.translate(cx, y);
      c.rotate(side * tilt);
      c.globalAlpha = alpha;
      c.fillStyle = tint;
      c.beginPath();
      c.ellipse(0, 0, size, size * 1.12 * Math.max(0.04, open), 0, 0, 7);
      c.fill();
      if (open > 0.25) {
        c.clip();
        c.rotate(-side * tilt);
        c.fillStyle = "#050608";
        c.beginPath();
        c.arc((dx / far) * pull, (dy / far) * pull, size * 0.5, 0, 7);
        c.fill();
      }
      c.restore();
    }
    c.globalAlpha = 1;
  };

  const loop = createLoop({
    step() {
      step();
      const now = clock();
      c.setTransform(scale, 0, 0, scale, 0, 0);
      const back = c.createLinearGradient(0, 0, 0, height);
      back.addColorStop(0, night.sky);
      back.addColorStop(1, night.deep);
      c.fillStyle = back;
      c.fillRect(0, 0, width, height);
      ripples = ripples.filter(({ at }) => now - at < 3.2);

      const ball = flight && placeOf(flight.ball, flight.from, now);
      if (flight && ball) {
        // O som do quique é também a luz dele, na mesma hora.
        if (!flight.seen[0] && ball.part >= BOUNCE) {
          flight.seen[0] = true;
          ripples.push({ x: ball.x, z: ball.z, at: now, loud: 1, who: flight.ball.from });
        }
        if (ball.part > 1.1) [lastX, flight] = [ball.x, null];
      }
      for (const who of [0, 1] as const) {
        if (!ripples.some((one) => one.who === who)) continue;
        c.fillStyle = c.strokeStyle = who ? night.theirs : night.mine;
        for (const [x, z] of DOTS) {
          const light = lit(x, z, now, who);
          if (light < 0.03) continue;
          const [sx, sy, near] = see(x, 0, z);
          const size = near * 0.0085 * (1 + light * 0.9);
          c.globalAlpha = Math.min(0.9, light * 0.75);
          c.fillRect(sx - size, sy - size * 0.55, size * 2, size * 1.1);
        }
        c.lineCap = "round";
        for (const [x, z, tx, tz] of LINES) {
          const light = lit((x + tx) / 2, (z + tz) / 2, now, who);
          if (light < 0.02) continue;
          const [[sx, sy, near], [ex, ey]] = [see(x, 0, z), see(tx, 0, tz)];
          c.globalAlpha = Math.min(1, light * 1.15);
          c.lineWidth = Math.max(1, near * 0.014);
          c.beginPath();
          c.moveTo(sx, sy);
          c.lineTo(ex, ey);
          c.stroke();
        }
        // A rede, só onde a onda a toca.
        for (let at = -11; at < 11; at++) {
          const x = (at / 11) * 0.9;
          const light = lit(x, LONG / 2, now, who);
          if (light < 0.02) continue;
          const [[sx, sy, near], [ex], [, ty]] = [see(x, 0, LONG / 2), see(x + 0.082, 0, LONG / 2), see(x, NET, LONG / 2)];
          c.globalAlpha = Math.min(0.9, light * 0.9);
          c.lineWidth = Math.max(1, near * 0.011);
          c.beginPath();
          c.moveTo(sx, ty);
          c.lineTo(ex, ty);
          c.stroke();
          c.globalAlpha *= 0.4;
          c.lineWidth = Math.max(0.6, near * 0.004);
          c.beginPath();
          c.moveTo(sx, ty);
          c.lineTo(sx, sy);
          for (const part of [0.33, 0.66]) {
            c.moveTo(sx, ty + (sy - ty) * part);
            c.lineTo(ex, ty + (sy - ty) * part);
          }
          c.stroke();
        }
      }
      c.globalAlpha = 1;

      // Todos os olhos seguem a bola, mesmo quando ela não se vê: dá para jogar olhando para eles.
      const [bx, by] = ball ? see(ball.x, ball.y, ball.z) : see(lastX * 0.4, 0.3, -0.4);
      const ease = 0.2;
      gaze = { x: gaze.x + (bx - gaze.x) * ease, y: gaze.y + (by - gaze.y) * ease };
      const startled = clamp(1 - (now - shock) / 0.7);
      CROWD.forEach(({ x, y, z, size, lag }, at) => {
        const awake = clamp(crowd - at);
        if (awake <= 0.01) return;
        const [sx, sy, near] = see(x, y, z);
        const blink = (now * 0.37 + lag) % 2.1 < 0.045 ? 0.08 : 1;
        pair(sx, sy, near * size, awake * blink * (0.8 + startled * 0.5), 0, 0.95, night.eye, gaze, 0.34 + awake * 0.3);
      });
      if (here) {
        if (now > blinkAt + 0.13) blinkAt = now + 1.8 + Math.random() * 3.4;
        const [sx, sy, near] = see(lastX * 0.12, 0.62, THEIRS + 0.25);
        const shut = now > blinkAt ? 0.06 : 1;
        const bob = still ? 0 : Math.sin(now * 2.1) * near * 0.008;
        pair(sx, sy + bob, near * 0.062 * look.size, clamp(look.lid + startled * 0.35, 0, 1.25) * shut, look.tilt, look.gap, look.tint ?? night.theirs, gaze, 0.95);
      }

      // No começo a bola se vê. Depois, só se ouve.
      const shown = helped || demo ? 1 : glow;
      if (ball && shown > 0.02) {
        const [sx, sy, near] = [...see(ball.x, ball.y, ball.z)];
        const size = Math.max(2.5, near * 0.026);
        const halo = c.createRadialGradient(sx, sy, 0, sx, sy, size * 6);
        halo.addColorStop(0, "rgba(255,250,235,0.55)");
        halo.addColorStop(1, "rgba(255,250,235,0)");
        c.globalAlpha = shown;
        c.fillStyle = halo;
        c.fillRect(sx - size * 6, sy - size * 6, size * 12, size * 12);
        c.fillStyle = "#fffaf0";
        c.beginPath();
        c.arc(sx, sy, size, 0, 7);
        c.fill();
        const [hx, hy] = see(ball.x, 0, ball.z);
        if (ball.z > 0 && ball.z < LONG) {
          c.globalAlpha = shown * 0.35;
          c.beginPath();
          c.ellipse(hx, hy, size * 0.9, size * 0.35, 0, 0, 7);
          c.fill();
        }
        c.globalAlpha = 1;
      }
      // Para quem não ouve: um arco que se fecha exatamente na hora de bater.
      if (flight?.ball.from === 1 && !demo && (helped || glow > 0.3)) {
        const left = arrival(flight.ball) - now;
        const [sx, sy, near] = see(flight.ball.lane * 0.62, 0.12, MINE + 0.12);
        const part = clamp(left / 0.9);
        c.globalAlpha = clamp((1 - part) * 2.2) * (helped ? 0.95 : glow * 0.8);
        c.strokeStyle = night.mine;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(sx, sy, near * (0.085 + part * 0.42), 0, 7);
        c.stroke();
        c.globalAlpha *= 0.55;
        c.beginPath();
        c.arc(sx, sy, near * 0.085, 0, 7);
        c.stroke();
        c.globalAlpha = 1;
      }
      // Cedo ou tarde: um risco mostra por quanto, e some.
      if (mark && now - mark.at < 1.3) {
        const fade = clamp((1.3 - (now - mark.at)) / 0.5);
        const [cx, cy] = [width / 2, eye.y + (eye.zoom * eye.high) / eye.back - 34];
        const wide = Math.min(150, width * 0.3);
        c.globalAlpha = fade * 0.5;
        c.strokeStyle = night.eye;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(cx - wide, cy);
        c.lineTo(cx + wide, cy);
        c.moveTo(cx, cy - 8);
        c.lineTo(cx, cy + 8);
        c.stroke();
        c.globalAlpha = fade;
        c.fillStyle = mark.good ? night.mine : "#ff6b5e";
        c.beginPath();
        c.arc(cx + clamp(mark.gap, -1, 1) * wide, cy, 7, 0, 7);
        c.fill();
        c.globalAlpha = 1;
      }
      // A minha vez de sacar: a borda de cá respira.
      if (now - pulse < 60 && pulse > 0) {
        const [[lx, ly], [rx]] = [see(-HALF, 0, 0), see(HALF, 0, 0)];
        c.globalAlpha = still ? 0.6 : 0.4 + 0.35 * Math.sin((now - pulse) * 3.4);
        c.strokeStyle = night.mine;
        c.lineWidth = 4;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(lx, ly);
        c.lineTo(rx, ly);
        c.stroke();
        c.globalAlpha = 1;
      }
    },
  });

  return {
    fly(ball: Ball) {
      const now = clock();
      if (flight) lastX = placeOf(flight.ball, flight.from, now).x;
      flight = { ball, from: clamp(lastX, -0.6, 0.6), seen: [false] };
      pulse = -9;
      const loud = ball.touch === "perfect" ? 1.35 : ball.touch === "soft" ? 0.55 : 0.85;
      ripples.push({ x: lastX, z: ball.from ? LONG : 0, at: Math.max(now - 0.2, ball.at), loud, who: ball.from });
    },
    /** O quanto a bola ainda aparece, de 0 a 1. */
    dim: (value: number) => void (glow = value),
    help: (on: boolean) => void (helped = on),
    show: (on: boolean) => void (demo = on),
    wake: (many: number) => void (crowd = many),
    /** Um susto: todos arregalam os olhos. */
    gasp: () => void (shock = clock()),
    lose(x: number) {
      flight = null;
      lastX = x * 0.6;
    },
    mark: (gap: number, good: boolean) => void (mark = { gap, good, at: clock() }),
    ask: (on: boolean) => void (pulse = on ? clock() : -9),
    face(next: Look, present = true) {
      [look, here] = [next, present];
    },
    paint: (next: Night) => void (night = next),
    place,
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
