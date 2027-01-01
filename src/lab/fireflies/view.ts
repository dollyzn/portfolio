import { createLoop, grain, onSize } from "../loop";
import { paintField, type Field } from "./field";
import { driftOf, glowOf, orderOf, type Fly } from "./swarm";

/** As cores que existem de verdade nos vaga-lumes, do verde ao âmbar. */
export const LIGHTS = ["#dcff5c", "#ffcf52", "#9dff7a", "#ffa94d", "#7dffc8", "#fff3a1"] as const;

/** Um vaga-lume na tela. */
export type Seen = { id: string; fly: Fly; mine: boolean; seat: number; label: string; /** Caiu, e está voltando. */ lost?: boolean };
type Options = { now(): number; flies(): readonly Seen[]; foot(): number; still: boolean; font: string };

const hash = (text: string) => [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);
const TAU = Math.PI * 2;
const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
/** Duas cores misturadas, com transparência. Feito à mão: nem todo navegador aceita `color-mix` no desenho. */
const mix = (one: string, two: string, part: number, alpha = 1) => {
  const [a, b] = [rgb(one), rgb(two)];
  return `rgba(${a.map((value, at) => Math.round(value + (b[at] - value) * part)).join(", ")}, ${alpha})`;
};

/** Uma bola de luz pronta, para não fazer a conta do degradê a cada quadro. */
function ballOf(tint: string, core: number) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 128, height: 128 });
  const c = canvas.getContext("2d")!;
  const ball = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  ball.addColorStop(0, mix(tint, "#ffffff", core));
  ball.addColorStop(0.12, tint);
  for (const at of [0.25, 0.4, 0.6, 0.8]) ball.addColorStop(at, mix(tint, tint, 0, (1 - at) ** 2.6 * 0.88));
  ball.addColorStop(1, mix(tint, tint, 0, 0));
  c.fillStyle = ball;
  c.fillRect(0, 0, 128, 128);
  return canvas;
}

/** O clarão em volta: sem miolo, para não desenhar um disco no ar. */
function haloOf(tint: string) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 160, height: 160 });
  const c = canvas.getContext("2d")!;
  const ball = c.createRadialGradient(80, 80, 0, 80, 80, 80);
  for (let at = 0; at <= 1; at += 0.1) ball.addColorStop(Math.min(1, at), mix(tint, tint, 0, (1 - Math.min(1, at)) ** 2.3 * 0.72));
  c.fillStyle = ball;
  c.fillRect(0, 0, 160, 160);
  return canvas;
}

/** O bicho, virado para a direita, com o corpo de comprimento 1 em volta do zero. `open` abre as asas. */
function drawFly(c: CanvasRenderingContext2D, { tint, glow, open, beat }: { tint: string; glow: number; open: number; beat: number }) {
  const fill = (colour: string, draw: () => void) => {
    c.fillStyle = colour;
    c.beginPath();
    draw();
    c.fill();
  };
  // As asas de trás só existem batendo.
  if (open > 0.05)
    for (const side of [-1, 1]) {
      c.globalAlpha = 0.22 * open;
      for (let ghost = 0; ghost < 3; ghost++) fill("#d9f2e6", () => c.ellipse(-0.08, side * 0.1 - 0.34, 0.5, 0.15, side * 0.25 - 0.9 + Math.sin(beat + ghost * 1.9) * 0.7, 0, 7));
      c.globalAlpha = 1;
    }
  c.strokeStyle = "#1a1208";
  c.lineWidth = 0.028;
  c.lineCap = "round";
  c.beginPath();
  for (const [x, reach] of [[0.2, 0.13], [0.06, 0.02], [-0.08, -0.12]]) {
    c.moveTo(x, 0.08);
    c.quadraticCurveTo(x + reach * 0.5, 0.2, x + reach, 0.28 - open * 0.06);
  }
  c.stroke();
  // A barriga e, no fim dela, a lanterna.
  fill("#241a0e", () => c.ellipse(-0.1, 0.03, 0.4, 0.13, 0.03, 0, 7));
  for (const [x, wide] of [[-0.25, 0.1], [-0.38, 0.09]]) fill(mix("#5c5a2a", tint, 0.18 + glow * 0.82), () => c.ellipse(x, 0.045, wide * 0.62, wide * 1.12, 0.05, 0, 7));
  // As asas duras: fechadas, cobrem as costas; voando, sobem.
  c.save();
  c.translate(0.14, -0.03);
  c.rotate(open * 0.75);
  fill("#17110b", () => {
    c.moveTo(0.04, 0.03);
    c.bezierCurveTo(-0.02, -0.17, -0.42, -0.17, -0.58, 0.03);
    c.bezierCurveTo(-0.38, 0.06, -0.12, 0.07, 0.04, 0.03);
  });
  c.strokeStyle = "#d8b65a";
  c.lineWidth = 0.02;
  c.beginPath();
  c.moveTo(0, -0.05);
  c.bezierCurveTo(-0.12, -0.13, -0.4, -0.12, -0.55, 0.02);
  c.stroke();
  c.restore();
  // O escudo com a mancha vermelha, a cabeça e as antenas.
  c.strokeStyle = "#17110b";
  c.lineWidth = 0.022;
  c.beginPath();
  c.moveTo(0.4, -0.03);
  c.quadraticCurveTo(0.52, -0.2, 0.66, -0.17);
  c.moveTo(0.4, -0.02);
  c.quadraticCurveTo(0.56, -0.12, 0.68, -0.06);
  c.stroke();
  fill("#17110b", () => c.ellipse(0.37, 0.02, 0.08, 0.075, 0, 0, 7));
  fill("#e9d9a0", () => c.ellipse(0.24, -0.01, 0.1, 0.12, 0.3, 0, 7));
  for (const side of [-1, 1]) fill("#d0533a", () => c.ellipse(0.24 - side * 0.018, -0.01 + side * 0.055, 0.058, 0.03, 0.34, 0, 7));
  fill("#17110b", () => c.ellipse(0.24, -0.01, 0.086, 0.022, 0.3, 0, 7));
  fill("#fff8d8", () => c.arc(0.4, -0.005, 0.014, 0, 7));
}

export function mountNight(host: HTMLElement, { now, flies, foot, still, font }: Options) {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d", { alpha: false })!;
  const pool = document.createElement("canvas");
  const p = pool.getContext("2d")!;
  /** A foto de longa exposição: só a luz, somada desde o começo. */
  const film = document.createElement("canvas");
  const q = film.getContext("2d")!;
  host.append(canvas);
  const white = ballOf("#ffffff", 0);
  const balls = LIGHTS.map((tint) => ballOf(tint, 0.75));
  const halos = LIGHTS.map(haloOf);
  let field: Field | null = null;
  let [width, height, sharp, covered] = [1, 1, 1, 0];
  let order = 0;
  let last: { id: string; x: number; y: number; size: number; tint: number }[] = [];
  /** Quando cada um apareceu, e o quanto de cada um já se vê. */
  const shown = new Map<string, number>();
  /** O povo lá longe: posição, tamanho, atraso de cada um, e a cor. */
  const crowd = Array.from({ length: 110 }, (_, at) => {
    const random = (turn: number) => ((Math.sin((at + 1) * 127.1 + turn * 311.7) * 43758.5453) % 1 + 1) % 1;
    return { x: random(1), y: random(2), size: random(3), start: (random(4) - 0.5) * 5.6, tint: Math.floor(random(5) * 3), sway: random(6) * TAU };
  });

  const draft = () => {
    if (!host.clientWidth || !host.clientHeight) return;
    covered = foot();
    field = paintField(width, height, Math.max(height * 0.45, Math.min(height, covered)), sharp);
  };
  const size = () => {
    sharp = Math.min(2, devicePixelRatio) * grain() * [1, 0.75, 0.55][level];
    Object.assign(canvas, { width: Math.round(width * sharp), height: Math.round(height * sharp) });
    Object.assign(pool, { width: Math.round((width * sharp) / 2), height: Math.round((height * sharp) / 2) });
    Object.assign(film, { width: Math.round(width), height: Math.round(height) });
    draft();
  };
  let level = 0;
  const unsize = onSize(host, (wide, high) => {
    [width, height] = [wide, high];
    size();
  });

  const placeOf = ({ id, mine, fly, seat }: Seen, time: number, others: number) => {
    const { perch, horizon } = field!;
    const big = Math.min(1.25, Math.max(0.7, Math.min(width / 900, height / 800)));
    const seed = hash(id);
    // Depois de um susto ele dá voltas no ar e vai se acalmando.
    const since = Math.max(0, time - fly.since) / 1000;
    const wild = still ? 0 : Math.exp(-since / 1.7);
    const spin = since * 3.1 + (seed % 7);
    const [loopX, loopY] = [Math.cos(spin) * wild * 150 * big, (Math.sin(spin * 1.3) * 0.6 - 0.5) * wild * 130 * big];
    if (mine) {
      const perched = Math.max(0, 1 - wild * 6);
      return { x: perch.x + loopX, y: perch.y - 7 * big + loopY, size: 84 * big, angle: -0.42 * perched + Math.sin(spin) * 0.5 * (1 - perched), flip: Math.cos(spin + 1.5) < 0 && perched < 0.5, open: 1 - perched };
    }
    const slot = (seat + 0.5) / Math.max(1, others);
    const calm = still ? 0 : 1;
    const sway = (one: number, two: number) => calm * (Math.sin((time / 1000) * one + seed) + Math.sin((time / 1000) * two + seed * 1.7) * 0.6);
    // Uns mais perto, outros mais longe, e nenhum na minha frente.
    const near = ((seed >> 3) % 100) / 100;
    const gapX = slot < 0.5 ? slot * 0.84 + 0.06 : slot * 0.84 + 0.1;
    return { x: width * gapX + sway(0.31, 0.53) * 26 * big + loopX, y: horizon * (0.5 + ((seat * 37) % 100) / 210) + sway(0.43, 0.71) * 17 * big + loopY, size: (34 + near * 20) * big, angle: sway(0.43, 0.61) * 0.12 - 0.15, flip: Math.cos((time / 1000) * 0.31 + seed) < 0, open: 1 };
  };

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = Math.min(2, next);
      size();
    },
    step(seconds, clock) {
      if (!field) return;
      if (Math.abs(foot() - covered) > 6) draft();
      const time = now();
      const all = flies();
      const drifts = all.map(({ fly }) => driftOf(fly, time));
      order += (orderOf(drifts) - order) * Math.min(1, seconds * 3);
      // Com menos movimento, o brilho respira em metade do ritmo e nunca apaga de todo.
      const shine = (drift: number) => (still ? 0.45 + 0.35 * glowOf(time, drift, 2000) : 0.05 + 0.95 * glowOf(time, drift));
      const others = all.filter(({ mine }) => !mine).length;
      let seat = 0;
      const placed = all.map((one, at) => {
        const grown = Math.min(1, (shown.get(one.id) ?? 0) + seconds / 1.4);
        shown.set(one.id, grown);
        return { ...one, ...placeOf({ ...one, seat: one.mine ? 0 : seat++ }, time, others), glow: shine(drifts[at]) * grown * (one.lost ? 0.25 : 1), grown, tint: one.seat % LIGHTS.length };
      });
      for (const id of shown.keys()) if (!all.some((one) => one.id === id)) shown.delete(id);
      last = placed.map(({ id, x, y, size: big, tint }) => ({ id, x, y, size: big, tint }));

      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.drawImage(field.night, 0, 0, canvas.width, canvas.height);

      /** O que a luz alcança de uma folha já iluminada. */
      const reveal = (sheet: HTMLCanvasElement, reach: number, strength: number, more = 0) => {
        p.setTransform(1, 0, 0, 1, 0, 0);
        p.globalCompositeOperation = "source-over";
        p.globalAlpha = 1;
        p.clearRect(0, 0, pool.width, pool.height);
        p.setTransform(sharp / 2, 0, 0, sharp / 2, 0, 0);
        for (const { x, y, size: big, glow } of placed) {
          const wide = big * reach;
          p.globalAlpha = Math.min(1, glow * strength);
          p.drawImage(white, x - wide, y - wide * 0.8, wide * 2, wide * 1.6);
        }
        // Com todos juntos, o campo inteiro se acende de leve.
        if (more > 0.01) {
          p.globalAlpha = more;
          p.drawImage(white, -width * 0.3, field!.horizon - height * 0.35, width * 1.6, height * 0.9);
        }
        p.setTransform(1, 0, 0, 1, 0, 0);
        p.globalAlpha = 1;
        p.globalCompositeOperation = "source-in";
        p.drawImage(sheet, 0, 0, pool.width, pool.height);
        c.drawImage(pool, 0, 0, canvas.width, canvas.height);
      };
      const choir = Math.max(0, (order - 0.9) / 0.1);
      reveal(field.lit, 5.2, 0.85, choir * choir * 0.85 * shine(0));

      c.setTransform(sharp, 0, 0, sharp, 0, 0);
      c.globalCompositeOperation = "lighter";
      // O povo lá longe copia o grupo: fora do tempo enquanto ele briga, em onda quando ele se entende.
      for (const one of crowd) {
        const [x, y] = [one.x * width + (still ? 0 : Math.sin(time / 1900 + one.sway) * 7), field.horizon * 0.76 + one.y ** 1.4 * (height - field.horizon) * 0.5];
        const away = Math.hypot(one.x - 0.5, one.y * 0.3);
        const light = shine(one.start * (1 - order ** 3) + away * 1.5);
        const wide = (2.5 + one.size * 4 + one.y * 9) * (0.7 + choir * 0.9);
        c.globalAlpha = light * (0.3 + choir * 0.6);
        c.drawImage(balls[one.tint], x - wide, y - wide, wide * 2, wide * 2);
      }
      for (const { x, y, size: big, glow, tint } of placed) {
        const wide = Math.max(big, 62) * (1.7 + glow * 0.9 + choir * 0.8);
        c.globalAlpha = glow * 0.9;
        c.drawImage(halos[tint], x - wide, y - wide, wide * 2, wide * 2);
      }
      const body = ({ x, y, size: big, angle, flip, open, glow, tint, grown }: (typeof placed)[number]) => {
        c.save();
        c.globalAlpha = grown;
        c.globalCompositeOperation = "source-over";
        c.translate(x, y);
        c.scale(flip ? -big : big, big);
        c.rotate(angle);
        drawFly(c, { tint: LIGHTS[tint], glow, open, beat: clock / 19 });
        // A lanterna em si, mais clara do que tudo.
        c.globalCompositeOperation = "lighter";
        c.globalAlpha = Math.min(1, glow * 1.1) * grown;
        c.drawImage(balls[tint], -0.31 - 0.42, 0.045 - 0.42, 0.84, 0.84);
        c.restore();
      };
      placed.filter(({ mine }) => !mine).forEach(body);
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(field.front, 0, 0, canvas.width, canvas.height);
      reveal(field.frontLit, 2.7, 1, choir * 0.12 * shine(0));
      c.setTransform(sharp, 0, 0, sharp, 0, 0);
      placed.filter(({ mine }) => mine).forEach((one) => {
        body(one);
        c.globalCompositeOperation = "lighter";
        c.globalAlpha = one.glow * 0.42;
        c.drawImage(halos[one.tint], one.x - one.size * 2.6, one.y - one.size * 2.6, one.size * 5.2, one.size * 5.2);
      });

      // Quem é cada um: o nome da parte, ao lado da luz dela.
      c.globalCompositeOperation = "source-over";
      c.textAlign = "center";
      c.font = `500 15px ${font}`;
      for (const { x, y, size: big, label, grown, lost } of placed) {
        if (!label) continue;
        c.globalAlpha = grown * (lost ? 0.5 : 0.92);
        const [tx, ty] = [Math.min(width - 60, Math.max(60, x)), y + big * 0.42 + 20];
        c.lineWidth = 4;
        c.strokeStyle = "rgba(2, 8, 8, 0.75)";
        c.strokeText(label, tx, ty);
        c.fillStyle = "#f2f7dc";
        c.fillText(label, tx, ty);
      }
      c.globalAlpha = 1;

      q.globalCompositeOperation = "lighter";
      for (const { x, y, size: big, glow, tint } of placed) {
        q.globalAlpha = Math.min(1, glow ** 2 * seconds * 2.4);
        q.drawImage(balls[tint], x - big * 0.24, y - big * 0.24, big * 0.48, big * 0.48);
      }
      const told = order > 0.985 ? "junto" : order > 0.8 ? "quase" : "solto";
      if (host.dataset.order !== told) host.dataset.order = told;
      if (host.dataset.flies !== String(all.length)) host.dataset.flies = String(all.length);
    },
  });

  return {
    /** Quem está debaixo do dedo. */
    near(x: number, y: number) {
      let best: { id: string; far: number } | null = null;
      for (const one of last) {
        const far = Math.hypot(one.x - x, one.y - y) / Math.max(44, one.size * 0.8);
        if (far < 1 && (!best || far < best.far)) best = { id: one.id, far };
      }
      return best?.id ?? null;
    },
    /** O caminho da luz desde o começo, como em uma foto de longa exposição. */
    photo() {
      const shot = Object.assign(document.createElement("canvas"), { width: field!.night.width, height: field!.night.height });
      const s = shot.getContext("2d")!;
      s.drawImage(field!.night, 0, 0);
      s.globalAlpha = 0.34;
      s.drawImage(field!.lit, 0, 0);
      s.globalAlpha = 1;
      s.globalCompositeOperation = "lighter";
      const scale = shot.width / width;
      for (const { x, y, size: big, tint } of last) {
        const wide = Math.max(big, 62) * 3.2 * scale;
        s.globalAlpha = 0.5;
        s.drawImage(halos[tint], x * scale - wide, y * scale - wide, wide * 2, wide * 2);
      }
      s.globalAlpha = 0.5;
      for (const one of crowd) {
        const wide = (3 + one.size * 4 + one.y * 9) * scale;
        s.drawImage(balls[one.tint], one.x * shot.width - wide, (field!.horizon * 0.76 + one.y ** 1.4 * (height - field!.horizon) * 0.5) * scale - wide, wide * 2, wide * 2);
      }
      s.globalAlpha = 1;
      s.drawImage(film, 0, 0, shot.width, shot.height);
      s.filter = `blur(${Math.round(shot.width / 110)}px)`;
      s.drawImage(film, 0, 0, shot.width, shot.height);
      s.filter = "none";
      s.globalCompositeOperation = "source-over";
      s.drawImage(field!.front, 0, 0);
      return shot;
    },
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
export type NightView = ReturnType<typeof mountNight>;
