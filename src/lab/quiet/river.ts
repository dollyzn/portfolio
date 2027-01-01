import { createLoop, onSize } from "../loop";
import { anteater, butterfly, caiman, capybara, cut, eyes, frog, heron, jaguar, kiskadee, luck, rider, toucan, type Inks } from "./beasts";
import { inkAt, type Here, type Visit } from "./visit";

type Pen = CanvasRenderingContext2D;
type Options = {
  inks: Inks;
  still: boolean;
  visit: Visit;
  /** Passou um quadro: é aqui que a paciência conta. */
  onStep(seconds: number): void;
};
const LAYERS = ["sky", "leaf", "water", "line"] as const;
type Layer = (typeof LAYERS)[number];
const soft = (part: number) => part * part * (3 - 2 * part);
const mix = (from: number, to: number, part: number) => from + (to - from) * part;

/** A beira do rio, em gravura: cada tinta é uma folha, e elas se somam com o tempo. */
export function mountRiver(host: HTMLElement, { inks, still, visit, onStep }: Options) {
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d")!;
  host.append(canvas);
  const sheets = Object.fromEntries(LAYERS.map((name) => [name, document.createElement("canvas")])) as Record<Layer, HTMLCanvasElement>;
  let [wide, tall, ratio, level] = [1, 1, 1, 0];
  /** O tamanho de uma unidade dos bichos, em pixels. */
  let unit = 1;
  /** A altura da margem de lá, da água e da margem de cá. */
  let [far, water, near] = [0, 0, 0];
  let clock = 0;
  /** As tintas na folha agora. Elas entram devagar e somem depressa. */
  const shown = { leaf: 0, water: 0, sun: 0, night: 0 };
  let burst = { x: 0, y: 0, age: 9 };
  const splashes: { x: number; y: number; age: number; size: number }[] = [];

  const hill = (out: Pen, base: number, rise: number, seed: number, bumps: number) => {
    out.beginPath();
    out.moveTo(-10, base);
    for (let x = -10; x <= wide + 10; x += 8) out.lineTo(x, heightOf(x, base, rise, seed, bumps));
    out.lineTo(wide + 10, base);
    out.closePath();
  };
  const heightOf = (x: number, base: number, rise: number, seed: number, bumps: number) => {
    const at = (x / Math.max(700, wide)) * bumps + seed;
    return base - rise * (0.55 + 0.3 * Math.sin(at) + 0.15 * Math.sin(at * 2.3 + seed * 3));
  };
  /** Um buriti: a palmeira da beira d'água. */
  const palm = (out: Pen, x: number, y: number, size: number, seed: number) => {
    const lean = (luck(seed) - 0.5) * 0.24 * size;
    out.beginPath();
    out.moveTo(x - size * 0.035, y);
    out.quadraticCurveTo(x + lean * 0.2, y - size * 0.6, x + lean - size * 0.015, y - size);
    out.lineTo(x + lean + size * 0.02, y - size);
    out.quadraticCurveTo(x + lean * 0.3 + size * 0.05, y - size * 0.6, x + size * 0.04, y);
    for (let leaf = 0; leaf < 11; leaf++) {
      const angle = -Math.PI * (leaf / 10) + (luck(seed + leaf) - 0.5) * 0.2;
      const long = size * (0.3 + luck(seed + leaf * 0.7) * 0.14);
      const [tx, ty] = [x + lean + Math.cos(angle) * long, y - size + Math.sin(angle) * long * 0.8 + size * 0.12];
      const [mx, my] = [x + lean + Math.cos(angle) * long * 0.55, y - size + Math.sin(angle) * long * 0.8 - size * 0.05];
      out.moveTo(x + lean, y - size + size * 0.02);
      out.quadraticCurveTo(mx, my - size * 0.03, tx, ty);
      out.quadraticCurveTo(mx, my + size * 0.05, x + lean, y - size - size * 0.02);
    }
    out.fill();
  };
  const branchAt = (x: number) => {
    const part = (wide - x) / wide;
    return tall * 0.245 - Math.sin(Math.min(1, part / 0.62) * 2.4) * tall * 0.035 + part * tall * 0.02;
  };
  const sunAt = () => ({ x: wide * (wide < tall ? 0.27 : 0.37), y: far - tall * 0.13, r: Math.min(wide * 0.13, tall * 0.1) });

  /** Cada tinta na sua folha. Só refeito quando o tamanho ou o tema muda. */
  const print = (inks: Inks) => {
    const start = (name: Layer) => {
      const sheet = sheets[name];
      sheet.width = canvas.width;
      sheet.height = canvas.height;
      const out = sheet.getContext("2d")!;
      out.setTransform(ratio, 0, 0, ratio, 0, 0);
      return out;
    };
    const { x: sx, y: sy, r } = sunAt();
    const sky = start("sky");
    sky.fillStyle = inks.sky;
    sky.fillRect(0, 0, wide, far + 4);
    // Faixas cavadas em volta do sol.
    sky.globalCompositeOperation = "destination-out";
    sky.beginPath();
    for (let ring = 1; ring < 26; ring++)
      for (let turn = 0; turn < 7 + ring * 4; turn++) {
        const seed = ring * 50 + turn;
        const angle = (turn / (7 + ring * 4)) * Math.PI * 2 + luck(seed) * 0.1;
        const away = r * (1 + ring * 0.42);
        if (luck(seed + 0.5) > 0.2) cut(sky, sx + Math.cos(angle) * away, sy + Math.sin(angle) * away, angle + Math.PI / 2, r * (0.5 + luck(seed + 0.2) * 0.5), 1.2 + ring * 0.07);
      }
    sky.fill();
    sky.globalCompositeOperation = "source-over";
    sky.fillStyle = inks.sun;
    sky.beginPath();
    sky.arc(sx, sy, r, 0, 7);
    sky.fill();
    // O morro tampa o pé do sol.
    sky.fillStyle = inks.sky;
    hill(sky, far + 2, tall * 0.13, 1.2, 7);
    sky.fill();

    const leaf = start("leaf");
    leaf.fillStyle = inks.leaf;
    leaf.globalAlpha = 0.5;
    hill(leaf, far + 2, tall * 0.13, 1.2, 7);
    leaf.fill();
    leaf.globalAlpha = 1;
    hill(leaf, far + 2, tall * 0.075, 4, 9);
    leaf.fill();
    leaf.fillRect(0, far, wide, water - far);
    leaf.fillRect(0, near - unit * 8, wide, tall - near + unit * 8);

    const river = start("water");
    river.fillStyle = inks.water;
    river.fillRect(0, water, wide, near - water + unit * 30);

    const ink = start("line");
    ink.strokeStyle = ink.fillStyle = inks.ink;
    ink.lineWidth = Math.max(1.5, unit * 1.8);
    ink.beginPath();
    ink.arc(sx, sy, r, 0, 7);
    ink.stroke();
    const ridge = (rise: number, seed: number, bumps: number, count: number, lean: number) => {
      hill(ink, far + 2, rise, seed, bumps);
      // O papel cobre o que está atrás, e a goiva faz a sombra.
      ink.globalCompositeOperation = "destination-out";
      ink.fill();
      ink.globalCompositeOperation = "source-over";
      ink.stroke();
      ink.save();
      ink.clip();
      ink.beginPath();
      for (let at = 0; at < count; at++) {
        const x = luck(at + seed) * wide;
        const top = heightOf(x, far, rise, seed, bumps);
        cut(ink, x, mix(top, far, 0.1 + luck(at + seed * 2) * 0.9), lean + luck(at * 3) * 0.3, unit * (14 + luck(at * 7) * 20), unit * 1.3);
      }
      ink.fill();
      ink.restore();
    };
    const many = Math.round(wide / 7);
    ridge(tall * 0.13, 1.2, 7, many, 0.9);
    ridge(tall * 0.075, 4, 9, many * 1.3, 2.2);
    // A mata da outra margem.
    ink.beginPath();
    ink.moveTo(0, water);
    for (let x = 0; x <= wide + 12; x += 12) ink.lineTo(x, far - unit * (4 + luck(Math.round(x / 12)) * 14));
    ink.lineTo(wide, water);
    ink.fill();
    const palms = Math.max(5, Math.round(wide / (unit * 120)));
    for (let at = 0; at < palms; at++) palm(ink, ((at + 0.2 + luck(at + 5) * 0.6) / palms) * wide, far + unit * 4, unit * (52 + luck(at + 9) * 48), at);
    // Os riscos da água e o reflexo da mata.
    ink.beginPath();
    for (let at = 0; at < wide / 5; at++) {
      const deep = luck(at + 0.4) ** 1.6;
      cut(ink, luck(at + 30) * wide, mix(water + 3, near, deep), 0, unit * (24 + deep * 70) * (0.5 + luck(at + 2)), unit * (1.6 + deep * 1.4));
    }
    ink.fill();
    // A margem de cá, quase toda em tinta, com o capim cavado.
    ink.beginPath();
    ink.moveTo(0, tall);
    for (let x = 0; x <= wide + 10; x += 10) ink.lineTo(x, near + unit * (6 * Math.sin(x / (unit * 90)) + luck(Math.round(x / 10)) * 5));
    ink.lineTo(wide, tall);
    ink.fill();
    ink.globalCompositeOperation = "destination-out";
    ink.beginPath();
    for (let at = 0; at < (wide * (tall - near)) / 420; at++) {
      const y = near + unit * 16 + luck(at + 0.8) * (tall - near);
      cut(ink, luck(at + 77) * wide, y, -1.57 + (luck(at + 3) - 0.5) * 0.9, unit * (14 + luck(at + 4) * 26), unit * 1.9);
    }
    ink.fill();
    ink.globalCompositeOperation = "source-over";
    // A árvore da direita e o galho, que é o poleiro.
    const trunk = Math.min(wide * 0.1, unit * 70);
    ink.beginPath();
    ink.moveTo(wide - trunk * 0.55, tall * 1.01);
    ink.bezierCurveTo(wide - trunk * 0.4, tall * 0.6, wide - trunk * 0.8, tall * 0.45, wide - trunk * 0.35, -10);
    ink.lineTo(wide + 20, -10);
    ink.lineTo(wide + 20, tall * 1.01);
    ink.fill();
    const tip = wide * 0.38;
    ink.beginPath();
    ink.moveTo(wide, branchAt(wide) - unit * 5);
    for (let x = wide; x > tip; x -= 10) ink.lineTo(x, branchAt(x) - (1 - (wide - x) / (wide - tip)) * unit * 4);
    ink.lineTo(tip, branchAt(tip));
    for (let x = tip; x < wide; x += 10) ink.lineTo(x, branchAt(x) + unit * (2 + (1 - (wide - x) / (wide - tip)) * 12));
    ink.fill();
    for (let at = 0; at < 22; at++) {
      const x = mix(tip - unit * 6, wide - trunk * 0.7, luck(at + 60));
      const under = at % 3 > 0;
      const angle = (under ? 1.2 : -1.9) + (luck(at + 8) - 0.5) * 1.1;
      const long = unit * (26 + luck(at + 5) * 22);
      if (!under && x > wide * 0.47) continue;
      ink.beginPath();
      cut(ink, x + (Math.cos(angle) * long) / 2, branchAt(x) + (under ? unit * 4 : 0) + (Math.sin(angle) * long) / 2, angle, long, unit * 11);
      ink.fill();
    }
    ink.globalCompositeOperation = "destination-out";
    ink.beginPath();
    for (let at = 0; at < 46; at++) cut(ink, wide - luck(at + 21) * trunk * 0.55, luck(at + 90) * tall, 1.5 + (luck(at) - 0.5) * 0.3, unit * (30 + luck(at + 1) * 40), unit * 1.6);
    ink.fill();
    ink.globalCompositeOperation = "source-over";
  };

  const size = () => {
    ratio = Math.min(2, devicePixelRatio) * [1, 0.75, 0.55][level];
    canvas.width = Math.round(wide * ratio);
    canvas.height = Math.round(tall * ratio);
    unit = Math.min(1.7, tall / 720, wide / 500);
    far = tall * 0.43;
    water = tall * 0.47;
    near = tall * (wide < tall ? 0.67 : 0.71);
    print(inks);
  };
  const unsize = onSize(host, (nextWide, nextTall) => {
    [wide, tall] = [nextWide, nextTall];
    size();
  });

  /** Um bicho em um ponto da tela. `flip` o faz olhar para a esquerda. */
  const put = (x: number, y: number, scale: number, draw: () => void, { flip = false, turn = 0, under = null as number | null } = {}) => {
    pen.save();
    if (under !== null) {
      // Só o que está acima da linha d'água.
      pen.beginPath();
      pen.rect(0, 0, wide, under);
      pen.clip();
    }
    pen.translate(x, y);
    pen.rotate(turn);
    pen.scale(unit * scale * (flip ? -1 : 1), unit * scale);
    draw();
    pen.restore();
  };
  /** Anéis na água em volta de quem está dentro. */
  const rings = (x: number, y: number, size: number) => {
    pen.strokeStyle = inks.paper;
    for (let at = 0; at < 2; at++) {
      const part = still ? 0.3 + at * 0.35 : (clock * 0.4 + at / 2) % 1;
      pen.globalAlpha = (1 - part) * 0.8;
      pen.lineWidth = unit * 1.8;
      pen.beginPath();
      pen.ellipse(x, y, size * unit * (0.5 + part * 0.7), size * unit * (0.07 + part * 0.1), 0, 0, 7);
      pen.stroke();
    }
    pen.globalAlpha = 1;
  };

  const DRAW: Record<Here["id"], (one: { part: number; away: boolean; go: number; since: number }, time: number) => void> = {
    anteater({ away, go, since }, time) {
      const x = mix(-unit * 170, wide * (wide < tall ? 0.52 : 0.44), away ? soft(go) : go);
      const walk = !still && (away || go < 1) ? since + (away ? go * 4 : 0) + 0.01 : 0;
      put(x, far - unit * 7, 0.64, () => {
        anteater(pen, inks, time, { walk });
        rider(pen, inks);
      }, { flip: away });
    },
    caiman({ part, away, go, since }, time) {
      const x = mix(wide * 0.1, wide * (wide < tall ? 0.5 : 0.46), soft(go)) + Math.sin(since * 0.2) * unit * 6;
      const y = mix(water, near, 0.42);
      put(x, y + (away ? (1 - part) * 26 * unit : Math.max(0, 1 - go * 5) * 26 * unit), 0.9, () => caiman(pen, inks, time), { under: y });
      rings(x + unit * 30, y, 150 * go);
    },
    heron({ away, go, since }, time) {
      const x = wide * (wide < tall ? 0.15 : 0.16);
      const y = mix(water, near, 0.7);
      const lift = 1 - soft(go);
      const dip = !away && since % 11 > 8.6 ? Math.sin(((since % 11) - 8.6) * 1.3) : 0;
      put(x + lift * wide * (away ? -0.25 : -0.1), y - lift * tall * 0.75, 0.95, () => heron(pen, inks, time, { dip: Math.max(0, dip) }), { flip: away, turn: away ? 0.3 * lift : -0.2 * lift, under: y });
      if (go > 0.95) rings(x, y, 60);
    },
    kiskadee({ away, go, since }, time) {
      const x = wide * (wide < tall ? 0.53 : 0.56);
      const lift = 1 - soft(go);
      put(x - lift * wide * (away ? 0.5 : -0.2), branchAt(x) - unit * 2 - lift * tall * 0.34 - (away || still ? 0 : Math.max(0, Math.sin(since * 1.1) - 0.97) * unit * 260), 0.72, () => kiskadee(pen, inks, time, { wing: lift > 0.02 && !still ? 1 : 0, sing: since % 7 > 1.6 && since % 7 < 2.5 ? Math.abs(Math.sin(since * 9)) : 0 }), { flip: true, turn: lift * 0.2 });
    },
    toucan({ away, go, since }, time) {
      const x = wide * (wide < tall ? 0.79 : 0.76);
      const lift = 1 - soft(go);
      put(x + lift * wide * 0.25, branchAt(x) - unit * 2 - lift * tall * 0.3, 0.8, () => toucan(pen, inks, time, { wing: lift > 0.02 && !still ? 1 : 0, open: since % 8 > 5 && since % 8 < 6.4 ? Math.abs(Math.sin(since * 11)) : 0 }), { flip: !away, turn: lift * -0.15 });
    },
    capybara({ away, go, since }, time) {
      const to = wide * (wide < tall ? 0.7 : 0.66);
      const climb = soft(Math.min(1, Math.max(0, (go - 0.35) / 0.65)));
      const x = mix(wide * 1.02, to, soft(go));
      const edge = near - unit * 6;
      const y = mix(edge + unit * 52, near + unit * 18, climb);
      const swim = climb < 0.9;
      put(x, y + (swim && !still ? Math.sin(time * 3) * unit * 2 : 0), 1, () => capybara(pen, inks, time, { walk: !still && go < 1 ? since + go * 3 + 0.01 : 0 }), { flip: !away, under: climb < 1 ? mix(edge, near + unit * 20, climb) : null });
      if (climb < 0.6) rings(x, edge, 120);
    },
    pups({ away, go, since }, time) {
      for (let at = 0; at < 3; at++) {
        const mine = Math.min(1, Math.max(0, go * 1.5 - at * 0.22));
        const x = mix(wide * 1.06, wide * (wide < tall ? 0.5 : 0.53) - at * unit * 74 + unit * 20, soft(mine));
        // Um vem depois do outro, e o último sempre dá uma corridinha.
        const hop = !still && mine < 1 ? Math.abs(Math.sin(since * 8 + at)) * unit * 7 : 0;
        put(x, near + unit * (7 + (at % 2) * 4) - hop, 0.42 - at * 0.03, () => capybara(pen, inks, time + at * 1.3, { walk: !still && mine < 1 ? since + 0.01 : 0, small: true }), { flip: !away });
      }
    },
    frog({ away, go, since }, time) {
      const x = wide * (wide < tall ? 0.2 : 0.3);
      const y = near + unit * 16;
      const jump = away ? 1 - go : 0;
      const pop = away ? 1 : go;
      const beat = since % 4;
      put(x + jump * unit * 120, y - Math.sin(jump * Math.PI) * unit * 110 - jump * unit * 40, 0.78 * (still ? 1 : Math.max(0.01, soft(pop))), () => frog(pen, inks, time, { croak: !away && beat < 0.9 ? Math.sin((beat / 0.9) * Math.PI) ** 0.5 : 0, hop: jump }), { turn: jump * 0.5 });
    },
    butterflies({ away, go }, time) {
      for (let at = 0; at < 4; at++) {
        const turn = time * (0.35 + at * 0.06) + at * 1.9;
        const x = wide * (0.24 + at * 0.17) + Math.sin(turn) * unit * 70;
        const y = near - unit * (30 + at * 14) + Math.sin(turn * 2.3) * unit * 34;
        const gone = 1 - soft(go);
        put(x + (at - 1.5) * gone * unit * 130, y - gone * (away ? tall * 0.7 : -tall * 0.2), 0.52 + at * 0.04, () => butterfly(pen, inks, (still ? 0.2 : time * (away ? 2.4 : 1)) + at * 0.7), { turn: Math.sin(turn * 1.4) * 0.4 });
      }
    },
    fireflies({ go }, time) {
      for (let at = 0; at < 46; at++) {
        const pulse = still ? 0.8 : Math.max(0, Math.sin(time * (0.7 + luck(at) * 0.9) + at * 2.4));
        const x = luck(at + 0.2) * wide + Math.sin(time * 0.3 + at) * unit * 26;
        const y = mix(tall * 0.34, tall * 0.94, luck(at + 0.7)) + Math.cos(time * 0.23 + at * 2) * unit * 20;
        pen.globalAlpha = pulse * go * 0.28;
        pen.fillStyle = inks.gold;
        pen.beginPath();
        pen.arc(x, y, unit * 11, 0, 7);
        pen.fill();
        pen.globalAlpha = pulse * go;
        pen.beginPath();
        pen.arc(x, y, unit * 2.8, 0, 7);
        pen.fill();
      }
      pen.globalAlpha = 1;
    },
    jaguar({ part, away, go, since }, time) {
      const x = wide * 0.5;
      const size = wide < tall ? 1.02 : 1.12;
      const y = tall * (wide < tall ? 0.76 : 0.8);
      // Primeiro dois olhos no escuro. Depois o resto.
      const show = away ? soft(part) : soft(Math.min(1, Math.max(0, (go - 0.45) / 0.55)));
      if (show < 1) {
        pen.globalAlpha = Math.min(1, go * 4);
        put(x, mix(y + unit * 46, y, show), size, () => eyes(pen, inks, since % 2.9 < 0.15 && !still ? 0.1 : 1, 1));
        pen.globalAlpha = 1;
      }
      if (!show) return;
      if (still) pen.globalAlpha = show;
      put(x, still ? y : y + (1 - show) * unit * 190 + Math.sin(time * 1.5) * unit * 1.6, size, () => jaguar(pen, inks, time), { turn: still ? 0 : Math.sin(since * 0.35) * 0.03 });
      pen.globalAlpha = 1;
    },
  };
  const ORDER = ["anteater", "caiman", "heron", "toucan", "kiskadee", "capybara", "pups", "frog", "butterflies"] as const;

  /** O capim da frente, que balança e esconde quem chega. */
  const grass = (time: number) => {
    pen.fillStyle = inks.ink;
    pen.beginPath();
    const blades = Math.round(wide / (unit * 11));
    for (let at = 0; at <= blades; at++) {
      const x = (at / blades) * wide + (luck(at) - 0.5) * unit * 12;
      const middle = Math.abs(x / wide - 0.5) * 2;
      const long = unit * (38 + luck(at + 4) * 52 + middle ** 2 * 60);
      const sway = (still ? 0 : Math.sin(time * 1.1 + x * 0.006) * 9 + Math.sin(time * 2.3 + at) * 2.5) * unit + (luck(at + 9) - 0.5) * unit * 34;
      const half = unit * (3.5 + luck(at + 2) * 3);
      pen.moveTo(x - half, tall + 4);
      pen.quadraticCurveTo(x - half * 0.4, tall - long * 0.5, x + sway, tall - long);
      pen.quadraticCurveTo(x + half, tall - long * 0.45, x + half, tall + 4);
    }
    pen.fill();
  };

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = Math.min(2, next);
      size();
    },
    step(seconds) {
      clock += seconds;
      onStep(seconds);
      for (const name of ["leaf", "water", "sun", "night"] as const) {
        const to = inkAt(name, visit.patience);
        shown[name] += (to - shown[name]) * Math.min(1, seconds * (to < shown[name] ? 4 : 2));
      }
      const time = still ? 0.6 : clock;
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.globalAlpha = 1;
      pen.fillStyle = inks.page;
      pen.fillRect(0, 0, wide, tall);
      const lay = (name: Layer, alpha: number) => {
        if (alpha < 0.004) return;
        pen.globalAlpha = alpha;
        pen.drawImage(sheets[name], 0, 0, wide, tall);
        pen.globalAlpha = 1;
      };
      lay("sky", shown.sun);
      lay("leaf", shown.leaf);
      lay("water", shown.water);
      lay("line", 1);
      // A luz que corre na água.
      pen.fillStyle = inks.paper;
      pen.beginPath();
      for (let at = 0; at < 26; at++) {
        const deep = luck(at + 0.15);
        const pulse = still ? 0.6 : Math.max(0, Math.sin(time * 0.8 + at * 1.7));
        cut(pen, ((luck(at + 40) * wide + time * unit * (5 + deep * 9)) % (wide + 80)) - 40, mix(water + unit * 8, near - unit * 10, deep), 0, unit * (30 + deep * 60) * pulse, unit * 2.2 * pulse);
      }
      pen.fill();

      const here = visit.here;
      const draw = (one: Here) => {
        // Com menos movimento, ninguém viaja: aparece e some no lugar.
        if (still) pen.globalAlpha = one.part;
        DRAW[one.id]({ part: one.part, away: one.away, go: still ? 1 : one.part, since: still ? 3 : one.since }, time + one.id.length * 0.7);
        pen.globalAlpha = 1;
      };
      for (const id of ORDER) {
        const one = here.find((some) => some.id === id);
        if (one) draw(one);
      }
      for (const splash of splashes) {
        splash.age += seconds;
        pen.fillStyle = inks.paper;
        pen.beginPath();
        for (let at = 0; at < 9; at++) {
          const angle = -Math.PI * ((at + 0.5) / 9);
          const away = unit * splash.size * (0.3 + splash.age * 2.2);
          cut(pen, splash.x + Math.cos(angle) * away, splash.y + Math.sin(angle) * away * 0.8 + splash.age ** 2 * unit * 260, angle, unit * 26 * Math.max(0, 1 - splash.age * 1.6), unit * 4);
        }
        pen.fill();
      }
      while (splashes.length && splashes[0].age > 0.7) splashes.shift();
      if (shown.night > 0.004) {
        pen.globalCompositeOperation = "multiply";
        pen.globalAlpha = shown.night;
        pen.fillStyle = inks.dusk;
        pen.fillRect(0, 0, wide, tall);
        pen.globalAlpha = 1;
        pen.globalCompositeOperation = "source-over";
      }
      for (const id of ["jaguar", "fireflies"] as const) {
        const one = here.find((some) => some.id === id);
        if (one) draw(one);
      }
      grass(time);
      // O susto, no lugar em que a pessoa mexeu.
      burst.age += seconds;
      if (burst.age < 0.5 && !still) {
        pen.fillStyle = inks.sun;
        pen.beginPath();
        for (let at = 0; at < 10; at++) {
          const angle = (at / 10) * Math.PI * 2 + 0.3;
          const away = unit * (20 + burst.age * 120);
          cut(pen, burst.x + Math.cos(angle) * away, burst.y + Math.sin(angle) * away, angle, unit * 30 * (1 - burst.age * 2), unit * 4);
        }
        pen.fill();
      }
    },
  });

  return {
    paint(next: Inks) {
      inks = next;
      print(next);
    },
    /** Alguém se mexeu em um ponto da tela, e estes fugiram. */
    scare(gone: readonly Here["id"][], x = wide / 2, y = tall / 2) {
      burst = { x, y, age: 0 };
      if (still) return;
      if (gone.includes("frog")) splashes.push({ x: wide * (wide < tall ? 0.2 : 0.3) + unit * 120, y: near - unit * 8, age: -0.35, size: 40 });
      if (gone.includes("capybara")) splashes.push({ x: wide * 0.86, y: near - unit * 4, age: -0.3, size: 90 });
      if (gone.includes("caiman")) splashes.push({ x: wide * 0.5, y: mix(water, near, 0.42), age: -0.1, size: 60 });
    },
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
export type River = ReturnType<typeof mountRiver>;
