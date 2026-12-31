import { createLoop, onSize } from "../loop";
import { advance, boxOf, cornersOf, holds, type Box, type Room } from "./physics";
import type { Look } from "./looks";
import type { createSounds } from "./sounds";
import { traitOf, type Trait } from "./words";

const { sin, cos, PI, min, max, abs, hypot, exp, random, sign, round } = Math;
const TAU = PI * 2;
const some = (low: number, high: number) => low + random() * (high - low);
const FESTIVE = ["#ff2e93", "#ffb300", "#00b8a9", "#3a6bff", "#8a2be2", "#ff5a1f"];

type Letter = Box & {
  char: string;
  /** Um número só dela, para ninguém se mexer igual. */
  own: number;
  at: number;
  /** O lugar dela na palavra. */
  home: number;
  /** Do canto da caixa até a linha em que se escreve. */
  left: number;
  drop: number;
  scale: number;
  sx: number;
  sy: number;
  skew: number;
  wob: number;
  fade: number;
  phase: number;
  clock: number;
  ink?: string;
};
type Bit = { kind: "dot" | "ring" | "heart" | "text" | "paper" | "smoke" | "streak" | "drop"; x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; ink: string; pull: number; turn: number; spin: number; text?: string };
type Shard = { letter: Letter; path: number[][]; x: number; y: number; vx: number; vy: number; turn: number; spin: number };
type Grain = { x: number; y: number; hx: number; hy: number; vx: number; vy: number; wait: number; rest: boolean };

type Options = {
  font: string;
  look(trait: Trait | "typing"): Look;
  still: boolean;
  sounds: ReturnType<typeof createSounds>;
  /** Onde o rodapé começa: o chão fica logo acima. */
  floorOf(height: number): number;
  /** Uma palavra começou a se comportar. */
  onAct(word: string, trait: Trait): void;
};

/** O palco: segura as letras enquanto a pessoa escreve e solta quando a palavra fica pronta. */
export function mountLetters(host: HTMLElement, { font, look, still, sounds, floorOf, onAct }: Options) {
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 size-full";
  host.append(canvas);
  const pen = canvas.getContext("2d")!;
  const DENSITY = [2, 1.5, 1];
  let [level, width, height, floor, unit] = [0, 1, 1, 1, 100];
  let word = "";
  let trait: Trait | "typing" = "typing";
  let letters: Letter[] = [];
  let leaving: Letter[] = [];
  let bits: Bit[] = [];
  let shards: Shard[] = [];
  let grains: Grain[] = [];
  let cracks: number[][][] = [];
  let since = 0;
  let shake = 0;
  let beat = 0;
  let step = 0;
  const colours = { ...look("typing") };
  let goal = look("typing");
  const mouse = { x: 0, y: 0, vx: 0, vy: 0, on: false, moved: -9 };
  let grab: { letter: Letter; dx: number; dy: number; far: number } | null = null;
  let clock = 0;

  const fit = () => {
    const ratio = min(devicePixelRatio, DENSITY[level]);
    canvas.width = round(width * ratio);
    canvas.height = round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const setFont = (size = unit) => (pen.font = `900 ${size}px ${font}`);

  /** Mede cada letra pela tinta, e não pelo espaço que ela ocupa na linha. */
  const compose = (text: string) => {
    const upper = [...text.toLocaleUpperCase()];
    setFont(100);
    const total = upper.reduce((sum, char) => sum + pen.measureText(char).width, 0);
    unit = min(floor * 0.62, (width * (width < 640 ? 0.9 : 0.84) * 100) / max(130, total));
    setFont();
    let x = width / 2 - (total * unit) / 200;
    return upper.map((char, at): Letter => {
      const ink = pen.measureText(char);
      const [left, right, rise, drop] = [ink.actualBoundingBoxLeft, ink.actualBoundingBoxRight, ink.actualBoundingBoxAscent, ink.actualBoundingBoxDescent];
      const [w, h] = [max(8, left + right), max(8, rise + drop)];
      const home = x - left + w / 2;
      x += ink.width;
      return { ...boxOf(home, floor * 0.52 + unit * 0.36 + drop - h / 2, w / 2, h / 2), char, own: random(), at, home, left, drop, scale: 0, sx: 1, sy: 1, skew: 0, wob: 0, fade: 1, phase: random() * TAU, clock: 0, fixed: true };
    });
  };
  const unsize = onSize(host, (w, h) => {
    const [oldWidth, oldFloor] = [width, floor];
    [width, height] = [w, h];
    floor = floorOf(h);
    fit();
    if (!letters.length) return;
    const next = compose(word);
    letters.forEach((letter, at) => {
      if (!next[at]) return;
      const { x, y, angle, vx, vy } = letter;
      const { hw, hh, left, drop, home } = next[at];
      Object.assign(letter, { hw, hh, left, drop, home, x: letter.fixed ? next[at].x : (x / oldWidth) * w, y: letter.fixed ? next[at].y : (y / oldFloor) * floor, angle, vx, vy });
    });
  });

  const puff = (bit: Partial<Bit> & Pick<Bit, "x" | "y" | "ink">) => {
    if (bits.length < 420) bits.push({ kind: "dot", vx: 0, vy: 0, age: 0, life: 1, size: 6, pull: 0, turn: 0, spin: 0, ...bit });
  };
  const burst = (x: number, y: number, count: number, ink: string, speed: number, extra: Partial<Bit> = {}) => {
    for (let at = 0; at < count; at++) {
      const way = random() * TAU;
      const fast = speed * some(0.3, 1);
      puff({ x, y, ink, vx: cos(way) * fast, vy: sin(way) * fast, life: some(0.5, 1), size: some(3, 9), pull: 900, ...extra });
    }
  };
  const jolt = (amount: number) => {
    if (!still) shake = min(26, max(shake, amount));
  };
  /** Uma letra que está no chão, ou em cima de outra que está. */
  const grounded = (letter: Letter) => abs(letter.vy) < 60 && (cornersOf(letter).some(([, y]) => y > floor - 5) || letters.some((other) => other !== letter && other.y > letter.y && abs(other.x - letter.x) < other.hw + letter.hw && abs(other.y - letter.y) < other.hh + letter.hh + 5));
  const upright = (letter: Letter, force = 9) => (letter.spin += -sin(letter.angle) * force * step);

  // Quem quebra em cacos: linhas do ponto da batida até a borda da letra.
  const smash = (letter: Letter, x: number, y: number) => {
    const [s, c] = [sin(-letter.angle), cos(-letter.angle)];
    const [dx, dy] = [x - letter.x, y - letter.y];
    const centre = [max(-0.8, min(0.8, (dx * c - dy * s) / letter.hw)) * letter.hw, max(-0.8, min(0.8, (dx * s + dy * c) / letter.hh)) * letter.hh];
    const edge = (turn: number) => {
      const [ex, ey] = [cos(turn), sin(turn)];
      const reach = min(ex ? max((sign(ex) * letter.hw * 1.05 - centre[0]) / ex, 0) : 1e9, ey ? max((sign(ey) * letter.hh * 1.05 - centre[1]) / ey, 0) : 1e9);
      return [centre[0] + ex * reach, centre[1] + ey * reach];
    };
    const count = 11;
    const turns = Array.from({ length: count }, (_, at) => ((at + some(-0.35, 0.35)) / count) * TAU);
    turns.forEach((from, at) => {
      const to = at === count - 1 ? turns[0] + TAU : turns[at + 1];
      const [a, b, corner] = [edge(from), edge(to), edge((from + to) / 2)];
      const cut = some(0.35, 0.65);
      const part = (p: number[]) => [centre[0] + (p[0] - centre[0]) * cut, centre[1] + (p[1] - centre[1]) * cut];
      for (const path of [[centre, part(a), part(b)], [part(a), a, corner, b, part(b)]]) {
        const [mx, my] = [0, 1].map((axis) => path.reduce((sum, p) => sum + p[axis], 0) / path.length);
        const way = Math.atan2(my - centre[1], mx - centre[0]) + letter.angle;
        const fast = some(80, 420);
        shards.push({ letter, path: path.map((p) => [p[0] - mx, p[1] - my, p[0], p[1]]), x: letter.x + mx * cos(letter.angle) - my * sin(letter.angle), y: letter.y + mx * sin(letter.angle) + my * cos(letter.angle), vx: cos(way) * fast + letter.vx * 0.3, vy: sin(way) * fast - some(40, 260), turn: letter.angle, spin: some(-7, 7) });
      }
    });
    letter.clock = -1;
    letter.ghost = letter.fixed = true;
    letter.vx = letter.vy = letter.spin = 0;
    sounds.smash();
    jolt(9);
  };
  const crack = (x: number) => {
    if (cracks.length > 16) return;
    for (const way of [-1, 1, some(-0.5, 0.5)]) {
      const line = [[x, floor]];
      let [px, py] = [x, floor];
      for (let at = 0; at < 6; at++) line.push([(px += way * some(8, 34)), (py += some(6, 24))]);
      cracks.push(line);
    }
  };
  /** O tamanho de um grão: menor é mais bonito, mas são mais grãos para mover. */
  const grain = () => max(3.4, (unit / 46) * (level ? 1.5 : 1) * max(1, Math.sqrt(letters.length / 5)));
  /** Transforma a letra em grãos, lendo os pontos pintados dela. */
  const grind = (list: Letter[]) => {
    const sheet = document.createElement("canvas");
    const gap = grain();
    const ink = sheet.getContext("2d", { willReadFrequently: true })!;
    for (const letter of list) {
      sheet.width = max(1, round(letter.hw * 2));
      sheet.height = max(1, round(letter.hh * 2));
      ink.font = `900 ${unit}px ${font}`;
      ink.fillText(letter.char, letter.left, letter.hh * 2 - letter.drop);
      const { data } = ink.getImageData(0, 0, sheet.width, sheet.height);
      for (let row = gap / 2; row < sheet.height; row += gap)
        for (let column = gap / 2; column < sheet.width; column += gap) {
          // Fora do lugar certinho, para parecer areia, e não uma grade.
          const [x, y] = [column + some(-0.6, 0.6) * gap, row + some(-0.6, 0.6) * gap];
          if (data[(max(0, min(sheet.height - 1, round(y))) * sheet.width + max(0, min(sheet.width - 1, round(x)))) * 4 + 3] > 120) {
            const [gx, gy] = [letter.x - letter.hw + x, letter.y - letter.hh + y];
            grains.push({ x: gx, y: gy, hx: gx, hy: gy, vx: 0, vy: 0, wait: 0.45 + (letter.at / list.length) * 1.1 + random() * 0.9 + (1 - y / sheet.height) * 0.7, rest: false });
          }
        }
    }
  };

  let seed: { ink: string; picture: HTMLCanvasElement } | null = null;
  const seedOf = (ink: string) => {
    if (seed?.ink === ink) return seed.picture;
    const picture = Object.assign(document.createElement("canvas"), { width: 16, height: 16 });
    const brush = picture.getContext("2d")!;
    brush.fillStyle = ink;
    brush.arc(8, 8, 7, 0, TAU);
    brush.fill();
    seed = { ink, picture };
    return picture;
  };

  /** O jeito de cada palavra: como começa, o que faz a cada quadro e como reage ao toque. */
  type Act = {
    gravity?: number;
    /** Cai pela altura do palco, e não pelo tamanho da letra: em tela estreita, continua pesado. */
    heavy?: boolean;
    ceiling?: boolean;
    pace?: number;
    box?: Partial<Box>;
    begin?(letter: Letter): void;
    open?(): void;
    each?(letter: Letter, seconds: number): void;
    all?(seconds: number): void;
    hit?(letter: Letter, speed: number, x: number, y: number): void;
    poke?(letter: Letter, x: number, y: number): void;
    under?(): void;
    over?(): void;
  };
  const near = (letter: Letter) => (mouse.on ? hypot(letter.x - mouse.x, letter.y - mouse.y) : 1e9);
  const hop = (letter: Letter, high: number, side = 0) => {
    letter.vy = -high * unit;
    letter.vx += side * unit;
    letter.wob = -5;
  };
  /** Achata ao bater, estica ao subir, e volta tremendo. */
  const squash = (letter: Letter, seconds: number, stiff = 240, tired = 9) => {
    letter.wob += (-(letter.sy - 1) * stiff - letter.wob * tired) * seconds;
    letter.sy = max(0.45, min(1.6, letter.sy + letter.wob * seconds));
    letter.sx = 1 / Math.sqrt(letter.sy);
  };
  let eyes: "calm" | "wide" | "shut" | null = null;
  const surface = (x: number) => floor * 0.56 + sin(x / 90 + clock * 1.7) * 9 + sin(x / 41 - clock * 2.3) * 4;

  const ACTS: Record<Trait, Act> = {
    alive: {
      gravity: 3.6,
      box: { bounce: 0.25 },
      begin: (letter) => (letter.vy = -unit * some(0.4, 1.4)),
      each(letter, seconds) {
        squash(letter, seconds);
        if (since > 0.7) eyes = "calm";
        if (!grounded(letter)) return;
        upright(letter, abs(sin(letter.angle)) > 0.3 ? 60 : 12);
        letter.clock -= seconds;
        // De vez em quando uma pula; perto do cursor, foge ou chega mais perto, conforme o gênio dela.
        const gap = near(letter);
        if (letter.clock < 0) {
          letter.clock = some(1.2, 4.5);
          if (since > 1) hop(letter, some(1.3, 2.6), some(-0.7, 0.7));
        } else if (gap < unit * 0.9 && letter.own > 0.5) hop(letter, 1.5, sign(letter.x - mouse.x) * 0.9);
      },
      poke: (letter) => hop(letter, 3.4, some(-1, 1)),
      hit: (letter, speed) => (letter.wob -= speed / 260),
    },
    feather: {
      gravity: 0,
      box: { bounce: 0, grip: 0.9 },
      begin: (letter) => (letter.vy = -unit * 0.4),
      each(letter, seconds) {
        const resting = grounded(letter);
        letter.clock = resting ? letter.clock + seconds : 0;
        const sway = clock * 1.5 + letter.phase;
        const drag = 1 - exp(-seconds * 2.6);
        letter.vx += (cos(sway) * unit * 0.75 * (resting ? 0 : 1) - letter.vx) * drag;
        letter.vy += (unit * (0.34 + 0.26 * abs(cos(sway))) - letter.vy) * drag;
        if (!resting) letter.spin += (sin(sway) * 0.55 - letter.angle) * 9 * seconds - letter.spin * 3 * seconds;
        // O cursor sopra. Sem ele, uma brisa levanta as que já deitaram.
        const gap = near(letter);
        if (gap < unit * 1.6 && clock - mouse.moved < 0.2) {
          letter.vx += mouse.vx * seconds * 5;
          letter.vy += (mouse.vy * 4 - unit * 7) * seconds;
        } else if (letter.clock > 1.6 + letter.own * 3) letter.vy = -unit * some(1.6, 2.6);
      },
      poke: (letter) => hop(letter, 2.4),
    },
    lead: {
      gravity: 11,
      heavy: true,
      box: { bounce: 0, grip: 0.95, heft: 30 },
      begin: (letter) => {
        letter.fixed = true;
        letter.clock = 0.22 + letter.at * 0.07;
      },
      each(letter, seconds) {
        if (!letter.fixed) return;
        letter.clock -= seconds;
        // Antes de cair, a linha ainda tenta segurar.
        letter.y += seconds * unit * 0.12;
        letter.angle = sin(clock * 60 + letter.phase) * 0.012;
        if (letter.clock < 0) letter.fixed = false;
      },
      hit(letter, speed, x, y) {
        if (speed < 500) return;
        jolt(speed / 95);
        if (y > floor - 12) crack(letter.x + some(-0.5, 0.5) * letter.hw);
        burst(x, floor, 7, goal.ground, 340, { kind: "smoke", size: some(12, 26), pull: -60, life: 0.9 });
      },
      poke: (letter) => {
        letter.vy = -unit * 1.5;
        sounds.hit("lead", 0.2);
      },
      under() {
        pen.strokeStyle = goal.mark;
        pen.lineWidth = 2.5;
        for (const line of cracks) {
          pen.beginPath();
          line.forEach(([x, y], at) => (at ? pen.lineTo(x, y) : pen.moveTo(x, y)));
          pen.stroke();
        }
      },
    },
    ice: {
      gravity: 4,
      box: { bounce: 0.55, grip: 0 },
      begin: (letter) => (letter.vx = (letter.at % 2 ? 1 : -1) * unit * some(1.4, 3)),
      each(letter, seconds) {
        upright(letter, 26);
        letter.spin *= 1 - seconds * 3;
        if (abs(letter.vx) < unit * 0.9) letter.vx += sign(letter.vx || 1) * unit * seconds * 1.4;
        letter.skew += (max(-0.25, min(0.25, -letter.vx / unit / 14)) - letter.skew) * seconds * 6;
        if (grounded(letter) && random() < seconds * 14) puff({ x: letter.x - sign(letter.vx) * letter.hw, y: floor - 2, ink: goal.mark, vx: -letter.vx * 0.2, vy: -some(20, 120), pull: 500, size: some(2, 5), life: 0.5 });
      },
      poke: (letter, x) => (letter.vx = sign(letter.x - x || 1) * unit * 6),
      over() {
        // Um brilho atravessa todas ao mesmo tempo.
        pen.strokeStyle = goal.mark;
        pen.globalAlpha = 0.7;
        pen.lineWidth = max(2, unit / 40);
        for (const letter of letters) {
          pen.beginPath();
          pen.moveTo(letter.x - letter.hw * 0.7, letter.y + letter.hh + 5);
          pen.lineTo(letter.x + letter.hw * 0.7, letter.y + letter.hh + 5);
          pen.stroke();
        }
        pen.globalAlpha = 1;
      },
    },
    spring: {
      gravity: 5.5,
      box: { bounce: 0, grip: 0.9 },
      each(letter, seconds) {
        squash(letter, seconds, 330, 8);
        letter.angle += -sin(letter.angle) * min(1, seconds * 7);
        letter.vx += (letter.home - letter.x) * seconds * 5 - letter.vx * seconds * 3;
        if (grounded(letter) && letter.wob > 0.6) {
          letter.vy = -unit * (2.9 + letter.own * 1.3 + (near(letter) < unit ? 1.6 : 0));
          sounds.hit("spring", 0.12, 0.8 + letter.own * 0.7);
        } else if (grounded(letter) && letter.sy > 0.985 && letter.wob > -0.5) letter.wob = -6;
      },
      hit: (letter) => (letter.wob = -9),
      poke: (letter) => hop(letter, 6),
      under() {
        pen.strokeStyle = goal.ink;
        pen.lineWidth = max(3, unit / 34);
        pen.lineCap = "round";
        for (const { x, y, hh, hw, sy } of letters) {
          const [top, low] = [y + hh * (2 * sy - 1) - (hh * sy - hh), floor];
          const foot = min(floor, y + hh);
          if (low - foot < 6 || top > low) continue;
          pen.beginPath();
          const reach = min(low - foot, unit * 0.8);
          for (let at = 0; at <= 40; at++) {
            const part = at / 40;
            const [px, py] = [x + sin(part * TAU * 4) * hw * 0.5, foot + part * reach];
            if (at) pen.lineTo(px, py);
            else pen.moveTo(px, py);
          }
          pen.stroke();
        }
      },
    },
    balloon: {
      gravity: 0,
      ceiling: true,
      box: { bounce: 0.4, grip: 0.1 },
      begin: (letter) => (letter.clock = letter.own * 0.7),
      each(letter, seconds) {
        if (letter.phase < 0) {
          // Furou: cai, e outro balão enche no lugar.
          letter.ay = unit * 5;
          letter.clock -= seconds;
          if (letter.clock < 0) {
            Object.assign(letter, { phase: random() * TAU, scale: 0.1, x: letter.home, y: floor - letter.hh, angle: 0, vx: 0, vy: 0, clock: 0 });
            letter.ay = 0;
          }
          return;
        }
        if ((letter.clock -= seconds) > 0) return;
        const drag = 1 - exp(-seconds * 1.6);
        const high = unit * 0.95 + (letter.at % 3) * unit * 0.22;
        letter.vy += ((letter.y < high ? 0 : -unit * 0.75) + sin(clock * 1.3 + letter.phase) * unit * 0.12 - letter.vy) * drag;
        letter.vx += ((letter.home - letter.x) * 0.3 + sin(clock * 0.8 + letter.phase) * unit * 0.2 - letter.vx) * drag;
        letter.spin += (sin(clock + letter.phase) * 0.14 - letter.angle) * 12 * seconds - letter.spin * 3 * seconds;
        if (near(letter) < unit * 0.6) letter.vx += sign(letter.x - mouse.x) * unit * 3 * seconds;
      },
      poke(letter) {
        if (letter.phase < 0) return;
        letter.phase = -1;
        letter.clock = 1.6;
        letter.scale = 0.7;
        burst(letter.x, letter.y, 22, goal.ink, 620, { kind: "paper", pull: 700 });
        sounds.pop();
      },
      under() {
        pen.strokeStyle = goal.ground;
        pen.lineWidth = 2;
        for (const { x, y, hh, angle, phase, vx } of letters) {
          if (phase < 0) continue;
          const [sx, sy] = [x - sin(angle) * hh, y + cos(angle) * hh];
          pen.beginPath();
          pen.moveTo(sx, sy);
          pen.bezierCurveTo(sx + sin(clock * 2 + phase) * 16, sy + unit * 0.25, sx - vx * 0.12 - sin(clock * 2 + phase) * 16, sy + unit * 0.5, sx - vx * 0.2, sy + unit * 0.8);
          pen.stroke();
        }
      },
    },
    fire: {
      gravity: 6,
      box: { bounce: 0, grip: 0.9 },
      begin: (letter) => (letter.clock = -0.5 - letter.at * 0.32),
      each(letter, seconds) {
        upright(letter);
        letter.clock += seconds;
        // Queima de cima para baixo, vira cinza e renasce.
        letter.phase = max(0, min(1, letter.clock / 3.4));
        if (letter.clock > 4.6) {
          letter.phase = 0;
          letter.clock = -1.6 - letter.own;
          letter.scale = 0.2;
        }
        if (letter.phase > 0 && letter.phase < 1) {
          const line = letter.y - letter.hh + letter.phase * letter.hh * 2;
          for (let at = 0; at < 2; at++) if (random() < seconds * 70) puff({ x: letter.x + some(-1, 1) * letter.hw * 0.85, y: line + some(-4, 14), ink: ["#ffd23f", "#ff8a00", "#ff5a00", "#e02a00"][Math.floor(random() * 4)], vx: some(-26, 26), vy: -unit * some(0.7, 1.7), life: some(0.35, 0.8), size: unit * some(0.05, 0.12), pull: -90 });
          if (random() < seconds * 9) puff({ kind: "smoke", x: letter.x + some(-0.4, 0.4) * letter.hw, y: line - unit * 0.4, ink: goal.ink, vx: some(-30, 30), vy: -unit * 0.8, life: 1.6, size: unit * some(0.04, 0.09) });
        }
      },
      poke(letter) {
        if (letter.clock < 0) letter.clock = 0;
        burst(letter.x, letter.y, 14, goal.mark, 380, { pull: -200 });
      },
    },
    glass: {
      gravity: 6.5,
      heavy: true,
      box: { bounce: 0, grip: 0.6 },
      begin: (letter) => {
        letter.fixed = true;
        letter.phase = 0;
        letter.clock = 0.25 + letter.at * 0.13;
      },
      each(letter, seconds) {
        if (letter.clock < 0) return;
        letter.clock -= seconds;
        if (letter.fixed && letter.clock <= 0) {
          letter.fixed = false;
          letter.clock = 1e6;
        }
        upright(letter, 6);
      },
      hit(letter, speed, x, y) {
        if (letter.clock > 0 && speed > 420) smash(letter, x, y);
      },
      poke(letter, x, y) {
        if (letter.clock > 0) smash(letter, x, y);
      },
      all(seconds) {
        for (const letter of letters) {
          if (letter.clock >= 0) continue;
          letter.clock -= seconds;
          const [fallen, back] = [2.6, 1.1];
          const own = shards.filter((shard) => shard.letter === letter);
          if (letter.clock < -1 - fallen) {
            // Os cacos voltam de onde vieram, como um filme ao contrário.
            const part = min(1, (-letter.clock - 1 - fallen) / back);
            const pull = part * part * (3 - 2 * part);
            for (const shard of own) {
              const [mx, my] = [shard.path[0][2] - shard.path[0][0], shard.path[0][3] - shard.path[0][1]];
              shard.x += (letter.home + mx - shard.x) * pull;
              shard.y += (floor - letter.hh + my - shard.y) * pull;
              shard.turn += -shard.turn * pull;
            }
            if (part >= 1) {
              shards = shards.filter((shard) => shard.letter !== letter);
              Object.assign(letter, { clock: 1e6, x: letter.home, y: floor - letter.hh, angle: 0, fixed: false, ghost: false });
              sounds.hit("ice", 0.12);
            }
            continue;
          }
          for (const shard of own) {
            shard.vy += unit * 7 * seconds;
            shard.x += shard.vx * seconds;
            shard.y += shard.vy * seconds;
            shard.turn += shard.spin * seconds;
            const low = max(...shard.path.map(([px, py]) => px * sin(shard.turn) + py * cos(shard.turn)));
            if (shard.y + low > floor) {
              shard.y = floor - low;
              shard.vy *= -0.28;
              shard.vx *= 0.55;
              shard.spin *= 0.4;
              if (abs(shard.vy) < 40) shard.spin = shard.vy = 0;
            }
          }
        }
      },
    },
    sleep: {
      gravity: 2.2,
      box: { bounce: 0, grip: 0.9 },
      begin: (letter) => (letter.spin = (letter.own > 0.5 ? 1 : -1) * some(0.5, 1)),
      each(letter, seconds) {
        eyes = "shut";
        letter.clock -= seconds;
        const breath = sin(clock * 1.5 + letter.at * 0.35);
        letter.sy = 0.95 + breath * 0.035;
        letter.skew += ((letter.own > 0.5 ? 1 : -1) * 0.2 * min(1, max(0, since - 0.6)) - letter.skew) * seconds * 1.5;
        letter.sx = 1 + breath * 0.02;
        // Em pé ela cochila, pende para o lado e deita.
        if (letter.clock < 0 && abs(sin(letter.angle)) < 0.8) letter.spin += (sin(letter.angle) >= 0 ? 1 : -1) * seconds * (letter.own > 0.4 ? 1.5 : 0.1);
        if (random() < seconds * 0.32 && since > 1.4) puff({ kind: "text", text: "z", x: letter.x, y: letter.y - letter.hh * 0.6, ink: goal.ink, vx: some(8, 30), vy: -unit * 0.32, life: 2.4, size: unit * some(0.14, 0.26), spin: 0.3 });
      },
      all: () => sounds.sway((sin(clock * 1.5) > 0 ? 0.24 : 0.07) * abs(sin(clock * 1.5))),
      poke(letter) {
        hop(letter, 1.7);
        letter.clock = 2.5;
        letter.spin -= letter.angle * 4;
      },
    },
    fear: {
      gravity: 5,
      box: { bounce: 0, grip: 0.4 },
      each(letter, seconds) {
        eyes = "wide";
        upright(letter, 40);
        letter.spin *= 1 - seconds * 4;
        letter.scale += (0.82 - letter.scale) * seconds * 3;
        // Sem ninguém por perto, elas se juntam em um canto. Com alguém, correm para o outro.
        const from = mouse.on ? mouse.x : width * (0.5 + 0.5 * sin(clock * 0.45));
        const run = from > width / 2 ? -1 : 1;
        const corner = run < 0 ? width * 0.02 : width * 0.98;
        if (grounded(letter)) letter.vx += (sign(corner - letter.x) * min(unit * 2.6, abs(corner - letter.x) * 2) - letter.vx) * min(1, seconds * 5);
        letter.skew = sin(clock * 47 + letter.phase) * (still ? 0 : 0.03);
        letter.sx = 1 + (still ? 0 : sin(clock * 61 + letter.phase) * 0.015);
      },
      poke: (letter) => hop(letter, 4.2, sign(letter.x - mouse.x) * 2),
    },
    magnet: {
      gravity: 0,
      box: { bounce: 0, grip: 0.7 },
      each(letter, seconds) {
        const [mx, my] = pole();
        const [dx, dy] = [mx - letter.x, my + unit * 0.42 - letter.y];
        const far = max(unit * 0.5, hypot(dx, dy));
        const pull = min(26, (unit / far) * 14 + 5) * unit;
        letter.ax = (dx / far) * pull;
        letter.ay = (dy / far) * pull;
        const drag = exp(-seconds * 2.4);
        letter.vx *= drag;
        letter.vy *= drag;
        letter.spin *= exp(-seconds * 1.5);
      },
      poke: (letter) => {
        letter.vx = (letter.x - pole()[0]) * 9;
        letter.vy = (letter.y - pole()[1]) * 9 - unit;
      },
      over() {
        const [mx, my] = pole();
        const r = unit * 0.24;
        pen.save();
        pen.translate(mx, my - r * 1.2);
        pen.rotate(PI);
        pen.lineWidth = r * 0.62;
        pen.lineCap = "butt";
        for (const [ink, from] of [[goal.mark, 0], ["#ffffff", 1]] as const) {
          pen.strokeStyle = ink;
          for (const side of [-1, 1]) {
            pen.beginPath();
            if (from) {
              pen.moveTo(side * r * 0.8, -r * 0.62);
              pen.lineTo(side * r * 0.8, -r * 1.02);
            } else {
              pen.moveTo(side * r * 0.8, -r * 1.02);
              pen.lineTo(side * r * 0.8, 0);
              pen.arc(0, 0, r * 0.8, side > 0 ? 0 : PI, PI / 2, side < 0);
            }
            pen.stroke();
          }
        }
        pen.restore();
      },
    },
    love: {
      gravity: 0,
      box: { bounce: 0, grip: 0.3, ghost: true },
      each(letter, seconds) {
        // Elas se apertam dentro de um coração e batem junto com ele.
        const tight = 1 - exp(-seconds * min(7, since * 5));
        const size = hug();
        const from = (letter.home - width / 2) * size;
        letter.x += (width / 2 + from * (1 + beat * 0.1) - letter.x) * tight;
        letter.y += (floor * 0.47 + abs(from) * -0.05 * (1 + beat) - letter.y) * tight;
        letter.vx = letter.vy = letter.spin = 0;
        letter.angle += (-from / unit / 14 - letter.angle) * tight;
        letter.scale += (size * (1 + beat * 0.14) - letter.scale) * min(1, seconds * 14);
      },
      all(seconds) {
        const before = (clock - seconds) % 1.05;
        const now = clock % 1.05;
        if (now < before || (before < 0.24 && now >= 0.24)) {
          beat = 1;
          sounds.beat();
          for (let at = 0; at < 4; at++) puff({ kind: "heart", x: width / 2 + some(-1, 1) * width * 0.2, y: floor * 0.2, ink: goal.mark, vx: some(-0.7, 0.7) * unit, vy: -unit * some(0.5, 1.4), life: 1.7, size: unit * some(0.07, 0.17), spin: some(-1, 1) });
        }
        beat *= exp(-seconds * 7);
      },
      poke: (letter, x, y) => burst(x, y, 12, goal.mark, 420, { kind: "heart", pull: 0, life: 1.2, size: unit * 0.1 }),
      under() {
        pen.fillStyle = goal.mark;
        heart(width / 2, floor * 0.52, min(floor * 0.4, width * 0.3) * min(1, since * 3) * (1 + beat * 0.07));
      },
    },
    quake: {
      gravity: 6,
      box: { bounce: 0.15, grip: 0.6 },
      each(letter, seconds) {
        const force = tremor();
        if (force > 0.1 && grounded(letter) && random() < seconds * 15 * force) {
          letter.vy = -unit * some(0.7, 2.1) * force;
          letter.vx += some(-1, 1) * unit * force;
          letter.spin += some(-3, 3) * force;
        }
      },
      all(seconds) {
        const force = tremor();
        jolt(force * 11);
        sounds.sway(force * 0.85);
        if (random() < seconds * 40 * force) puff({ x: some(0, width), y: -10, ink: goal.mark, vy: unit, pull: 1400, size: some(3, 11), life: 1.6 });
      },
      poke: (letter) => hop(letter, 3, some(-1, 1)),
    },
    wind: {
      gravity: 0.9,
      box: { bounce: 0.4, grip: 0.1 },
      each(letter, seconds) {
        const gust = 1 + 0.7 * sin(clock * 0.9) + 0.4 * sin(clock * 2.7);
        letter.ax = (unit * 3.1 * gust - letter.vx * 1.1) * (0.7 + letter.own * 0.6);
        letter.ay = sin(clock * 2.2 + letter.phase) * unit * 3.4 - letter.vy * 1.4 - (letter.y > floor * 0.7 ? unit * 2.4 : 0);
        letter.spin += some(-1, 1) * seconds * 9 * gust;
        if (letter.x - unit > width) Object.assign(letter, { x: -unit * some(0.6, 1.6), y: some(0.2, 0.75) * floor, vy: 0 });
        letter.ghost = letter.x < letter.hw || letter.x > width - letter.hw * 1.6;
        if (random() < seconds * 3) puff({ kind: "streak", x: -80, y: some(0.05, 0.95) * floor, ink: goal.mark, vx: unit * some(6, 11), life: 1.7, size: some(60, 190) });
      },
      all: () => sounds.sway(0.24 + 0.2 * sin(clock * 0.9) + 0.09 * sin(clock * 2.7)),
      poke: (letter) => hop(letter, 3),
    },
    rain: {
      gravity: 0,
      box: { ghost: true },
      each(letter, seconds) {
        const tight = 1 - exp(-seconds * 3);
        letter.y += (unit * 0.62 + letter.hh * 0.5 + 60 + sin(clock + letter.phase) * 6 - letter.y) * tight;
        letter.x += (letter.home + sin(clock * 0.6 + letter.phase) * 10 - letter.x) * tight;
        letter.vx = letter.vy = letter.spin = 0;
        letter.angle *= 1 - tight;
        letter.scale += (0.8 - letter.scale) * tight;
        // Cada nuvem chove a própria letra.
        const heavy = near(letter) < unit ? 26 : 9;
        if (random() < seconds * heavy && since > 0.5) puff({ kind: "drop", text: letter.char, x: letter.x + some(-1, 1) * letter.hw, y: letter.y + letter.hh * 0.7, ink: goal.mark, vy: unit * 1.2, pull: unit * 5, life: 4, size: unit * some(0.1, 0.2) });
      },
      poke(letter) {
        for (let at = 0; at < 16; at++) puff({ kind: "drop", text: letter.char, x: letter.x + some(-1, 1) * letter.hw, y: letter.y + letter.hh * 0.7, ink: goal.mark, vy: unit * some(0.4, 2), pull: unit * 5, life: 4, size: unit * some(0.1, 0.24) });
        sounds.beat();
      },
    },
    jelly: {
      gravity: 4.6,
      box: { bounce: 0.35, grip: 0.8 },
      begin: (letter) => (letter.clock = letter.own),
      each(letter, seconds) {
        squash(letter, seconds, 190, 3.2);
        letter.skew = sin(clock * 9 + letter.phase) * min(0.3, abs(letter.wob) * 0.05 + 0.015);
        if (grounded(letter)) upright(letter, 30);
        if (near(letter) < letter.hw && clock - mouse.moved < 0.1) letter.wob += mouse.vx * seconds * 0.06;
        letter.clock -= seconds;
        if (letter.clock < 0 && grounded(letter)) {
          letter.clock = some(1.4, 3.4);
          letter.wob = -7;
          sounds.hit("jelly", 0.14, 0.8 + letter.own * 0.6);
        }
      },
      hit: (letter, speed) => (letter.wob -= min(8, speed / 90)),
      poke: (letter) => hop(letter, 2.6),
    },
    space: {
      gravity: 0,
      ceiling: true,
      box: { bounce: 0.96, grip: 0.1 },
      begin: (letter) => Object.assign(letter, { vx: some(-0.7, 0.7) * unit, vy: some(-0.7, 0.7) * unit, spin: some(-0.7, 0.7) }),
      each(letter, seconds) {
        letter.scale += (0.7 - letter.scale) * seconds * 1.5;
        if (hypot(letter.vx, letter.vy) < unit * 0.25) letter.vx += some(-1, 1) * unit * seconds * 2;
      },
      poke(letter, x, y) {
        letter.vx = (letter.x - x) * 7;
        letter.vy = (letter.y - y) * 7 - unit * 0.6;
        letter.spin = some(-4, 4);
      },
      under() {
        pen.fillStyle = goal.ink;
        for (let at = 0; at < 130; at++) {
          const deep = 0.3 + ((at * 0.618) % 1) * 0.7;
          pen.globalAlpha = deep * (0.55 + 0.35 * sin(clock * 1.3 + at));
          pen.fillRect((((at * 149.3 - clock * 9 * deep) % width) + width) % width, (at * 87.7) % height, 1 + deep * 2, 1 + deep * 2);
        }
        pen.globalAlpha = 1;
        // Um planeta espia por baixo.
        pen.fillStyle = goal.mark;
        pen.beginPath();
        pen.arc(width * 0.76, floor + unit * 1.5, unit * 2.2, 0, TAU);
        pen.fill();
      },
    },
    dark: {
      gravity: 4,
      box: { bounce: 0.1 },
      each(letter, seconds) {
        if (grounded(letter)) upright(letter, 20);
        letter.clock += seconds;
      },
      poke: (letter) => hop(letter, 2.4),
    },
    water: {
      gravity: 5,
      box: { bounce: 0, grip: 0.2 },
      each(letter, seconds) {
        const top = surface(letter.x);
        const sunk = max(0, min(1, (letter.y + letter.hh - top) / (letter.hh * 2)));
        if (sunk > 0.05 && letter.clock === 0) {
          letter.clock = 1;
          for (let at = 0; at < 16; at++) puff({ x: letter.x + some(-1, 1) * letter.hw, y: top, ink: goal.mark, vx: some(-1, 1) * unit, vy: -unit * some(1, 3), pull: unit * 6, life: 1.2, size: some(4, 12) });
          sounds.hit("water", 0.4, 0.8 + letter.own * 0.5);
        }
        letter.ay = -sunk * unit * 8.6;
        const drag = exp(-seconds * (0.3 + sunk * 2.4));
        letter.vx = letter.vx * drag + sin(clock * 0.5 + letter.phase) * sunk * unit * seconds * 0.5;
        letter.vy *= drag;
        letter.spin += ((cos(letter.x / 90 + clock * 1.7) * 0.16 - sin(letter.angle)) * 9 * seconds - letter.spin * 2.2 * seconds) * sunk;
        if (near(letter) < unit && clock - mouse.moved < 0.1) letter.vx += mouse.vx * seconds * 2;
      },
      poke(letter) {
        letter.vy = unit * 4.5;
        letter.clock = 0;
      },
      over() {
        pen.beginPath();
        pen.moveTo(0, floor + 2);
        for (let x = 0; x <= width + 12; x += 12) pen.lineTo(x, surface(x));
        pen.lineTo(width + 12, floor + 2);
        pen.closePath();
        pen.globalAlpha = 0.62;
        pen.fillStyle = goal.mark;
        pen.fill();
        pen.globalAlpha = 1;
      },
    },
    party: {
      gravity: 5.6,
      box: { bounce: 0.2, grip: 0.8 },
      begin: (letter) => (letter.ink = FESTIVE[letter.at % FESTIVE.length]),
      each(letter, seconds) {
        squash(letter, seconds);
        if (grounded(letter)) upright(letter, 40);
      },
      all(seconds) {
        // 132 batidas por minuto: metade das letras pula em cada uma.
        const [before, now] = [clock - seconds, clock].map((time) => Math.floor(time * 2.2));
        if (now !== before && since > 0.5) {
          letters.forEach((letter) => {
            if (letter.at % 2 === now % 2 && grounded(letter)) hop(letter, 2.2);
            letter.ink = FESTIVE[(letter.at + now) % FESTIVE.length];
          });
          sounds.hit("party", 0.24, [1, 1.26, 1.5, 1.26, 1.68, 1.5, 1.26, 1.12][now % 8]);
        }
        if (random() < seconds * 24) confetti(some(0, width), -12, 0, unit * 0.4);
      },
      poke(letter, x, y) {
        hop(letter, 3.6);
        for (let at = 0; at < 26; at++) confetti(x, y, some(-3, 3) * unit, -some(1, 5) * unit);
        sounds.pop();
      },
    },
    rocket: {
      gravity: 0,
      box: { ghost: true },
      begin: (letter) => Object.assign(letter, { clock: -0.9 - letter.at * 0.34, y: floor - letter.hh }),
      each(letter, seconds) {
        letter.clock += seconds;
        const base = floor - letter.hh;
        letter.vx = letter.vy = letter.spin = 0;
        if (letter.clock < 0) {
          letter.y += (base - letter.y) * min(1, seconds * 14);
          letter.x = letter.home + (letter.clock > -0.6 && !still ? some(-2, 2) : 0);
          if (letter.clock > -0.6 && random() < seconds * 40) puff({ kind: "smoke", x: letter.x + some(-1, 1) * letter.hw, y: floor, ink: goal.ink, vx: some(-2, 2) * unit, vy: -some(0, 40), life: 1, size: unit * 0.12 });
          return;
        }
        const top = -letter.hh * 2.4;
        const gone = Math.sqrt((base - top) / (unit * 2.6));
        if (letter.clock < gone) {
          letter.y = base - unit * 2.6 * letter.clock ** 2;
          jolt(3);
          for (let at = 0; at < 3; at++) if (random() < seconds * 80) puff({ x: letter.x + some(-0.3, 0.3) * letter.hw, y: letter.y + letter.hh, ink: at ? goal.mark : "#ffd23f", vx: some(-40, 40), vy: unit * some(1.5, 3), life: some(0.2, 0.5), size: unit * some(0.05, 0.11) });
          if (random() < seconds * 26) puff({ kind: "smoke", x: letter.x, y: letter.y + letter.hh * 1.6, ink: goal.ink, vy: 20, vx: some(-20, 20), life: 1.7, size: unit * 0.12 });
        } else {
          // Lá em cima abre o paraquedas e volta para a base.
          const down = letter.clock - gone - 0.5;
          letter.y = min(base, top + max(0, down) * unit * 0.95);
          letter.x = letter.home + sin(down * 1.9 + letter.phase) * unit * 0.22 * (letter.y < base ? 1 : 0);
          letter.angle = letter.y < base ? cos(down * 1.9 + letter.phase) * 0.12 : letter.angle * 0.8;
          if (letter.y >= base && letters.every((other) => other.clock > 0 && other.y >= floor - other.hh - 1)) letters.forEach((other) => (other.clock = -2 - other.at * 0.34));
        }
      },
      all: () => sounds.sway(letters.some((letter) => letter.clock > -0.5 && letter.clock < 1.3) ? 0.42 : 0.02),
      poke: (letter) => letter.clock < -0.6 && (letter.clock = -0.5),
      under() {
        pen.lineWidth = 1.5;
        for (const letter of letters) {
          if (letter.clock < 1 || letter.y >= floor - letter.hh - 1) continue;
          const [x, y] = [letter.x + sin(letter.angle) * unit * 1.1, letter.y - letter.hh - unit * 0.5];
          if (y < -unit * 1.4) continue;
          pen.strokeStyle = goal.ink;
          pen.beginPath();
          for (const side of [-1, 1]) {
            pen.moveTo(letter.x, letter.y - letter.hh);
            pen.lineTo(x + side * unit * 0.36, y);
          }
          pen.stroke();
          pen.fillStyle = goal.mark;
          pen.beginPath();
          pen.arc(x, y, unit * 0.36, PI, TAU);
          pen.quadraticCurveTo(x + unit * 0.18, y - unit * 0.1, x, y);
          pen.quadraticCurveTo(x - unit * 0.18, y - unit * 0.1, x - unit * 0.36, y);
          pen.fill();
        }
      },
    },
    sand: {
      gravity: 0,
      box: { fixed: true, ghost: true },
      open: () => grind(letters),
      each(letter) {
        letter.fixed = letter.ghost = true;
      },
      all(seconds) {
        // A ampulheta vira: tudo que caiu sobe e refaz a palavra.
        const [turn, cycle] = [4.6, 7.4];
        const time = since % cycle;
        const rising = time > turn;
        const size = grain();
        for (const grain of grains) {
          if (rising) {
            const pull = min(1, seconds * (2.2 + (time - turn) * 3));
            grain.x += (grain.hx - grain.x) * pull;
            grain.y += (grain.hy - grain.y) * pull;
            grain.vx = grain.vy = 0;
            grain.rest = false;
          } else if (time > grain.wait && !grain.rest) {
            grain.vy += unit * 4.5 * seconds;
            grain.x += grain.vx * seconds;
            grain.y += grain.vy * seconds;
            const pile = heapAt(grain.x);
            if (grain.y > floor - pile) {
              const slope = heapAt(grain.x + 9) - heapAt(grain.x - 9);
              grain.x -= sign(slope || some(-1, 1)) * some(3, 12);
              grain.y = floor - heapAt(grain.x);
              grain.rest = true;
              heap[slot(grain.x)] += (size * size * heap.length * 0.5) / width;
            }
          }
          if (mouse.on && clock - mouse.moved < 0.12 && hypot(grain.x - mouse.x, grain.y - mouse.y) < unit * 0.4) {
            grain.x += mouse.vx * seconds * some(0.4, 1.3);
            grain.y = min(floor - 1, grain.y + mouse.vy * seconds * some(0.4, 1.3));
            if (grain.rest) heap[slot(grain.x)] = max(0, heap[slot(grain.x)] - 1);
            grain.rest = false;
          }
        }
        if (rising) heap.fill(0);
        sounds.sway(!rising && time > 0.6 && time < 3.6 ? 0.06 : 0);
      },
      over() {
        const size = grain() * 1.5;
        const seed = seedOf(goal.ink);
        for (const { x, y } of grains) pen.drawImage(seed, x - size / 2, y - size / 2, size, size);
      },
    },
    fast: {
      gravity: 0,
      box: { ghost: true },
      each(letter, seconds) {
        // Corrida: cada volta tem outra na frente.
        const speed = unit * (6.5 + 2.6 * sin(clock * 0.7 + letter.phase) + letter.own * 1.5) * min(1, since * 1.6);
        letter.x += speed * seconds;
        letter.y += (floor - letter.hh - ((letter.at * 7) % 3) * unit * 0.06 - letter.y) * min(1, seconds * 7);
        letter.vx = letter.vy = letter.spin = 0;
        letter.skew = -min(0.34, speed / unit / 22);
        letter.sx = 1 + min(0.24, speed / unit / 40);
        if (letter.x - letter.hw * 1.5 > width) letter.x = -letter.hw * 2;
        if (random() < seconds * 11) puff({ kind: "streak", x: letter.x - letter.hw, y: letter.y + some(-0.8, 0.8) * letter.hh, ink: goal.ink, vx: -unit * 2, life: 0.35, size: unit * some(0.3, 0.9) });
      },
      poke: (letter) => (letter.x += unit * 2),
    },
    slow: { gravity: 6, heavy: true, pace: 0.045, box: { bounce: 0.5 }, begin: (letter) => Object.assign(letter, { vy: -unit * some(0.2, 1.4), spin: some(-2, 2) }), poke: (letter) => hop(letter, 5, some(-2, 2)) },
    big: {
      gravity: 5,
      box: { bounce: 0.05, grip: 0.4 },
      begin: (letter) => (letter.phase = 1),
      each(letter, seconds) {
        // Crescem até disputar lugar, e aí se empurram.
        const wanted = min(2.1, 1 + since * 0.36);
        const grown = letter.phase + (wanted - letter.phase) * min(1, seconds * 3);
        letter.hw *= grown / letter.phase;
        letter.hh *= grown / letter.phase;
        letter.phase = letter.scale = grown;
        letter.clock -= seconds;
        if (letter.clock < 0 && wanted < 2) {
          letter.clock = some(0.3, 0.7);
          sounds.hit("big", 0.25, 1.3 - grown * 0.25);
        }
      },
      hit: (letter, speed) => jolt(speed / 160),
      poke: (letter) => hop(letter, 2.4),
    },
    tiny: {
      gravity: 5,
      box: { bounce: 0.3, grip: 0.6 },
      begin: (letter) => (letter.phase = 1),
      each(letter, seconds) {
        const shrunk = letter.phase + (0.2 - letter.phase) * min(1, seconds * 3.4);
        letter.hw *= shrunk / letter.phase;
        letter.hh *= shrunk / letter.phase;
        letter.phase = letter.scale = shrunk;
        if (since < 1.2 || !grounded(letter)) return;
        upright(letter, 60);
        // Em fila, atrás do cursor ou de um lado para o outro, como formigas.
        const lead = mouse.on ? mouse.x : width * (0.5 + 0.38 * sin(clock * 0.5));
        const spot = lead - (letter.at - letters.length / 2) * unit * 0.27;
        if (abs(spot - letter.x) > unit * 0.05 && random() < seconds * 9) {
          letter.vy = -unit * 0.7;
          letter.vx = sign(spot - letter.x) * min(unit * 1.5, abs(spot - letter.x) * 2.5);
          sounds.hit("tiny", 0.05, 0.8 + letter.own * 0.6);
        }
      },
      poke: (letter) => hop(letter, 2),
    },
  };
  /** Quanto a palavra encolhe para caber dentro do coração. */
  const hug = () => {
    const [first, last] = [letters[0], letters[letters.length - 1]];
    return min(0.72, (min(floor * 0.4, width * 0.3) * 1.75) / max(1, last.home + last.hw - first.home + first.hw));
  };
  const pole = (): [number, number] => (mouse.on ? [mouse.x, mouse.y] : trait === "dark" ? [width * (0.5 + 0.42 * sin(clock * 0.6)), floor - unit * (0.4 + 0.2 * sin(clock * 1.3))] : [width * (0.5 + 0.3 * sin(clock * 0.7)), floor * (0.34 + 0.12 * sin(clock * 1.1))]);
  /** O tremor vem forte, passa e volta em réplicas. */
  const tremor = () => {
    const time = since % 5.2;
    return time < 0.15 ? time / 0.15 : max(0, 1 - (time - 0.15) / 2.6);
  };
  const heap = new Float32Array(420);
  const slot = (x: number) => max(0, min(heap.length - 1, Math.floor((x / width) * heap.length)));
  const heapAt = (x: number) => {
    const at = slot(x);
    return (heap[max(0, at - 1)] + heap[at] * 2 + heap[min(heap.length - 1, at + 1)]) / 4;
  };
  const confetti = (x: number, y: number, vx: number, vy: number) => puff({ kind: "paper", x, y, vx, vy, ink: FESTIVE[Math.floor(random() * FESTIVE.length)], life: 3.4, size: some(6, 13), pull: 260, spin: some(-9, 9), turn: random() * TAU });

  function heart(x: number, y: number, size: number) {
    pen.beginPath();
    pen.moveTo(x, y + size);
    pen.bezierCurveTo(x - size * 1.7, y - size * 0.1, x - size * 0.9, y - size * 1.25, x, y - size * 0.42);
    pen.bezierCurveTo(x + size * 0.9, y - size * 1.25, x + size * 1.7, y - size * 0.1, x, y + size);
    pen.fill();
  }
  const drawGlyph = (letter: Letter, ink: string) => {
    if (letter.scale <= 0.01) return;
    pen.save();
    pen.translate(letter.x, letter.y);
    pen.rotate(letter.angle);
    // Achata a partir do pé, e não do meio.
    pen.translate(0, letter.hh);
    const base = trait === "big" || trait === "tiny" ? 1 : 0;
    pen.transform(letter.sx * letter.scale, 0, letter.skew, letter.sy * letter.scale, 0, base ? 0 : -letter.hh * (1 - letter.scale));
    const [hw, hh] = base ? [letter.hw / letter.phase, letter.hh / letter.phase] : [letter.hw, letter.hh];
    pen.fillStyle = ink;
    if (trait === "fire" && letter.phase > 0) {
      pen.beginPath();
      const line = -hh * 2 + letter.phase * hh * 2;
      pen.moveTo(-hw - 9, 9);
      for (let at = 0; at <= 14; at++) pen.lineTo(-hw - 9 + ((hw + 9) * 2 * at) / 14, line + sin(at * 2.1 + clock * 9 + letter.own * 9) * unit * 0.03 + (at % 2 ? 6 : -6));
      pen.lineTo(hw + 9, 9);
      pen.closePath();
      pen.clip();
      const glow = pen.createLinearGradient(0, line, 0, line + unit * 0.22);
      glow.addColorStop(0, "#ffd23f");
      glow.addColorStop(0.3, goal.mark);
      glow.addColorStop(1, ink);
      pen.fillStyle = glow;
    }
    if (trait === "balloon" && letter.phase >= 0) {
      // Cheia de ar: o contorno redondo engorda a letra.
      pen.lineJoin = "round";
      pen.strokeStyle = ink;
      pen.lineWidth = unit * 0.055;
      pen.strokeText(letter.char, -hw + letter.left, -letter.drop);
    }
    if (trait === "glass" || trait === "ice") pen.globalAlpha = 0.82;
    pen.fillText(letter.char, -hw + letter.left, -letter.drop);
    pen.globalAlpha = 1;
    if (/[BDEFHIKLMNPRU]/.test(letter.char) && ((trait === "balloon" && letter.phase >= 0) || trait === "jelly" || trait === "glass" || trait === "ice")) {
      pen.strokeStyle = goal.mark;
      pen.globalAlpha = 0.6;
      pen.lineCap = "round";
      pen.lineWidth = unit * 0.028;
      pen.beginPath();
      pen.moveTo(-hw * 0.72, -hh * 1.35);
      pen.lineTo(-hw * 0.72, -hh * 1.72);
      pen.stroke();
      pen.globalAlpha = 1;
    }
    if (eyes) drawEyes(letter, hw, hh);
    pen.restore();
  };
  const drawEyes = (letter: Letter, hw: number, hh: number) => {
    const size = min(unit * 0.105, hw * 0.52) * (eyes === "wide" ? 1.25 : 1);
    const y = -hh * 1.42;
    const gone = (clock * 0.9 + letter.phase) % 3.4;
    const open = eyes === "shut" ? 0 : eyes === "wide" ? 1 : gone < 0.12 ? abs(gone - 0.06) / 0.06 : min(1, (since - 0.7) * 5);
    const [tx, ty] = mouse.on ? [mouse.x, mouse.y] : [width * (0.5 + 0.5 * sin(clock * 0.8)), floor * 0.3];
    const way = Math.atan2(ty - (letter.y + y / 2), tx - letter.x) - letter.angle;
    const dart = min(1, hypot(tx - letter.x, ty - letter.y) / unit) * size * 0.42;
    for (const side of [-1, 1]) {
      const x = side * size * 1.02;
      pen.fillStyle = eyes === "shut" ? goal.mark : "#ffffff";
      pen.strokeStyle = goal.sky;
      pen.lineWidth = size * 0.24;
      if (eyes === "shut") {
        pen.strokeStyle = goal.mark;
        pen.lineCap = "round";
        pen.beginPath();
        pen.arc(x, y, size * 0.62, 0.15 * PI, 0.85 * PI);
        pen.stroke();
        continue;
      }
      pen.beginPath();
      pen.ellipse(x, y, size, size * max(0.08, open), 0, 0, TAU);
      pen.stroke();
      pen.fill();
      if (open < 0.3) continue;
      pen.fillStyle = "#0c0a08";
      pen.beginPath();
      pen.arc(x + cos(way) * dart, y + sin(way) * dart, size * (eyes === "wide" ? 0.3 : 0.5), 0, TAU);
      pen.fill();
    }
  };
  const drawBits = (seconds: number) => {
    bits = bits.filter((bit) => bit.age < bit.life);
    for (const bit of bits) {
      bit.age += seconds;
      bit.vy += bit.pull * seconds;
      if (bit.kind === "paper") bit.vx += sin(bit.age * 6 + bit.turn) * 40 * seconds - bit.vx * seconds * 1.4;
      if (bit.kind === "paper") bit.vy -= bit.vy * seconds * 1.4;
      bit.x += bit.vx * seconds;
      bit.y += bit.vy * seconds;
      bit.turn += bit.spin * seconds;
      const left = max(0, 1 - bit.age / bit.life);
      pen.fillStyle = pen.strokeStyle = bit.ink;
      switch (bit.kind) {
        case "dot":
          pen.beginPath();
          pen.arc(bit.x, bit.y, bit.size * left, 0, TAU);
          pen.fill();
          break;
        case "smoke":
          pen.globalAlpha = left * min(1, bit.age * 5) * 0.15;
          pen.beginPath();
          pen.arc(bit.x, bit.y, bit.size * (1 + (1 - left) * 2.4), 0, TAU);
          pen.fill();
          break;
        case "ring":
          pen.globalAlpha = left;
          pen.lineWidth = 2;
          pen.beginPath();
          pen.ellipse(bit.x, bit.y, bit.size * (1.4 - left), bit.size * (1.4 - left) * 0.3, 0, 0, TAU);
          pen.stroke();
          break;
        case "heart":
          pen.globalAlpha = min(1, left * 2);
          heart(bit.x, bit.y, bit.size);
          break;
        case "streak":
          pen.globalAlpha = min(1, left * 2) * 0.8;
          pen.fillRect(bit.x, bit.y, bit.size, 3);
          break;
        case "paper":
          pen.globalAlpha = min(1, left * 3);
          pen.save();
          pen.translate(bit.x, bit.y);
          pen.rotate(bit.turn);
          pen.fillRect(-bit.size / 2, (-bit.size / 3) * abs(cos(bit.turn * 1.7)), bit.size, bit.size * 0.66 * abs(cos(bit.turn * 1.7)));
          pen.restore();
          break;
        default:
          pen.globalAlpha = bit.kind === "text" ? min(1, left * 2) : 1;
          setFont(bit.size);
          pen.textAlign = "center";
          pen.fillText(bit.text!, bit.x + (bit.kind === "text" ? sin(bit.age * 2) * 14 : 0), bit.y);
          pen.textAlign = "left";
          if (bit.kind === "drop" && bit.y > floor) {
            bit.age = bit.life;
            puff({ kind: "ring", x: bit.x, y: floor + 4, ink: goal.mark, size: bit.size * 1.3, life: 0.5 });
            for (let at = 0; at < 2; at++) puff({ x: bit.x, y: floor, ink: goal.mark, vx: some(-90, 90), vy: -some(80, 210), pull: 900, size: 3, life: 0.4 });
          }
      }
      pen.globalAlpha = 1;
    }
  };

  const draw = (seconds: number) => {
    // O fundo vira a cor da palavra em um instante, sem piscar.
    const blend = still ? 1 : 1 - exp(-seconds * 11);
    for (const part of ["sky", "ground", "ink", "mark"] as const) colours[part] = toward(colours[part], goal[part], blend);
    pen.fillStyle = colours.sky;
    pen.fillRect(0, 0, width, height);
    const act = trait === "typing" ? null : ACTS[trait];
    pen.save();
    if (shake > 0.2) pen.translate(sin(clock * 91) * shake, cos(clock * 73) * shake * 0.7);
    shake *= exp(-seconds * 6.5);
    pen.fillStyle = colours.ground;
    pen.fillRect(-40, floor, width + 80, height - floor + 40);
    act?.under?.();
    setFont();
    pen.textBaseline = "alphabetic";
    pen.textAlign = "left";
    const old = eyes;
    eyes = null;
    for (const letter of leaving) drawGlyph(letter, look("typing").ink);
    eyes = old;
    if (trait === "dark") drawNight();
    else if (trait !== "sand") for (const letter of letters) if (trait !== "glass" || letter.clock >= 0) drawGlyph(letter, letter.ink ?? colours.ink);
    if (shards.length) drawShards();
    act?.over?.();
    drawBits(seconds);
    pen.restore();
  };
  const drawShards = () => {
    pen.fillStyle = colours.ink;
    pen.strokeStyle = goal.mark;
    pen.lineWidth = 1;
    for (const { letter, path, x, y, turn } of shards) {
      pen.save();
      pen.translate(x, y);
      pen.rotate(turn);
      pen.beginPath();
      path.forEach(([px, py], at) => (at ? pen.lineTo(px, py) : pen.moveTo(px, py)));
      pen.closePath();
      pen.clip();
      const [mx, my] = [path[0][2] - path[0][0], path[0][3] - path[0][1]];
      pen.globalAlpha = 0.85;
      pen.fillText(letter.char, -mx - letter.hw + letter.left, -my + letter.hh - letter.drop);
      pen.restore();
    }
  };
  /** Só a lanterna mostra as letras. Fora dela, no escuro, há olhos. */
  const drawNight = () => {
    const [x, y] = pole();
    const r = unit * 0.95;
    const glow = pen.createRadialGradient(x, y, r * 0.1, x, y, r * 1.25);
    glow.addColorStop(0, goal.mark);
    glow.addColorStop(0.7, "#8a7a45");
    glow.addColorStop(1, "#0a0a0a00");
    pen.fillStyle = glow;
    pen.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6);
    for (const letter of letters) drawGlyph(letter, "#0a0a0a");
    letters.forEach((letter) => {
      if (letter.clock < 1.4 + letter.own * 3 || hypot(letter.x - x, letter.y - y) < r * 1.5) return;
      const lid = (clock * 0.7 + letter.phase) % 3;
      const open = lid < 0.14 ? abs(lid - 0.07) / 0.07 : 1;
      pen.fillStyle = "#ffe07a";
      for (const side of [-1, 1]) {
        pen.beginPath();
        pen.ellipse(letter.x + side * unit * 0.075, letter.y - letter.hh * 0.42, unit * 0.036, unit * 0.036 * open, 0, 0, TAU);
        pen.fill();
      }
    });
  };

  const tick = (seconds: number) => {
    const act = trait === "typing" ? null : ACTS[trait];
    const flow = seconds * (act?.pace ?? 1);
    step = flow;
    clock += seconds;
    since += seconds;
    mouse.vx *= exp(-seconds * 12);
    mouse.vy *= exp(-seconds * 12);
    for (const letter of letters) {
      letter.ax = letter.ay = 0;
      const full = trait === "typing" || ["alive", "lead", "feather", "ice", "spring", "balloon", "glass", "sleep", "quake", "wind", "jelly", "magnet", "water", "party", "rocket", "fire", "slow", "fast", "dark"].includes(trait);
      if (full && !(trait === "balloon" && letter.phase < 0)) letter.scale += (1 - letter.scale) * min(1, seconds * 16);
      act?.each?.(letter, flow);
      if (grab?.letter === letter) {
        const pull = min(1, seconds * (trait === "lead" ? 2.2 : 18));
        letter.vx = ((mouse.x - grab.dx - letter.x) * pull) / seconds;
        letter.vy = ((mouse.y - grab.dy - letter.y) * pull) / seconds;
        letter.ax = letter.ay = 0;
        letter.spin *= exp(-seconds * 6);
      }
    }
    act?.all?.(flow);
    const room: Room = { left: trait === "wind" ? -1e4 : 0, right: trait === "wind" ? 1e4 : width, floor, ceiling: act?.ceiling ? 0 : undefined };
    if (act && flow > 0) {
      advance(letters, room, (act.gravity ?? 5) * (act.heavy ? max(unit, floor * 0.3) : unit), flow, (box, speed, x, y) => {
        const letter = box as Letter;
        if (trait !== "glass" && trait !== "spring" && trait !== "fire") sounds.hit(trait, trait === "lead" ? 0.75 : min(0.6, speed / (unit * 12)), 0.85 + letter.own * 0.35);
        act.hit?.(letter, speed, x, y);
      });
    }
    for (const letter of leaving) {
      letter.vy += unit * 9 * seconds;
      letter.x += letter.vx * seconds;
      letter.y += letter.vy * seconds;
      letter.angle += letter.spin * seconds;
    }
    leaving = leaving.filter(({ y }) => y < height + unit * 1.5);
  };
  const loop = createLoop({
    step(seconds) {
      if (seconds > 0) tick(seconds);
      draw(seconds);
    },
    levels: DENSITY.length,
    onLevel(next) {
      level = next;
      fit();
    },
  });

  const clear = () => {
    leaving = [...leaving, ...letters.filter(() => trait !== "sand")].slice(-24);
    for (const letter of leaving) Object.assign(letter, { fixed: false, scale: min(1, letter.scale), sx: 1, sy: 1, skew: 0, spin: letter.spin + some(-2, 2), vx: letter.vx * 0.3 });
    letters = [];
    shards = [];
    grains = [];
    cracks = [];
    bits = [];
    heap.fill(0);
    eyes = null;
    grab = null;
    shake = 0;
  };
  const show = (text: string) => {
    // Quem continua na palavra só anda para o lado; o resto cai fora.
    const kept = trait === "typing" ? letters : [];
    if (trait !== "typing") clear();
    word = text;
    trait = "typing";
    goal = look("typing");
    const next = compose(text);
    next.forEach((letter, at) => {
      if (kept[at]?.char === letter.char) letter.scale = kept[at].scale;
    });
    letters = next;
  };
  return {
    /** As letras escritas até agora, ainda presas na linha. */
    write(text: string) {
      if (text === word && trait === "typing") return;
      const more = text.length > word.length || trait !== "typing";
      sounds.air(null);
      show(text);
      if (more && text) sounds.hit("typing", 0.3, some(0.9, 1.15));
    },
    /** A palavra está pronta: solta. */
    act(text: string) {
      if (!text) return;
      if (text !== word || trait !== "typing") show(text);
      const next = traitOf(text);
      const { box, begin, open } = ACTS[next];
      trait = next;
      goal = look(next);
      since = 0;
      eyes = null;
      for (const letter of letters) {
        Object.assign(letter, { fixed: false, clock: 0 }, box);
        letter.scale = max(letter.scale, 0.6);
        begin?.(letter);
      }
      if (next === "sand") letters.forEach((letter) => (letter.scale = 1));
      open?.();
      sounds.air(next);
      onAct(text, next);
    },
    look() {
      goal = look(trait);
    },
    move(x: number, y: number, on: boolean) {
      if (on && mouse.on) {
        mouse.vx += (x - mouse.x) * 9;
        mouse.vy += (y - mouse.y) * 9;
      }
      Object.assign(mouse, { x, y, on, moved: clock });
      if (grab) grab.far += abs(mouse.vx) + abs(mouse.vy);
    },
    press(x: number, y: number) {
      if (trait === "typing") return;
      Object.assign(mouse, { x, y, on: true, vx: 0, vy: 0 });
      const letter = [...letters].reverse().find((one) => holds(one, x, y, 12));
      if (letter) grab = { letter, dx: x - letter.x, dy: y - letter.y, far: 0 };
    },
    release(touch: boolean) {
      if (grab && trait !== "typing") {
        const { letter, far } = grab;
        if (far < 120) ACTS[trait].poke?.(letter, mouse.x, mouse.y);
        else Object.assign(letter, { vx: max(-2400, min(2400, letter.vx)), vy: max(-2400, min(2400, letter.vy)) });
      }
      grab = null;
      if (touch) mouse.on = false;
    },
    /** Para quem usa o teclado: mexe com uma letra por vez. */
    nudge() {
      if (trait === "typing" || !letters.length) return;
      const letter = letters[Math.floor(random() * letters.length)];
      ACTS[trait].poke?.(letter, letter.x + some(-0.4, 0.4) * letter.hw, letter.y);
    },
    get over() {
      return Boolean(letters.find((one) => holds(one, mouse.x, mouse.y, 12)));
    },
    photo() {
      const shot = document.createElement("canvas");
      Object.assign(shot, { width: canvas.width, height: canvas.height });
      shot.getContext("2d")!.drawImage(canvas, 0, 0);
      return shot;
    },
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}

/** Leva uma cor a outra, no formato do CSS. */
function toward(from: string, to: string, part: number) {
  const read = (ink: string) => (ink.startsWith("#") ? [1, 3, 5].map((at) => parseInt(ink.slice(at, at + 2), 16)) : ink.match(/[\d.]+/g)!.map(Number));
  const [a, b] = [read(from), read(to)];
  return `rgb(${a.map((value, at) => (value + (b[at] - value) * part).toFixed(1)).join(" ")})`;
}
