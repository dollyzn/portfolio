import { createLoop, onSize } from "../loop";
import { createClay, type Clay, type Look } from "./clay";
import { NOTES, REST, type Pose } from "./read";

export type Inks = Clay & { ground: string; ring: string; lit: string };
/** O que o palco mostra neste quadro. */
export type Frame = { pose: Pose; /** A nota, de 0 a 6, e se ela está soando. */ note: number; loud: boolean; /** Em semicolcheias. Vazio sem música. */ beat: number | null; gaze: [number, number] | null };

/** Nitidez do bicho em cada nível, em pontos por ponto da tela, e o lado máximo. */
const SHARP = [1, 0.7, 0.45] as const;
const BIGGEST = [1040, 660, 400] as const;

/** O bicho no meio de sete arcos, um para cada nota. */
export function mountStage(host: HTMLElement, { inks, still, space, frame }: { inks: Inks; still: boolean; /** O espaço livre, em pixels. */ space(): { top: number; bottom: number }; frame(seconds: number): Frame }) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const paint = canvas.getContext("2d")!;
  const trail = document.createElement("canvas");
  const haze = trail.getContext("2d")!;
  const clay = createClay(inks);
  let colours = inks;
  let level = matchMedia("(pointer: coarse)").matches ? 1 : 0;
  let [width, height, sharp] = [1, 1, 1];
  let side = 1;
  let middle = 0;
  let checked = 0;
  let clock = 0;
  const look: Look = { ...REST, lids: [0, 0], gaze: [0, 0], horns: [0, 0], hop: 0, time: 0 };
  const swing = { x: 0, y: 0, vx: 0, vy: 0 };
  const lights = NOTES.map(() => 0);
  let blink = 2;

  const arrange = () => {
    const { top, bottom } = space();
    const tall = Math.max(200, bottom - top);
    // O quadro tem sobra para os chifres e o rastro: o rosto ocupa uns três quartos dele.
    side = Math.min(width * 1.34, tall * 1.34);
    middle = top + tall * 0.54;
    clay.size(Math.min(side * Math.min(2, devicePixelRatio) * SHARP[level], BIGGEST[level]));
    trail.width = trail.height = Math.round(Math.min(side, 420));
  };
  const unsize = onSize(host, (wide, high) => {
    [width, height] = [wide, high];
    sharp = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(wide * sharp);
    canvas.height = Math.round(high * sharp);
    arrange();
  });

  const loop = createLoop({
    levels: SHARP.length,
    onLevel() {
      level = Math.min(SHARP.length - 1, level + 1);
      arrange();
    },
    step(seconds) {
      clock += seconds;
      if (clock - checked > 0.4) {
        checked = clock;
        const { top, bottom } = space();
        if (Math.abs(top + Math.max(200, bottom - top) * 0.54 - middle) > 2) arrange();
      }
      const { pose, note, loud, beat, gaze } = frame(seconds);
      // A massinha tem peso: segue a careta rápido, mas não de estalo.
      const ease = (from: number, to: number, pace: number) => from + (to - from) * (1 - Math.exp(-seconds * pace));
      look.mouth = ease(look.mouth, pose.mouth, 26);
      look.wide = ease(look.wide, pose.wide, 16);
      look.brow = ease(look.brow, pose.brow, 20);
      look.tilt = ease(look.tilt, pose.tilt, 14);
      // Ele também pisca sozinho, para não parecer parado.
      blink -= seconds;
      if (blink < -0.16) blink = 2.4 + Math.random() * 3;
      const own = blink < 0 ? Math.sin((-blink / 0.16) * Math.PI) : 0;
      look.lids = [0, 1].map((at) => ease(look.lids[at], Math.max(pose.lids[at], still ? 0 : own), 34)) as [number, number];
      const [gx, gy] = gaze ?? [Math.sin(clock * 0.5) * 0.25, Math.sin(clock * 0.37) * 0.15];
      look.gaze = [ease(look.gaze[0], gx, 7), ease(look.gaze[1], gy, 7)];
      const pulse = beat === null || still ? 0 : Math.max(0, 1 - ((((beat % 4) + 4) % 4) / 4) * 2.4);
      look.hop = ease(look.hop, pulse, 30);
      // Os chifres são uma mola presa na cabeça.
      const pull = { x: -look.tilt * 0.2 - look.gaze[0] * 0.06, y: look.brow * 0.05 - look.hop * 0.07 };
      for (const axis of ["x", "y"] as const) {
        const speed = axis === "x" ? "vx" : "vy";
        swing[speed] += ((pull[axis] - swing[axis]) * 210 - swing[speed] * 9) * seconds;
        swing[axis] += swing[speed] * seconds;
      }
      look.horns = still ? [0, 0] : [swing.x, swing.y];
      look.time = clock;
      clay.draw(look);

      paint.setTransform(sharp, 0, 0, sharp, 0, 0);
      paint.fillStyle = colours.ground;
      paint.fillRect(0, 0, width, height);
      // Sete arcos atrás da cabeça: a sobrancelha sobe, a luz vai para fora.
      const inner = side * 0.34;
      const gap = Math.max(13, Math.min(30, (Math.hypot(width, height) * 0.5 - inner * 0.6) / NOTES.length));
      paint.lineCap = "round";
      NOTES.forEach((_, at) => {
        lights[at] = ease(lights[at], at === note ? (loud ? 1 : 0.45) : 0, at === note ? 30 : 5);
        paint.beginPath();
        paint.arc(width / 2, middle + side * 0.05, inner + gap * at, Math.PI * 1.08, Math.PI * 1.92);
        paint.strokeStyle = colours.ring;
        paint.lineWidth = gap * 0.34;
        paint.stroke();
        if (lights[at] < 0.02) return;
        paint.globalAlpha = Math.min(1, lights[at]);
        paint.strokeStyle = colours.lit;
        paint.lineWidth = gap * (0.34 + lights[at] * 0.5);
        paint.stroke();
        paint.globalAlpha = 1;
      });

      const [left, top] = [width / 2 - side / 2, middle - side / 2];
      const echo = Math.max(0, look.tilt);
      const chop = Math.max(0, -look.tilt);
      // Inclinar para um lado deixa um rastro, como o eco.
      if (echo > 0.04 && !still) {
        haze.globalCompositeOperation = "destination-out";
        haze.globalAlpha = Math.min(1, seconds * (7 - echo * 4.5));
        haze.fillRect(0, 0, trail.width, trail.height);
        haze.globalCompositeOperation = "copy";
        haze.globalAlpha = 1;
        // O rastro anda para trás de quem inclina.
        haze.drawImage(trail, -trail.width * seconds * 0.62, -trail.width * seconds * 0.06);
        haze.globalCompositeOperation = "source-over";
        haze.globalAlpha = 0.5;
        haze.drawImage(clay.canvas, 0, 0, trail.width, trail.height);
        haze.globalAlpha = 1;
        // Ele some antes de bater na borda.
        haze.globalCompositeOperation = "destination-in";
        const fade = haze.createLinearGradient(0, 0, trail.width * 0.3, 0);
        fade.addColorStop(0, "transparent");
        fade.addColorStop(1, "#000");
        haze.fillStyle = fade;
        haze.fillRect(0, 0, trail.width, trail.height);
        haze.globalCompositeOperation = "source-over";
        paint.globalAlpha = Math.min(0.75, echo * 1.2);
        paint.drawImage(trail, left, top, side, side);
        paint.globalAlpha = 1;
      }
      // Para o outro, ele é fatiado junto com o som.
      const cut = chop > 0.04 && !still && beat !== null ? chop * (((beat % 1) + 1) % 1 > 0.5 ? 1 : 0.15) : chop > 0.04 && !still ? chop * 0.5 : 0;
      const slices = cut ? 9 : 1;
      for (let at = 0; at < slices; at++) {
        const shift = cut ? (at % 2 ? 1 : -1) * cut * side * 0.055 : 0;
        const tall = clay.canvas.height / slices;
        paint.drawImage(clay.canvas, 0, tall * at, clay.canvas.width, tall, left + shift, top + (side / slices) * at, side, side / slices + 0.6);
      }
    },
  });

  return {
    paint(next: Inks) {
      colours = next;
      clay.paint(next);
    },
    /** Onde um ponto da tela cai, medido a partir do rosto: de -1 a 1 para cada lado. */
    spot: (x: number, y: number) => [Math.max(-1, Math.min(1, (x - width / 2) / (side * 0.33))), Math.max(-1, Math.min(1, (y - middle) / (side * 0.33)))] as [number, number],
    stop() {
      loop.stop();
      unsize();
      clay.stop();
      canvas.remove();
    },
  };
}
export type StageView = ReturnType<typeof mountStage>;
