import { createLoop, onSize } from "../loop";
import { NOTES } from "./song";

export type Paint = { sky: [string, string, string]; orb: string; halo: string; hill: [string, string]; back: string; front: string; blade: string; lit: string; stone: string; ink: string; star: number };
export const PAINTS: Record<"light" | "dark", Paint> = {
  light: { sky: ["#ffb35c", "#ffcf7d", "#ffe9b8"], orb: "#fff6d8", halo: "#fff1c0", hill: ["#e99a54", "#c9793f"], back: "#8d9a3b", front: "#4c6b2b", blade: "#6d8632", lit: "#fff7c9", stone: "#8b5b3e", ink: "#2c2413", star: 0 },
  dark: { sky: ["#0a1030", "#14224a", "#27406a"], orb: "#f3ecc8", halo: "#9fb4d8", hill: ["#16294c", "#0f1f3a"], back: "#12332f", front: "#071a1a", blade: "#1c4a3c", lit: "#d6ff8a", stone: "#2c3550", ink: "#050d14", star: 1 },
};
/** A cor de cada grilo: a mesma nos dois aparelhos, para dar para saber quem cantou. */
export const COATS = ["#b9d94a", "#f2a541", "#e8735a", "#5cc0a8", "#c98be0", "#f0d24a", "#7fb0f0", "#f09ab8"] as const;
const shade = (hex: string, by: number) => `rgb(${[1, 3, 5].map((at) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(at, at + 2), 16) * by)))).join(" ")})`;

/** O que um grilo está fazendo, cada coisa de 0 a 1. */
export type Act = { sing: number; listen: number; doubt: number; joy: number };
export type Role = "rest" | "sing" | "listen" | "doubt" | "joy";
const ROLES: readonly Exclude<Role, "rest">[] = ["sing", "listen", "doubt", "joy"];

type Actor = { role: Role; act: Act; coat: string; x: number; y: number; size: number; way: 1 | -1; blink: number; joyed: number };

/** Um grilo de perfil, com a cara virada para quem olha. `u` é o tamanho dele. */
function drawCricket(c: CanvasRenderingContext2D, one: Actor, ink: string, time: number, still: boolean) {
  const { act, coat, size: u, way } = one;
  const [dark, light] = [shade(coat, 0.72), shade(coat, 1.16)];
  const hop = still ? 0 : Math.abs(Math.sin(one.joyed * 9)) * act.joy * 0.22;
  const sway = still ? 0 : Math.sin(time * 1.3 + one.x) * 0.012;
  c.save();
  c.translate(one.x, one.y - hop * u);
  c.scale(way * u, u);
  c.rotate(-act.joy * 0.05 + sway * 0.5);
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = ink;
  c.lineWidth = 0.022;
  const leg = (points: readonly [number, number][], thick: number, colour: string) => {
    for (const [width, tint] of [[thick + 0.04, ink], [thick, colour]] as const) {
      c.strokeStyle = tint;
      c.lineWidth = width;
      c.beginPath();
      points.forEach(([x, y], at) => (at ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    }
    c.strokeStyle = ink;
    c.lineWidth = 0.022;
  };
  const fill = (colour: string) => {
    c.fillStyle = colour;
    c.fill();
    c.stroke();
  };
  // As pernas de trás do lado de lá, e a barriga em anéis.
  leg([[-0.14, 0.06], [-0.46, -0.2], [-0.6, 0.3]], 0.05, dark);
  leg([[0.02, 0.1], [-0.04, 0.3]], 0.035, dark);
  c.beginPath();
  c.ellipse(-0.36, 0.05, 0.4, 0.155, 0.1, 0, 7);
  fill(light);
  c.lineWidth = 0.012;
  for (let band = 0; band < 5; band++) {
    c.beginPath();
    c.ellipse(-0.3 - band * 0.085, 0.06 - band * 0.008, 0.03, 0.14 - band * 0.014, 0.1, -1.2, 1.3);
    c.stroke();
  }
  c.lineWidth = 0.022;
  // As asas: cantar é raspar uma na outra.
  for (const wing of [0, 1]) {
    const rub = still ? 0 : Math.sin(time * 74 + wing * Math.PI) * 0.055 * act.sing;
    c.save();
    c.translate(0.04, -0.07);
    c.rotate(act.sing * (0.34 + wing * 0.13) + rub + wing * 0.03);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-0.16, -0.2, -0.56, -0.2, -0.78, -0.015);
    c.bezierCurveTo(-0.56, 0.1, -0.2, 0.12, 0, 0.03);
    c.closePath();
    fill(wing ? coat : dark);
    c.lineWidth = 0.01;
    for (const vein of [-0.1, -0.04, 0.02]) {
      c.beginPath();
      c.moveTo(-0.08, vein * 0.4);
      c.quadraticCurveTo(-0.34, vein * 1.5, -0.66, vein * 0.5);
      c.stroke();
    }
    c.lineWidth = 0.022;
    c.restore();
  }
  // A perna de pular, e a da frente: é nela que o grilo tem o ouvido.
  leg([[-0.1, 0.1], [-0.38, -0.27], [-0.5, 0.06], [-0.44, 0.32], [-0.35, 0.33]], 0.05, coat);
  c.beginPath();
  c.ellipse(-0.235, -0.085, 0.195, 0.07, 0.92, 0, 7);
  fill(coat);
  leg([[0.06, 0.1], [0.1, 0.32], [0.16, 0.33]], 0.04, coat);
  c.beginPath();
  c.ellipse(0.06, 0.0, 0.17, 0.165, 0, 0, 7);
  fill(dark);

  c.save();
  c.translate(0.24, -0.05);
  c.rotate(act.doubt * 0.3 - act.listen * 0.12 + act.sing * -0.1 + (still ? 0 : Math.sin(time * 5) * 0.03 * act.sing));
  // As antenas ficam em pé para ouvir, e caem na dúvida.
  const lift = act.listen * 0.5 + act.joy * 0.35 - act.doubt * 0.45;
  for (const side of [-1, 1]) {
    const wave = still ? 0 : Math.sin(time * (1.7 + side * 0.3) + side) * 0.05 + Math.sin(time * 31) * 0.015 * act.sing;
    c.beginPath();
    c.moveTo(0.05 + side * 0.07, -0.19);
    c.quadraticCurveTo(0.08 + side * 0.16, -0.48 - lift * 0.12, 0.2 + side * 0.3 + wave - act.listen * 0.06, -0.62 - lift * 0.3 + wave);
    c.stroke();
    c.beginPath();
    c.arc(0.2 + side * 0.3 + wave - act.listen * 0.06, -0.62 - lift * 0.3 + wave, 0.02, 0, 7);
    c.fillStyle = ink;
    c.fill();
  }
  c.beginPath();
  c.ellipse(0.07, -0.02, 0.225, 0.215, 0, 0, 7);
  fill(coat);
  c.beginPath();
  c.ellipse(-0.03, 0.06, 0.04, 0.026, 0, 0, 7);
  c.ellipse(0.19, 0.06, 0.04, 0.026, 0, 0, 7);
  c.fillStyle = "rgb(255 120 90 / 0.4)";
  c.fill();
  const lids = one.blink > 0 ? Math.sin(one.blink * Math.PI) : 0;
  for (const side of [-1, 1]) {
    const wide = 0.082 + act.listen * 0.014 - (side < 0 ? act.doubt * 0.022 : -act.doubt * 0.012);
    const [x, y] = [0.08 + side * 0.098, -0.07];
    c.beginPath();
    c.ellipse(x, y, wide, wide * (1 - lids * 0.92) * (1 - act.joy * 0.0), 0, 0, 7);
    fill("#fffdf2");
    if (lids < 0.7) {
      c.beginPath();
      c.arc(x + 0.022 + act.listen * 0.012, y + 0.004 - act.doubt * 0.026, wide * 0.5, 0, 7);
      c.fillStyle = ink;
      c.fill();
      c.beginPath();
      c.arc(x + 0.036, y - 0.02, wide * 0.17, 0, 7);
      c.fillStyle = "#fff";
      c.fill();
    }
    // A sobrancelha só aparece quando ele não entendeu.
    if (act.doubt > 0.05) {
      c.globalAlpha = act.doubt;
      c.lineWidth = 0.028;
      c.beginPath();
      c.moveTo(x - 0.07, y - 0.12 - (side > 0 ? 0.05 : 0));
      c.lineTo(x + 0.07, y - 0.12 + (side > 0 ? -0.02 : 0.035));
      c.stroke();
      c.lineWidth = 0.022;
      c.globalAlpha = 1;
    }
  }
  c.beginPath();
  const open = act.joy * 0.75 + act.sing * (still ? 0.4 : 0.35 + 0.25 * Math.sin(time * 26));
  if (act.doubt > 0.4) {
    c.moveTo(0.04, 0.1);
    c.quadraticCurveTo(0.07, 0.075, 0.1, 0.1);
    c.quadraticCurveTo(0.125, 0.12, 0.15, 0.095);
    c.stroke();
  } else if (open > 0.12) {
    c.moveTo(0.015, 0.075);
    c.quadraticCurveTo(0.08, 0.1 + open * 0.15, 0.15, 0.075);
    c.closePath();
    fill("#7a2230");
  } else {
    c.moveTo(0.025, 0.08);
    c.quadraticCurveTo(0.08, 0.125, 0.145, 0.078);
    c.stroke();
  }
  c.restore();

  // Ouvindo, ele levanta a perna da frente, com o ouvido virado para o som.
  const [x, y] = [0.3 + act.listen * 0.22, 0.33 - act.listen * 0.5];
  const knee: [number, number] = [0.26 + act.listen * 0.15, 0.16 - act.listen * 0.06];
  leg([[0.14, 0.08], knee, [x, y], [x + 0.05, y + 0.005 - act.listen * 0.04]], 0.045, coat);
  if (act.listen > 0.05) {
    const middle: [number, number] = [(knee[0] + x) / 2, (knee[1] + y) / 2];
    c.globalAlpha = act.listen;
    c.beginPath();
    c.ellipse(middle[0], middle[1], 0.03, 0.042, 0.4, 0, 7);
    fill("#fffdf2");
    for (let ring = 1; ring < 3; ring++) {
      const grow = still ? ring * 0.5 : ((time * 1.4 + ring / 2) % 1);
      c.globalAlpha = act.listen * (1 - grow) * 0.8;
      c.beginPath();
      c.arc(middle[0], middle[1], 0.06 + grow * 0.15, -0.9, 0.9);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  c.restore();
}

type Blade = { x: number; tall: number; lean: number; wide: number; slow: number };
const roll = (at: number) => {
  const value = Math.sin(at * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
};

export type Place = { x: number; y: number; size: number };
/** Onde cada grilo fica. Em tela de pé, o outro sobe: assim os dois cabem inteiros. */
/** `free` é a largura que sobra ao lado do painel: nenhum dos dois pode ficar atrás dele. */
export function placesOf(free: number, height: number, foot: number): { mine: Place; theirs: Place; ground: number; /** Um acima do outro: não cabem lado a lado. */ tall: boolean } {
  const tall = free < 560;
  const ground = Math.max(height * (tall ? 0.34 : 0.5), Math.min(height * 0.8, foot - 18));
  const size = Math.min(tall ? free * 0.36 : free * 0.25, (ground - 60) * (tall ? 0.34 : 0.46), 250);
  return { ground, tall, mine: { x: free * (tall ? 0.33 : 0.27), y: ground - size * 0.37, size }, theirs: tall ? { x: free * 0.7, y: ground - size * 1.9, size: size * 0.78 } : { x: free * 0.74, y: ground - size * 0.5, size: size * 0.86 } };
}

type Options = { paint: Paint; still: boolean; /** Onde o painel começa, embaixo e à direita. */ foot(): { low: number; free: number }; /** A força de cada uma das 32 notas agora, de 0 a 1. */ notes(): readonly number[]; onPlaces(places: ReturnType<typeof placesOf>): void };

export function mountMeadow(host: HTMLElement, { paint: first, still, foot, notes, onPlaces }: Options) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const c = canvas.getContext("2d", { alpha: false })!;
  const back = document.createElement("canvas");
  let paint = first;
  let [width, height] = [1, 1];
  let level = 0;
  let foothold = { low: 0, free: 1 };
  let places = placesOf(1, 1, 1);
  let clock = 0;
  let checked = -1;
  let gust = 0;
  const glow = new Float32Array(NOTES);
  const actor = (coat: string, way: 1 | -1): Actor => ({ role: "rest", act: { sing: 0, listen: 0, doubt: 0, joy: 0 }, coat, x: 0, y: 0, size: 1, way, blink: -1 - way, joyed: 0 });
  const actors = { mine: actor(COATS[0], 1), theirs: actor(COATS[1], -1) };
  const behind: Blade[] = Array.from({ length: 46 }, (_, at) => ({ x: (at + roll(at)) / 46, tall: 0.5 + roll(at + 90) * 0.7, lean: (roll(at + 30) - 0.5) * 0.5, wide: 0.6 + roll(at + 60) * 0.7, slow: 0.7 + roll(at + 7) * 0.6 }));
  const ahead: Blade[] = Array.from({ length: 34 }, (_, at) => ({ x: (at + roll(at + 200)) / 34, tall: 0.24 + roll(at + 290) * 0.3, lean: (roll(at + 230) - 0.5) * 0.6, wide: 0.9 + roll(at + 260) * 0.8, slow: 0.6 + roll(at + 207) * 0.5 }));

  const scenery = () => {
    const sharp = canvas.width / width;
    [back.width, back.height] = [canvas.width, canvas.height];
    const b = back.getContext("2d")!;
    b.setTransform(sharp, 0, 0, sharp, 0, 0);
    const sky = b.createLinearGradient(0, 0, 0, places.ground);
    paint.sky.forEach((colour, at) => sky.addColorStop(at / 2, colour));
    b.fillStyle = sky;
    b.fillRect(0, 0, width, height);
    b.fillStyle = "#fff";
    for (let at = 0; at < 90 && paint.star; at++) {
      b.globalAlpha = 0.25 + roll(at + 3) * 0.6;
      b.beginPath();
      b.arc(roll(at) * width, roll(at + 400) * places.ground * 0.85, 0.5 + roll(at + 50) * 1.1, 0, 7);
      b.fill();
    }
    b.globalAlpha = 1;
    const orb = { x: Math.min(width, foothold.free) * 0.53, y: places.ground * 0.36, r: Math.min(width, places.ground) * 0.17 };
    const halo = b.createRadialGradient(orb.x, orb.y, orb.r * 0.8, orb.x, orb.y, orb.r * 3.4);
    halo.addColorStop(0, `${paint.halo}88`);
    halo.addColorStop(1, `${paint.halo}00`);
    b.fillStyle = halo;
    b.fillRect(0, 0, width, height);
    b.fillStyle = paint.orb;
    b.beginPath();
    b.arc(orb.x, orb.y, orb.r, 0, 7);
    b.fill();
    paint.hill.forEach((colour, at) => {
      b.fillStyle = colour;
      b.beginPath();
      b.moveTo(0, height);
      for (let x = 0; x <= width + 20; x += 20) b.lineTo(x, places.ground - places.ground * (0.2 - at * 0.09) - Math.sin(x * (0.004 + at * 0.003) + at * 2.2) * places.ground * 0.06);
      b.lineTo(width, height);
      b.fill();
    });
  };
  const settle = () => {
    places = placesOf(Math.min(width, foothold.free), height, foothold.low || height);
    Object.assign(actors.mine, places.mine);
    Object.assign(actors.theirs, places.theirs);
    scenery();
    onPlaces(places);
  };
  const resize = () => {
    const sharp = Math.min(devicePixelRatio, [2, 1.4, 1][level]);
    [canvas.width, canvas.height] = [Math.round(width * sharp), Math.round(height * sharp)];
    settle();
  };
  const unsize = onSize(host, (wide, tall) => {
    [width, height] = [wide, tall];
    foothold = foot();
    resize();
  });

  const blade = ({ x, tall, lean, wide, slow }: Blade, base: number, high: number, colour: string) => {
    const wind = still ? 0 : (Math.sin(clock * slow + x * 9) * 0.07 + gust * 0.4 * Math.sin(clock * 7 + x * 14) + gust * 0.5) * tall;
    const [px, tip] = [x * width, { x: x * width + (lean * tall * 0.7 + wind) * high, y: base - tall * high }];
    const half = wide * Math.max(3, Math.min(7, width / 190));
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(px - half, base);
    c.quadraticCurveTo(px - half * 0.5, base - tall * high * 0.55, tip.x, tip.y);
    c.quadraticCurveTo(px + half * 0.9, base - tall * high * 0.5, px + half, base);
    c.fill();
    return tip;
  };
  const stone = ({ x, y, size }: Place, high: number) => {
    c.fillStyle = paint.stone;
    c.beginPath();
    const top = y + size * 0.33;
    c.moveTo(x - size * 0.82, top + high);
    c.bezierCurveTo(x - size * 0.84, top - size * 0.05, x - size * 0.4, top - size * 0.02, x, top);
    c.bezierCurveTo(x + size * 0.45, top - size * 0.03, x + size * 0.72, top + size * 0.02, x + size * 0.7, top + high);
    c.fill();
    c.fillStyle = "rgb(255 255 255 / 0.12)";
    c.beginPath();
    c.ellipse(x - size * 0.06, top + size * 0.035, size * 0.5, size * 0.025, 0, 0, 7);
    c.fill();
  };

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = next;
      resize();
    },
    step(seconds) {
      clock += seconds;
      if (clock - checked > 0.3) {
        checked = clock;
        const next = foot();
        if (Math.abs(next.low - foothold.low) > 1 || Math.abs(next.free - foothold.free) > 1) {
          foothold = next;
          settle();
        }
      }
      gust *= Math.exp(-seconds * 1.1);
      const ease = (pace: number) => 1 - Math.exp(-seconds * pace);
      for (const one of Object.values(actors)) {
        for (const role of ROLES) one.act[role] += ((one.role === role ? 1 : 0) - one.act[role]) * ease(role === "sing" ? 16 : 8);
        one.joyed = one.role === "joy" ? one.joyed + seconds : 0;
        one.blink += seconds * (one.blink > 0 ? 6 : 1);
        if (one.blink > 1) one.blink = -1.6 - Math.random() * 3;
      }
      const heard = notes();
      for (let note = 0; note < NOTES; note++) glow[note] += (Math.min(1, heard[note] ?? 0) - glow[note]) * ease((heard[note] ?? 0) > glow[note] ? 60 : 7);

      const sharp = canvas.width / width;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(back, 0, 0);
      c.setTransform(sharp, 0, 0, sharp, 0, 0);
      const { ground } = places;
      const high = Math.min(height * 0.34, 260);
      for (const one of behind) blade(one, ground + 30, high, paint.back);
      stone(places.theirs, places.tall ? places.theirs.size * 0.42 : height);
      drawCricket(c, actors.theirs, paint.ink, clock + 3, still);
      // Trinta e duas folhas, uma para cada nota. A que acende é a que está soando.
      for (let note = 0; note < NOTES; note++) {
        const x = (note + 0.5) / NOTES;
        const tip = blade({ x, tall: 0.44 + 0.13 * Math.sin(note * 2.1) + note * 0.004, lean: Math.sin(note * 1.3) * 0.16, wide: 0.72, slow: 0.9 }, ground + 40, high, paint.blade);
        if (glow[note] < 0.03) continue;
        c.globalAlpha = glow[note];
        c.fillStyle = paint.lit;
        c.beginPath();
        c.arc(tip.x, tip.y, 3 + glow[note] * 4, 0, 7);
        c.fill();
        c.globalAlpha = glow[note] * 0.28;
        c.beginPath();
        c.arc(tip.x, tip.y, 9 + glow[note] * 13, 0, 7);
        c.fill();
        c.globalAlpha = 1;
      }
      stone(places.mine, height);
      drawCricket(c, actors.mine, paint.ink, clock, still);
      for (const one of ahead) blade(one, height > ground + 90 ? ground + 86 : height + 4, high, paint.front);
      c.fillStyle = paint.front;
      c.fillRect(0, Math.min(height, ground + 84), width, height);
    },
  });

  return {
    paint(next: Paint) {
      paint = next;
      scenery();
    },
    role: (who: "mine" | "theirs", role: Role) => void (actors[who].role = role),
    coat: (who: "mine" | "theirs", at: number) => void (actors[who].coat = COATS[at & 7]),
    /** Um vento passa pela grama: foi ele que atrapalhou. */
    blow: () => void (gust = 1),
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
export type Meadow = ReturnType<typeof mountMeadow>;
