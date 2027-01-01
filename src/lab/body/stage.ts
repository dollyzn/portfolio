import { createLoop, onSize } from "../loop";
import { FLOOR, type Body, type Spot } from "./pose";

export type Paint = { page: string; sun: string; floor: string; /** Do corpo de agora até o eco mais antigo. */ body: readonly string[]; /** As mesmas, depois da virada. */ party: { page: string; sun: string; floor: string; body: readonly string[] } };
export type Look = {
  body: Body;
  /** De 0 a 1, onde a pessoa está na tela. */
  x: number;
  energy: number;
  /** De 0 a 1, a subida com os braços no alto. */
  rise: number;
  /** Em tempos, ou vazio sem música. */
  beat: number | null;
  /** De 1 a 0, a festa depois da virada. */
  party: number;
  /** Segundos desde a virada. */
  since: number;
};

const TAU = Math.PI * 2;
/** Quantos ecos em cada nível de qualidade. */
const ECHOES = [13, 9, 6];
/** O raio de cada junta, na medida do corpo: é o que faz o recorte de papel. */
const LIMBS: readonly (readonly [from: keyof Body, thick: number, to: keyof Body, thin: number])[] = [
  ["shoulderL", 0.15, "elbowL", 0.105],
  ["elbowL", 0.105, "wristL", 0.075],
  ["shoulderR", 0.15, "elbowR", 0.105],
  ["elbowR", 0.105, "wristR", 0.075],
  ["hipL", 0.235, "kneeL", 0.15],
  ["kneeL", 0.15, "ankleL", 0.085],
  ["hipR", 0.235, "kneeR", 0.15],
  ["kneeR", 0.15, "ankleR", 0.085],
];

/** Um membro que afina: dois círculos e as tangentes entre eles. */
function taper(path: Path2D, a: Spot, wide: number, b: Spot, slim: number) {
  const far = Math.hypot(b.x - a.x, b.y - a.y);
  if (far < Math.abs(wide - slim) + 0.001) return path.arc(a.x, a.y, Math.max(wide, slim), 0, TAU);
  const way = Math.atan2(b.y - a.y, b.x - a.x);
  const open = Math.acos((wide - slim) / far);
  path.moveTo(a.x + Math.cos(way + open) * wide, a.y + Math.sin(way + open) * wide);
  path.arc(a.x, a.y, wide, way + open, way - open + TAU);
  path.arc(b.x, b.y, slim, way - open, way + open);
  path.closePath();
}

/** A silhueta inteira, com mãos, pés e cabeça. */
function cutout(body: Body) {
  const path = new Path2D();
  for (const [from, wide, to, slim] of LIMBS) taper(path, body[from], wide, body[to], slim);
  const { shoulderL, shoulderR, hipL, hipR, head } = body;
  const waist = { x: (hipL.x + hipR.x) / 2 * 0.62 + ((shoulderL.x + shoulderR.x) / 2) * 0.38, y: hipL.y * 0.62 + shoulderL.y * 0.38 };
  const chest = { x: (shoulderL.x + shoulderR.x) / 2, y: (shoulderL.y + shoulderR.y) / 2 };
  const middle = { x: (hipL.x + hipR.x) / 2, y: (hipL.y + hipR.y) / 2 };
  for (const shoulder of [shoulderL, shoulderR]) taper(path, shoulder, 0.15, waist, 0.2);
  taper(path, { x: chest.x, y: chest.y + 0.14 }, 0.22, waist, 0.21);
  for (const hip of [hipL, hipR]) taper(path, waist, 0.2, hip, 0.235);
  taper(path, waist, 0.2, middle, 0.25);
  taper(path, { x: chest.x, y: chest.y + 0.05 }, 0.24, { x: head.x * 0.7 + chest.x * 0.3, y: head.y * 0.7 + chest.y * 0.3 }, 0.09);
  // A cabeça inclina com o pescoço.
  const tilt = Math.atan2(head.x - chest.x, chest.y - head.y);
  path.moveTo(head.x + 0.2, head.y);
  path.ellipse(head.x, head.y - 0.03, 0.185, 0.245, tilt, 0, TAU);
  for (const [elbow, wrist] of [[body.elbowL, body.wristL], [body.elbowR, body.wristR]]) {
    const far = Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y) || 1;
    const way = { x: (wrist.x - elbow.x) / far, y: (wrist.y - elbow.y) / far };
    taper(path, wrist, 0.075, { x: wrist.x + way.x * 0.17, y: wrist.y + way.y * 0.17 }, 0.06);
  }
  for (const [ankle, out] of [[body.ankleL, -1], [body.ankleR, 1]] as const) taper(path, { x: ankle.x, y: ankle.y - 0.01 }, 0.085, { x: ankle.x + out * 0.24, y: ankle.y + 0.045 }, 0.05);
  return path;
}

export function mountStage(host: HTMLElement, { paint: first, still, look }: { paint: Paint; still: boolean; look(seconds: number): Look }) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const paint = canvas.getContext("2d")!;
  let colours = first;
  let [width, height, sharp] = [1, 1, 1];
  let [top, foot] = [72, 0.24];
  let clock = 0;
  let count = still ? 5 : ECHOES[0];
  let spread = 0;
  let burst = 0;
  let past: { at: number; path: Path2D; x: number }[] = [];

  const unsize = onSize(host, (across, down) => {
    [width, height] = [across, down];
    sharp = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(across * sharp);
    canvas.height = Math.round(down * sharp);
  });
  /** Onde fica o quadril de repouso e quanto mede um tronco. */
  const frame = () => {
    const ground = height * (1 - foot) - 14;
    const unit = Math.min((ground - top) / 4.35, width / 3.5);
    return { ground, unit, y: ground - (FLOOR + 0.09) * unit };
  };

  const scene = (set: { page: string; sun: string; floor: string; body: readonly string[] }, { x, rise, beat, energy }: Look) => {
    const { ground, unit, y } = frame();
    paint.fillStyle = set.page;
    paint.fillRect(0, 0, width, height);
    // O sol sobe com os braços e pulsa de leve no tempo.
    const pulse = beat === null || still ? 0 : Math.exp(-(beat % 1) * 5) * 0.03 * Math.min(1, energy * 2);
    paint.fillStyle = set.sun;
    paint.beginPath();
    paint.arc(width / 2, ground - unit * (1.55 + rise * 1), unit * (1.72 + rise * 0.55 + pulse * 1.72), 0, TAU);
    paint.fill();
    paint.fillStyle = set.floor;
    paint.fillRect(0, ground, width, height - ground);
    const last = Math.min(count, past.length ? count : 0);
    for (let echo = last - 1; echo >= 0; echo--) {
      // Cada eco é o corpo de um instante atrás. Parado, todos cabem no mesmo recorte.
      const then = clock - echo * spread;
      let index = past.length - 1;
      while (index > 0 && past[index].at > then) index--;
      const old = past[index];
      const part = echo / Math.max(1, count - 1);
      const grow = 1 + burst * part * 0.9;
      paint.save();
      paint.translate(width * old.x + (x - old.x) * 0, y - rise * echo * unit * 0.075);
      // Cresce a partir do chão, e não do quadril.
      paint.translate(0, FLOOR * unit);
      paint.scale(unit * grow, unit * grow * (1 + rise * part * 0.1));
      paint.translate(0, -FLOOR);
      const at = part * (set.body.length - 1);
      const near = Math.floor(at);
      paint.lineJoin = "round";
      paint.strokeStyle = set.page;
      paint.lineWidth = 0.045;
      if (echo < last - 1) paint.stroke(old.path);
      paint.fillStyle = `color-mix(in oklab, ${set.body[near]}, ${set.body[Math.min(set.body.length - 1, near + 1)]} ${Math.round((at - near) * 100)}%)`;
      paint.fill(old.path);
      paint.restore();
    }
  };

  const loop = createLoop({
    levels: 3,
    onLevel: (level) => void (count = Math.min(count, ECHOES[level])),
    step(seconds) {
      clock += seconds;
      const now = look(seconds);
      burst = still ? 0 : Math.exp(-now.since * 2.4) * (now.since < 4 ? 1 : 0);
      spread += ((still ? 0.05 : 0.018 + 0.062 * Math.min(1, now.energy * 1.5) + burst * 0.03) - spread) * (1 - Math.exp(-seconds * 4));
      past.push({ at: clock, path: cutout(now.body), x: now.x });
      const oldest = clock - count * 0.12;
      while (past.length > 2 && past[1].at < oldest) past.shift();
      paint.setTransform(sharp, 0, 0, sharp, 0, 0);
      const { ground, unit } = frame();
      const reach = Math.hypot(width, height);
      // A cor da festa abre como uma onda a partir de quem dança, e se fecha no fim.
      const open = still ? (now.party > 0.02 ? 1 : 0) : Math.min(1, now.since * 1.5) * Math.min(1, now.party * 10);
      if (open < 1) scene(colours, now);
      if (open > 0) {
        paint.save();
        if (open < 1) {
          paint.beginPath();
          paint.arc(width * now.x, ground - unit * 2, open ** 1.5 * reach, 0, TAU);
          paint.clip();
        }
        scene(colours.party, now);
        paint.restore();
      }
    },
  });
  return {
    canvas,
    paint: (next: Paint) => void (colours = next),
    /** Quanto do pé da tela os botões ocupam. */
    raise: (part: number) => void (foot = part),
    /** Do ponto na tela para a medida do corpo, com o zero no quadril. */
    spot(left: number, up: number, x: number): Spot {
      const box = host.getBoundingClientRect();
      const { unit, y } = frame();
      return { x: (left - box.left - width * x) / unit, y: (up - box.top - y) / unit };
    },
    get top() {
      return top;
    },
    set top(value: number) {
      top = value;
    },
    stop() {
      loop.stop();
      unsize();
      past = [];
      canvas.remove();
    },
  };
}
export type Stage = ReturnType<typeof mountStage>;
