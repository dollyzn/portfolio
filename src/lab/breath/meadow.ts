import { createLoop, onSize } from "../loop";
import { headOf, RIPE, seedsOf, type Seed } from "./plant";

export type Dusk = { high: string; low: string; light: string; far: string; stem: string; seed: string; core: string; petal: string };
/** O ar neste instante. A origem é de onde ele vem, em pixels: vazia, vem de quem está na frente da tela. */
export type Air = { force: number; from: { x: number; y: number } | null };

const COUNT = 380;
/** Fios de cada paraquedas. */
const RAYS = 15;
/** Depois que a última semente sai, quanto elas voam antes de escrever, e quanto o escrito dura. */
const GATHER = 1.1;
const HOLD = 4.4;

type Flyer = Seed & {
  /** Preso na flor, ou solto no ar. */
  loose: boolean;
  px: number;
  py: number;
  vx: number;
  vy: number;
  /** Perto de quem olha: 1 é a distância da flor. */
  near: number;
  lean: number;
  phase: number;
  goal: { x: number; y: number } | null;
};

const mix = (a: number, b: number, at: number) => a + (b - a) * at;

type Options = {
  dusk: Dusk;
  still: boolean;
  wish: { lines: string[]; font: string };
  air(): Air;
  onLoose(): void;
  onWish(): void;
};

export function mountMeadow(host: HTMLElement, { dusk, still, wish, air, onLoose, onWish }: Options) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  host.append(canvas);
  const scenery = document.createElement("canvas");
  let paint = dusk;
  let width = 1;
  let height = 1;
  let ratio = 1;
  let level = 0;
  let radius = 100;
  /** O paraquedas visto de frente, nítido e em dois graus de desfoque. */
  let tufts: HTMLCanvasElement[] = [];

  const seeds: Flyer[] = seedsOf(COUNT).map((seed) => ({ ...seed, loose: false, px: 0, py: 0, vx: 0, vy: 0, near: 1, lean: 0, phase: Math.random() * 7, goal: null }));

  const drawTuft = (blur: number) => {
    const size = 96;
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = size;
    const to = sprite.getContext("2d")!;
    to.translate(size / 2, size / 2);
    to.lineCap = "round";
    // Sem filtro de desfoque no Safari: as cópias translúcidas em volta fazem o mesmo papel.
    const copies = blur ? 14 : 1;
    to.globalAlpha = blur ? 0.16 : 0.95;
    to.strokeStyle = to.fillStyle = paint.seed;
    for (let copy = 0; copy < copies; copy++) {
      const turn = (copy / copies) * Math.PI * 2;
      const [ox, oy] = [Math.cos(turn) * blur, Math.sin(turn) * blur];
      for (let ray = 0; ray < RAYS; ray++) {
        const angle = (ray / RAYS) * Math.PI * 2;
        const long = 36 * (0.86 + ((ray * 7) % 5) * 0.035);
        to.lineWidth = blur ? 2.4 : 1.5;
        to.beginPath();
        to.moveTo(ox, oy);
        to.lineTo(ox + Math.cos(angle) * long, oy + Math.sin(angle) * long);
        to.stroke();
        to.beginPath();
        to.arc(ox + Math.cos(angle) * long, oy + Math.sin(angle) * long, blur ? 2 : 1.7, 0, Math.PI * 2);
        to.fill();
      }
    }
    return sprite;
  };

  /** O que não se mexe: céu, astro, outras flores ao longe e o capim. */
  const drawScenery = () => {
    scenery.width = canvas.width;
    scenery.height = canvas.height;
    const to = scenery.getContext("2d")!;
    to.setTransform(ratio, 0, 0, ratio, 0, 0);
    const sky = to.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, paint.high);
    sky.addColorStop(1, paint.low);
    to.fillStyle = sky;
    to.fillRect(0, 0, width, height);
    const [sx, sy, big] = [width * 0.2, height * (width < 700 ? 0.6 : 0.5), Math.min(width, height) * 0.17];
    const halo = to.createRadialGradient(sx, sy, big, sx, sy, big * 3);
    halo.addColorStop(0, `${paint.light}66`);
    halo.addColorStop(1, `${paint.light}00`);
    to.fillStyle = halo;
    to.fillRect(0, 0, width, height);
    to.fillStyle = paint.light;
    to.beginPath();
    to.arc(sx, sy, big, 0, Math.PI * 2);
    to.fill();
    let roll = 17;
    const dice = () => (roll = (roll * 16807) % 2147483647) / 2147483647;
    for (const [x, y, size, alpha] of [[0.14, 0.62, 0.42, 0.5], [0.87, 0.7, 0.5, 0.55], [0.3, 0.76, 0.26, 0.35], [0.64, 0.8, 0.22, 0.3]]) {
      const [cx, cy, r] = [x * width, y * height, size * radius];
      to.globalAlpha = alpha;
      to.strokeStyle = paint.far;
      to.lineWidth = r * 0.09;
      to.beginPath();
      to.moveTo(cx, cy);
      to.quadraticCurveTo(cx + r * 0.3, cy + (height - cy) * 0.5, cx - r * 0.2, height + 4);
      to.stroke();
      const puff = to.createRadialGradient(cx, cy, 0, cx, cy, r);
      puff.addColorStop(0, paint.seed);
      puff.addColorStop(0.7, paint.seed);
      puff.addColorStop(1, `${paint.seed}00`);
      to.globalAlpha = alpha * 0.55;
      to.fillStyle = puff;
      to.beginPath();
      to.arc(cx, cy, r, 0, Math.PI * 2);
      to.fill();
    }
    to.fillStyle = paint.far;
    to.globalAlpha = 0.75;
    for (let blade = 0; blade < width / 7; blade++) {
      const x = dice() * width;
      const tall = height * (0.05 + dice() * 0.13);
      const lean = (dice() - 0.5) * tall * 0.7;
      to.beginPath();
      to.moveTo(x - 2.4, height);
      to.quadraticCurveTo(x, height - tall * 0.5, x + lean, height - tall);
      to.quadraticCurveTo(x + 3, height - tall * 0.5, x + 2.4, height);
      to.fill();
    }
    to.globalAlpha = 1;
  };

  /** O tamanho delas nessa hora, para uma não cobrir a outra. */
  let script = 0.4;
  /** Onde cada semente para quando elas escrevem. */
  const letters = () => {
    const page = document.createElement("canvas");
    page.width = Math.round(width);
    page.height = Math.round(height);
    const to = page.getContext("2d", { willReadFrequently: true })!;
    const lines = width < 700 ? wish.lines : [wish.lines.join(" ")];
    to.font = `600 100px ${wish.font}`;
    const long = Math.max(...lines.map((line) => to.measureText(line).width));
    const size = Math.min((width * 0.86 * 100) / long, height * 0.27);
    to.font = `600 ${size}px ${wish.font}`;
    to.textAlign = "center";
    to.textBaseline = "middle";
    lines.forEach((line, at) => to.fillText(line, width / 2, height * (width < 700 ? 0.19 : 0.24) + (at - (lines.length - 1) / 2) * size * 0.86));
    const { data } = to.getImageData(0, 0, page.width, page.height);
    const spots: { x: number; y: number }[] = [];
    // A grade aperta até caber todo mundo.
    let gap = 15;
    while (gap > 3 && spots.length < COUNT) {
      gap--;
      spots.length = 0;
      for (let y = 0; y < page.height; y += gap) for (let x = (y / gap) % 2 ? gap / 2 : 0; x < page.width; x += gap) if (data[(Math.floor(y) * page.width + Math.floor(x)) * 4 + 3] > 120) spots.push({ x, y });
    }
    const keep = spots.length / COUNT;
    script = Math.min(0.6, (gap * Math.sqrt(keep) * 2.3) / (radius * 0.44));
    return Array.from({ length: COUNT }, (_, at) => spots[Math.floor(at * keep)] ?? { x: width / 2, y: height / 2 });
  };

  const resize = () => {
    ratio = Math.min(devicePixelRatio, [2, 1.5, 1][level]);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    radius = Math.min(height * 0.2, width * 0.33);
    tufts = [drawTuft(0), drawTuft(3), drawTuft(7)];
    drawScenery();
  };
  const stopSizing = onSize(host, (w, h) => {
    [width, height] = [w, h];
    resize();
  });

  let time = 0;
  let sway = 0;
  let swayV = 0;
  /** Idade da flor atual. Abre em ritmo acelerado, já perto da bola. */
  let age = still ? RIPE : RIPE * 0.3;
  let empty = -1;
  let wrote = false;

  const loop = createLoop({
    heavy: true,
    levels: 3,
    onLevel(next) {
      level = next;
      resize();
    },
    step(seconds) {
      time += seconds;
      const { force, from } = air();
      const root = { x: width * 0.5, y: height * 1.02 };
      const rest = { x: width * 0.5, y: height * (width < 700 ? 0.36 : 0.42) };
      const origin = from ?? { x: width * 0.12, y: height * 0.72 };

      const pushX = Math.sign(rest.x - origin.x || 1) * force * 0.24;
      swayV += ((still ? 0 : Math.sin(time * 0.8) * 0.018 + Math.sin(time * 1.9) * 0.008) + pushX - sway) * 26 * seconds - swayV * 3.6 * seconds;
      sway += swayV * seconds;
      const head = { x: rest.x + Math.sin(sway) * height * 0.5, y: rest.y + (1 - Math.cos(sway)) * height * 0.4 };

      if (empty < 0) age += seconds * (age < RIPE ? 2.2 : 1);
      const { bud, petals, puff } = headOf(age);
      const held = seeds.filter(({ loose }) => !loose).length;

      // Soltar: quem está de frente para o ar sai antes.
      if (puff >= 0.98 && empty < 0) {
        const dx = head.x - origin.x;
        const dy = head.y - origin.y;
        const far = Math.hypot(dx, dy) || 1;
        for (const seed of seeds) {
          if (seed.loose) continue;
          const facing = 0.62 - ((seed.x * dx + seed.y * dy) / far) * 0.38;
          const calm = still ? 0 : 0.0016;
          if (Math.random() > 1 - Math.exp(-seconds * (force ** 1.5 * 3.4 * facing + calm + (held < COUNT * 0.12 ? 5 : 0)))) continue;
          seed.loose = true;
          seed.px = head.x + seed.x * radius;
          seed.py = head.y + seed.y * radius;
          const speed = 60 + force * 520 * (0.6 + Math.random() * 0.7);
          seed.vx = (dx / far) * speed + seed.x * 80;
          seed.vy = (dy / far) * speed * 0.8 + seed.y * 60 - 40;
          seed.near = 1 + seed.z * 0.15;
          seed.lean = Math.atan2(seed.y, seed.x) + Math.PI / 2;
          seed.goal = null;
          onLoose();
        }
        if (seeds.every(({ loose }) => loose)) empty = time;
      }
      const since = empty < 0 ? -1 : time - empty;
      if (since > (still ? 0 : GATHER) && !wrote) {
        wrote = true;
        const spots = letters();
        // Cada uma vai para o lugar mais à mão na horizontal: elas não se cruzam tanto.
        const order = seeds.toSorted((a, b) => a.px - b.px);
        spots.sort((a, b) => a.x - b.x).forEach((spot, at) => (order[at].goal = spot));
        onWish();
      }
      if (since > HOLD && wrote) {
        for (const seed of seeds) {
          if (!seed.goal) continue;
          seed.goal = null;
          seed.vx = 60 + Math.random() * 160;
          seed.vy = -40 - Math.random() * 130;
        }
      }
      if (since > HOLD + 2.4) {
        // Todas já se foram: nasce outra flor.
        empty = -1;
        wrote = false;
        age = 0;
        for (const seed of seeds) seed.loose = false;
      }

      context.setTransform(1, 0, 0, 1, 0, 0);
      context.drawImage(scenery, 0, 0);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);

      // Caule e folhas.
      context.strokeStyle = context.fillStyle = paint.stem;
      context.lineCap = "round";
      context.lineWidth = Math.max(3, radius * 0.045);
      context.beginPath();
      context.moveTo(root.x, root.y);
      context.quadraticCurveTo(root.x + sway * height * 0.06, mix(root.y, head.y, 0.55), head.x, head.y);
      context.stroke();

      if (bud > 0 || petals > 0) {
        if (petals > 0) {
          context.strokeStyle = paint.petal;
          context.lineWidth = radius * 0.05;
          for (let ring = 3; ring > 0; ring--)
            for (let one = 0; one < 34; one++) {
              const angle = (one / 34) * Math.PI * 2 + ring * 0.4;
              const long = radius * (0.24 + ring * 0.13) * petals;
              context.globalAlpha = 0.55 + ring * 0.15;
              context.beginPath();
              context.moveTo(head.x, head.y);
              context.lineTo(head.x + Math.cos(angle) * long, head.y + Math.sin(angle) * long * 0.62 - radius * 0.06);
              context.stroke();
            }
          context.globalAlpha = 1;
        }
        context.fillStyle = paint.stem;
        context.beginPath();
        context.ellipse(head.x, head.y, radius * 0.13, radius * mix(0.12, 0.24, bud), 0, 0, Math.PI * 2);
        context.fill();
      }

      const place = (seed: Flyer, x: number, y: number, angle: number, size: number, squash: number, blur: number, alpha: number) => {
        const cos = Math.cos(angle) * ratio;
        const sin = Math.sin(angle) * ratio;
        context.globalAlpha = alpha;
        context.setTransform(cos, sin, -sin * squash, cos * squash, x * ratio, y * ratio);
        context.drawImage(tufts[blur], -size / 2, -size / 2, size, size);
      };

      if (puff > 0) {
        context.strokeStyle = paint.seed;
        const spread = radius * mix(0.3, 1, puff);
        // Primeiro as de trás, depois as da frente.
        for (const front of [false, true]) {
          context.setTransform(ratio, 0, 0, ratio, 0, 0);
          context.globalAlpha = (front ? 0.62 : 0.3) * puff;
          context.lineWidth = 0.9;
          context.beginPath();
          for (const seed of seeds) {
            if (seed.loose || seed.z > 0 !== front) continue;
            context.moveTo(head.x + seed.x * spread * 0.14, head.y + seed.y * spread * 0.14);
            context.lineTo(head.x + seed.x * spread * 0.86, head.y + seed.y * spread * 0.86);
          }
          context.stroke();
          for (const seed of seeds) {
            if (seed.loose || seed.z > 0 !== front) continue;
            const flutter = force * Math.sin(time * 40 + seed.phase) * 0.05;
            place(seed, head.x + seed.x * spread * (0.86 + flutter), head.y + seed.y * spread * (0.86 + flutter), Math.atan2(seed.y, seed.x) + Math.PI / 2, radius * 0.4 * mix(0.4, 1, puff), Math.max(0.3, Math.abs(seed.z)), 0, (front ? 0.85 : 0.4) * puff);
          }
        }
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.globalAlpha = 1;
        context.fillStyle = paint.core;
        context.beginPath();
        context.arc(head.x, head.y, radius * 0.13, 0, Math.PI * 2);
        context.fill();
      }

      for (const seed of seeds) {
        if (!seed.loose) continue;
        if (seed.goal) {
          if (still) {
            [seed.px, seed.py] = [seed.goal.x, seed.goal.y];
          } else {
            seed.vx += ((seed.goal.x + Math.sin(time * 1.3 + seed.phase) * 1.6 - seed.px) * 22 - seed.vx * 7.5) * seconds;
            seed.vy += ((seed.goal.y + Math.cos(time * 1.1 + seed.phase) * 1.6 - seed.py) * 22 - seed.vy * 7.5) * seconds;
          }
          seed.near += (script - seed.near) * Math.min(1, seconds * 3);
          seed.lean += (Math.sin(time + seed.phase) * 0.2 - seed.lean) * Math.min(1, seconds * 4);
        } else {
          // O ar em volta faz redemoinhos lentos.
          const swirl = Math.sin(seed.px * 0.006 + time * 0.7 + seed.phase * 0.3) + Math.cos(seed.py * 0.008 - time * 0.5);
          seed.vx += ((42 + swirl * 34 + force * 260) * Math.sign(rest.x - origin.x || 1) - seed.vx) * seconds * 0.9;
          seed.vy += (-16 + Math.cos(seed.px * 0.007 - time * 0.9 + seed.phase) * 42 - seed.vy) * seconds * 0.9;
          seed.near += (0.4 + (seed.phase % 1) * 1.5 - seed.near) * seconds * 0.5;
          seed.lean += (Math.max(-0.9, Math.min(0.9, seed.vx * 0.004)) - seed.lean) * Math.min(1, seconds * 3);
        }
        seed.px += seed.vx * seconds;
        seed.py += seed.vy * seconds;
        const gone = seed.px < -260 || seed.px > width + 260 || seed.py < -260 || seed.py > height + 260;
        if (gone) continue;
        const size = radius * 0.44 * seed.near;
        const [sin, cos] = [Math.sin(seed.lean), Math.cos(seed.lean)];
        const blur = seed.near > 1.55 ? 2 : seed.near > 1.25 ? 1 : 0;
        const alpha = blur ? 0.6 : 0.92;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        // Escrevendo, os cabinhos quase somem: sobram as letras.
        context.globalAlpha = seed.goal ? 0.25 : alpha;
        context.strokeStyle = paint.seed;
        context.lineWidth = 0.9 * seed.near;
        context.beginPath();
        context.moveTo(seed.px, seed.py);
        context.lineTo(seed.px - sin * size * 0.72, seed.py + cos * size * 0.72);
        context.stroke();
        context.strokeStyle = paint.core;
        context.lineWidth = 1.7 * seed.near;
        context.beginPath();
        context.moveTo(seed.px - sin * size * 0.72, seed.py + cos * size * 0.72);
        context.lineTo(seed.px - sin * size * 0.84, seed.py + cos * size * 0.84);
        context.stroke();
        place(seed, seed.px, seed.py, seed.lean, size, seed.goal ? 0.85 : 0.5, blur, alpha);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.globalAlpha = 1;
    },
  });

  return {
    canvas,
    paint(next: Dusk) {
      paint = next;
      resize();
    },
    stop() {
      loop.stop();
      stopSizing();
      canvas.remove();
    },
  };
}
