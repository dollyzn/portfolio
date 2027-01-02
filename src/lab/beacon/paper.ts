import { createLoop, onSize } from "../loop";
import { dice, LEG, LONG, NIGHT, NOTICE, SIDE, windOf, type Beast, type Chart, type Rock, type Spot } from "./chart";
import { drawBeast } from "./beasts";
import { HOLE, profileOf } from "./shape";
import { GLOW, type Lamp, type Light } from "./trip";

/** O mapa da sala do farol: papel impresso, e um círculo de luz que corre por cima dele. */
export type Press = { paper: string; shade: string; ink: string; sea: string; accent: string; lamps: Record<Lamp, string> };
/** O que se sabe do barco: de `at` em diante, no relógio da tela, ninguém mais o viu. */
export type Seen = Spot & { h: number; at: number };
export type Desk = { chart: Chart | null; time: number; light: Light; seen: Seen | null; /** O recado do lampião, e quando veio. */ sign: { text: string; at: number } | null; bumps: readonly { x: number; y: number; beast: Beast | null }[]; leg: number };
const MARGIN = 9;
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const NUMERALS = ["I", "II", "III"];

/** O mapa inteiro, em pixels por metro. O papel não muda durante a noite: é desenhado uma vez só. */
export function printChart(chart: Chart, scale: number, { paper, shade, ink, sea, accent }: Press, font: string) {
  const sheet = document.createElement("canvas");
  const [wide, tall] = [(SIDE + MARGIN) * 2, LONG + MARGIN * 4.4];
  sheet.width = Math.round(wide * scale);
  sheet.height = Math.round(tall * scale);
  const c = sheet.getContext("2d")!;
  c.scale(scale, scale);
  c.fillStyle = paper;
  c.fillRect(0, 0, wide, tall);
  const next = dice(chart.seed + 5);
  c.fillStyle = shade;
  for (let at = 0; at < 900; at++) {
    c.globalAlpha = next() * 0.22;
    c.fillRect(next() * wide, next() * tall, 0.3 + next() * 2.4, 0.16);
  }
  c.globalAlpha = 1;
  c.translate(wide / 2, tall - MARGIN * 1.4);
  const spot = ({ x, y }: Spot) => [x, -y] as const;
  // A água: riscos curtos, que se abrem em volta das pedras.
  c.strokeStyle = sea;
  c.lineWidth = 0.16;
  c.globalAlpha = 0.5;
  for (let y = 4; y < LONG; y += 5.2)
    for (let x = -SIDE; x < SIDE; x += 9) {
      const [px, py] = [x + next() * 8, y + next() * 4];
      if (chart.rocks.some((rock) => Math.hypot(rock.x - px, rock.y - py) < rock.r + 3.4)) continue;
      c.beginPath();
      c.moveTo(px - 1.5, -py);
      c.quadraticCurveTo(px - 0.7, -py - 0.7, px, -py);
      c.quadraticCurveTo(px + 0.7, -py + 0.5, px + 1.5, -py);
      c.stroke();
    }
  // A neblina é um pontilhado, e a corrente, flechas que ondulam.
  for (const { x, y, r } of chart.fogs) {
    c.fillStyle = ink;
    for (let at = 0; at < 520; at++) {
      const [turn, far] = [next() * 6.283, Math.sqrt(next()) * r];
      c.globalAlpha = 0.34 * (1 - far / r) + 0.1;
      c.beginPath();
      c.arc(x + Math.cos(turn) * far, -y + Math.sin(turn) * far, 0.22 + next() * 0.3, 0, 7);
      c.fill();
    }
  }
  c.globalAlpha = 0.9;
  for (const { x, y, r, push } of chart.currents) {
    c.strokeStyle = accent;
    c.lineWidth = 0.36;
    const turn = Math.atan2(-push.y, push.x);
    for (const [aside, along] of [[-7, -3], [0, 4], [7, -2], [-3, -11], [4, 12]]) {
      c.save();
      c.translate(x, -y);
      c.rotate(turn);
      c.translate(Math.max(-r, Math.min(r, along)) - 4, aside);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(2.5, -1.7, 4.5, 1.7, 7.4, 0);
      c.moveTo(5.9, -1.3);
      c.lineTo(7.6, 0);
      c.lineTo(5.9, 1.2);
      c.stroke();
      c.restore();
    }
  }
  c.globalAlpha = 1;
  for (const rock of chart.rocks) {
    const [x, y] = spot(rock);
    c.strokeStyle = sea;
    c.lineWidth = 0.18;
    for (const [out, alpha] of [[1.3, 0.8], [2.6, 0.45]]) {
      c.globalAlpha = alpha;
      c.beginPath();
      c.arc(x, y, rock.r + out, 0, 7);
      c.stroke();
    }
    c.globalAlpha = 1;
    printRock(c, rock, ink, paper);
  }
  // As boias e o porto.
  for (let leg = 1; leg < 3; leg++) {
    const x = chart.way[(leg * LEG) / 5] + (leg % 2 ? 6 : -6);
    c.strokeStyle = ink;
    c.fillStyle = paper;
    c.lineWidth = 0.35;
    c.beginPath();
    c.moveTo(x - 1.5, -leg * LEG);
    c.lineTo(x, -leg * LEG - 3.6);
    c.lineTo(x + 1.5, -leg * LEG);
    c.closePath();
    c.fill();
    c.stroke();
    c.setLineDash([1.6, 1.6]);
    c.globalAlpha = 0.5;
    c.beginPath();
    c.moveTo(-SIDE, -leg * LEG);
    c.lineTo(x - 2.4, -leg * LEG);
    c.moveTo(x + 2.4, -leg * LEG);
    c.lineTo(SIDE, -leg * LEG);
    c.stroke();
    c.setLineDash([]);
    c.globalAlpha = 1;
    c.fillStyle = ink;
    c.font = `600 4.4px ${font}`;
    c.textAlign = "left";
    c.fillText(NUMERALS[leg - 1], -SIDE + 1, -leg * LEG - 1.6);
  }
  const { harbour, tower } = chart;
  c.fillStyle = ink;
  c.beginPath();
  c.moveTo(-SIDE - MARGIN, -LONG - 5);
  for (let x = -SIDE - MARGIN; x <= SIDE + MARGIN; x += 2) c.lineTo(x, -LONG - 5 - Math.sin(x * 0.4) * 0.8 - Math.sin(x * 0.17 + 1) * 1.3 - (Math.abs(x - harbour.x) < 7 ? 7 : 0));
  c.lineTo(SIDE + MARGIN, -LONG - 40);
  c.lineTo(-SIDE - MARGIN, -LONG - 40);
  c.fill();
  c.strokeStyle = paper;
  c.fillStyle = paper;
  c.lineWidth = 0.4;
  for (let house = 0; house < 4; house++) {
    const x = harbour.x + (house - 1.5) * 5;
    c.beginPath();
    c.moveTo(x - 1.6, -LONG - 14.5);
    c.lineTo(x - 1.6, -LONG - 17);
    c.lineTo(x, -LONG - 18.8);
    c.lineTo(x + 1.6, -LONG - 17);
    c.lineTo(x + 1.6, -LONG - 14.5);
    c.closePath();
    c.stroke();
  }
  c.beginPath();
  c.moveTo(tower.x - 1.8, -LONG - 9);
  c.lineTo(tower.x - 1, -LONG - 18);
  c.lineTo(tower.x + 1, -LONG - 18);
  c.lineTo(tower.x + 1.8, -LONG - 9);
  c.closePath();
  c.fill();
  c.beginPath();
  c.arc(tower.x, -LONG - 20, 1.5, 0, 7);
  c.fill();
  // A moldura e a rosa dos ventos.
  c.strokeStyle = ink;
  c.lineWidth = 0.5;
  c.strokeRect(-SIDE - 4, -LONG - 27, SIDE * 2 + 8, LONG + 33);
  c.lineWidth = 0.18;
  c.strokeRect(-SIDE - 5.4, -LONG - 28.4, SIDE * 2 + 10.8, LONG + 35.8);
  return { sheet, scale, /** O canto de cima à esquerda do papel, no mapa. */ left: -wide / 2, top: tall - MARGIN * 1.4, wide, tall };
}
function printRock(c: CanvasRenderingContext2D, { x, y, r, shape, seed }: Rock, ink: string, paper: string) {
  const [half, tall, foot] = [r * 1.02, r * 1.62, -y + r * 0.62];
  c.beginPath();
  c.moveTo(x - half, foot);
  for (let at = 0; at <= 36; at++) {
    const u = at / 18 - 1;
    c.lineTo(x + u * half, foot - (profileOf(shape, u) + Math.sin(u * 19 + seed) * 0.02 * (1 - Math.abs(u))) * tall);
  }
  c.closePath();
  if (shape === "arch") c.ellipse(x + HOLE.u * half, foot - HOLE.v * tall, HOLE.wide * half, HOLE.tall * tall, 0, 0, 7);
  c.fillStyle = ink;
  c.fill("evenodd");
  c.save();
  c.clip("evenodd");
  c.strokeStyle = paper;
  c.lineWidth = 0.24;
  for (let line = 1; line < 6; line++) {
    c.globalAlpha = 0.85 - line * 0.1;
    c.beginPath();
    for (let at = 20; at <= 36; at++) {
      const u = at / 18 - 1;
      const high = foot - profileOf(shape, u) * tall + line * 1.05 + Math.sin(u * 11 + seed + line) * 0.2;
      if (at === 20) c.moveTo(x + u * half, high);
      else c.lineTo(x + u * half, high);
    }
    c.stroke();
  }
  c.restore();
  c.globalAlpha = 1;
}

/** O barco visto de cima. */
export function drawBoat(c: CanvasRenderingContext2D, x: number, y: number, h: number, size: number, ink: string, fill: string) {
  c.save();
  c.translate(x, y);
  c.rotate(h);
  c.beginPath();
  c.moveTo(0, -size);
  c.bezierCurveTo(size * 0.75, -size * 0.3, size * 0.6, size * 0.6, size * 0.4, size * 0.85);
  c.lineTo(-size * 0.4, size * 0.85);
  c.bezierCurveTo(-size * 0.6, size * 0.6, -size * 0.75, -size * 0.3, 0, -size);
  c.closePath();
  c.fillStyle = fill;
  c.strokeStyle = ink;
  c.lineWidth = size * 0.16;
  c.fill();
  c.stroke();
  c.beginPath();
  c.moveTo(0, -size * 0.5);
  c.lineTo(0, size * 0.5);
  c.stroke();
  c.restore();
}

export function mountPaper(host: HTMLElement, { press, still, font, foot, head, words, step }: { press: Press; still: boolean; font: string; foot(): number; head(): number; /** O que se escreve no mapa. */ words: { left: string; right: string }; step(seconds: number, now: number): Desk }) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);
  const c = canvas.getContext("2d")!;
  let [width, height, dense] = [0, 0, 1];
  let print: ReturnType<typeof printChart> | null = null;
  let printed = "";
  let colours = press;
  let eye = 40;
  const scaleOf = () => Math.min(width / (SIDE * 2 + 11), Math.max(2.5, (height - foot() - head()) / 112));
  const xOf = (x: number) => width / 2 + x * scaleOf();
  const yOf = (y: number) => (height - foot() + head()) / 2 - (y - eye) * scaleOf();
  const unsize = onSize(host, (w, h) => {
    [width, height] = [w, h];
    dense = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dense);
    canvas.height = Math.round(h * dense);
  });

  const draw = ({ chart, time, light, seen, sign, bumps, leg }: Desk, now: number, seconds: number) => {
    if (!chart) return;
    const scale = scaleOf();
    const sharp = Math.min(scale * dense, 7.4);
    const key = `${chart.seed} ${sharp.toFixed(2)} ${colours.paper}`;
    if (printed !== key) [print, printed] = [printChart(chart, sharp, colours, font), key];
    // O papel desce quando a luz chega perto da beira: quem ilumina escolhe o que vê.
    const half = (height - foot() - head()) / 2 / scale;
    const [low, high] = [light.y - half * 0.45, light.y + half * 0.45];
    const want = clamp(eye, low, high);
    eye += (clamp(want, half - 12, LONG + 30 - half) - eye) * (still ? 1 : 1 - Math.exp(-seconds * 3.2));
    c.setTransform(dense, 0, 0, dense, 0, 0);
    c.fillStyle = colours.ink;
    c.fillRect(0, 0, width, height);
    const { sheet, left, top, wide, tall } = print!;
    c.imageSmoothingQuality = "high";
    c.drawImage(sheet, xOf(left), yOf(top), wide * scale, tall * scale);

    // A sala está escura: fora da luz o mapa se lê, mas apagado.
    const [lx, ly, lr] = [xOf(light.x), yOf(light.y), GLOW * scale];
    c.save();
    c.beginPath();
    c.rect(0, 0, width, height);
    if (light.on) {
      c.moveTo(lx + lr, ly);
      c.arc(lx, ly, lr, 0, 7, true);
    }
    c.globalAlpha = 0.5;
    c.fillStyle = colours.sea;
    c.fill("evenodd");
    c.restore();
    if (light.on) {
      const shine = c.createRadialGradient(lx, ly, lr * 0.2, lx, ly, lr);
      shine.addColorStop(0, `${colours.lamps[light.lamp]}66`);
      shine.addColorStop(1, `${colours.lamps[light.lamp]}14`);
      c.fillStyle = shine;
      c.beginPath();
      c.arc(lx, ly, lr, 0, 7);
      c.fill();
      c.strokeStyle = colours.lamps[light.lamp];
      c.lineWidth = 3;
      c.stroke();
      // O facho sai da torre, mesmo quando ela está fora do papel que se vê.
      const [tx, ty] = [xOf(chart.tower.x), yOf(LONG + 20)];
      const turn = Math.atan2(ly - ty, lx - tx);
      c.globalAlpha = 0.16;
      c.fillStyle = colours.lamps[light.lamp];
      c.beginPath();
      c.moveTo(tx, ty);
      c.lineTo(lx - Math.sin(turn) * lr, ly + Math.cos(turn) * lr);
      c.lineTo(lx + Math.sin(turn) * lr, ly - Math.cos(turn) * lr);
      c.fill();
      c.globalAlpha = 1;
    }
    for (const { x, y, beast } of bumps) if (beast) drawBeast(c, beast, xOf(x), yOf(y) + 8, 24, { ink: colours.ink, paper: colours.paper, dim: colours.paper, accent: colours.accent }, 0);
    for (let at = 1; at <= leg; at++) {
      c.fillStyle = colours.accent;
      c.beginPath();
      c.arc(xOf(chart.way[(at * LEG) / 5] + (at % 2 ? 6 : -6)), yOf(at * LEG + 4.4), 1.5 * scale, 0, 7);
      c.fill();
    }
    if (seen) {
      const old = now - seen.at;
      const [x, y] = [xOf(seen.x), yOf(seen.y)];
      const fade = clamp(1.4 - old / 7, 0.28, 1);
      c.globalAlpha = fade;
      drawBoat(c, x, y, seen.h, Math.max(8, 2.4 * scale), colours.ink, old < 0.5 ? colours.accent : colours.paper);
      if (old > 0.6) {
        // Ele já saiu daqui: o círculo cresce com o tempo, e diz até onde pode ter ido.
        c.strokeStyle = colours.accent;
        c.setLineDash([5, 6]);
        c.lineWidth = 2;
        c.beginPath();
        c.arc(x, y, Math.min(20, old * 3.2) * scale + 9, 0, 7);
        c.stroke();
        c.setLineDash([]);
      }
      c.globalAlpha = 1;
      if (sign && now - sign.at < 4) {
        const age = now - sign.at;
        c.strokeStyle = colours.accent;
        for (const ring of [0, 0.5]) {
          const part = (age * 0.8 + ring) % 1;
          c.globalAlpha = (1 - part) * clamp(4 - age);
          c.lineWidth = 3;
          c.beginPath();
          c.arc(x, y, 10 + part * 46, 0, 7);
          c.stroke();
        }
        c.globalAlpha = clamp((4 - age) * 2);
        tag(sign.text, x, y - 30);
        c.globalAlpha = 1;
      }
    }
    wind(chart, time, now);
    sun(time);
  };
  const tag = (text: string, x: number, y: number) => {
    c.font = `600 16px ${font}`;
    c.textAlign = "center";
    const half = c.measureText(text).width / 2 + 12;
    const at = clamp(x, half + 8, width - half - 8);
    c.fillStyle = colours.ink;
    c.beginPath();
    c.roundRect(at - half, y - 19, half * 2, 28, 6);
    c.fill();
    c.fillStyle = colours.paper;
    c.fillText(text, at, y + 1);
  };
  /** O vento tem cara, como nos mapas antigos: incha as bochechas até soprar. */
  const wind = (chart: Chart, time: number, now: number) => {
    const { now: blowing, soon, left } = windOf(chart, time);
    const gust = blowing ?? soon;
    if (!gust) return;
    const ready = blowing ? 1 : 1 - left / NOTICE;
    const size = (34 + ready * 20) * Math.min(1, width / 420 + 0.15);
    const edge = Math.max(0, width / 2 - (SIDE + 5) * scaleOf());
    const way = gust.to;
    const enter = clamp(ready * 5);
    const x = way > 0 ? edge + size * (enter * 1.5 - 0.7) : width - edge - size * (enter * 1.5 - 0.7);
    const y = head() + (height - head() - foot()) * 0.3;
    const shake = still ? 0 : Math.sin(now * 30) * (blowing ? 2 : 0);
    c.save();
    c.translate(x + shake, y);
    c.scale(way * size, size);
    c.lineWidth = 0.055;
    c.fillStyle = colours.paper;
    c.strokeStyle = colours.ink;
    c.beginPath();
    for (const [cx, cy, r] of [[-0.62, -0.35, 0.34], [-0.25, -0.66, 0.34], [-0.72, 0.16, 0.34], [-0.38, 0.52, 0.34]]) {
      c.moveTo(cx + r, cy);
      c.arc(cx, cy, r, 0, 7);
    }
    c.stroke();
    c.fill();
    const cheek = 0.3 + ready * 0.16;
    c.beginPath();
    c.ellipse(0, 0, 0.58, 0.6, 0, 0, 7);
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(0.18, 0.2, cheek, 0, 7);
    c.fillStyle = colours.accent;
    c.globalAlpha = 0.35 + ready * 0.5;
    c.fill();
    c.globalAlpha = 1;
    c.beginPath();
    c.arc(0.18, 0.2, cheek, -0.6, 2.2);
    c.moveTo(0.12, -0.2);
    c.quadraticCurveTo(0.22, -0.3, 0.34, -0.2);
    c.moveTo(0.06, -0.36);
    c.lineTo(0.38, -0.34 + ready * 0.1);
    c.stroke();
    c.beginPath();
    c.arc(0.58, 0.16, 0.07, 0, 7);
    c.fillStyle = colours.ink;
    c.fill();
    if (blowing || !still) {
      c.beginPath();
      const reach = blowing ? 2.6 : 0.5 + ready * 0.5;
      for (const [fromY, toY] of [[0.06, -0.3], [0.16, 0.1], [0.26, 0.5]]) {
        c.moveTo(0.74, fromY);
        c.bezierCurveTo(0.74 + reach * 0.4, toY - 0.2, 0.74 + reach * 0.6, toY + 0.24, 0.74 + reach, toY);
      }
      c.stroke();
    }
    c.restore();
    if (!blowing) tag(`${way > 0 ? words.right : words.left} ${Math.ceil(left)}`, x, y + size + 26);
  };
  /** O relógio da noite: o sol sobe pela beira do mapa. */
  const sun = (time: number) => {
    const edge = Math.max(8, width / 2 - (SIDE + 5) * scaleOf() - 22);
    const [low, high] = [height - foot() - 24, head() + 24];
    const y = low + (high - low) * clamp(time / NIGHT);
    c.strokeStyle = colours.paper;
    c.globalAlpha = 0.6;
    c.lineWidth = 2;
    c.setLineDash([2, 7]);
    c.beginPath();
    c.moveTo(edge + 6, low);
    c.lineTo(edge + 6, high);
    c.stroke();
    c.setLineDash([]);
    c.globalAlpha = 1;
    c.fillStyle = colours.accent;
    c.strokeStyle = colours.paper;
    c.beginPath();
    c.arc(edge + 6, y, 7, 0, 7);
    c.fill();
    c.stroke();
    c.beginPath();
    for (let ray = 0; ray < 8; ray++) {
      const turn = (ray / 8) * 6.283;
      c.moveTo(edge + 6 + Math.cos(turn) * 10, y + Math.sin(turn) * 10);
      c.lineTo(edge + 6 + Math.cos(turn) * 14, y + Math.sin(turn) * 14);
    }
    c.stroke();
  };

  const loop = createLoop({
    step(seconds, ms) {
      if (width) draw(step(seconds, ms / 1000), ms / 1000, seconds);
    },
  });
  return {
    paint: (next: Press) => void (colours = next),
    /** Da tela para o mapa. */
    at: (x: number, y: number): Spot => ({ x: clamp((x - width / 2) / scaleOf(), -SIDE, SIDE), y: clamp(eye + ((height - foot() + head()) / 2 - y) / scaleOf(), 0, LONG + 4) }),
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
export type PaperView = ReturnType<typeof mountPaper>;

/** O mapa da noite, com a rota dos dois: a do barco em tinta, e a da luz, por baixo. Devolve como parar. */
export function drawRoute(canvas: HTMLCanvasElement, { chart, route, trail, bumps, press, font, still }: { chart: Chart; route: readonly Spot[]; trail: readonly Spot[]; bumps: readonly { x: number; y: number; beast: Beast | null }[]; press: Press; font: string; still: boolean }) {
  const c = canvas.getContext("2d")!;
  const { clientWidth: width, clientHeight: height } = canvas;
  const dense = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(width * dense);
  canvas.height = Math.round(height * dense);
  const [long, across] = [LONG + 36, SIDE * 2 + 12];
  // Em tela larga a viagem vai da esquerda para a direita.
  const lying = width > height;
  const scale = lying ? Math.min(width / long, height / across) : Math.min(width / across, height / long);
  const { sheet, left, top, wide, tall } = printChart(chart, scale * dense, press, font);
  const began = performance.now();
  let frame = 0;
  const line = (path: readonly Spot[], part: number) => {
    const shown = path.slice(0, Math.max(2, Math.ceil(path.length * part)));
    c.beginPath();
    shown.forEach(({ x, y }, at) => {
      const before = shown[at - 1];
      if (!before) c.moveTo(x, -y);
      else c.quadraticCurveTo(before.x, -before.y, (before.x + x) / 2, -(before.y + y) / 2);
    });
    c.stroke();
    return shown.at(-1)!;
  };
  const draw = (now: number) => {
    const part = still ? 1 : clamp((now - began) / 3600);
    c.setTransform(dense, 0, 0, dense, 0, 0);
    c.clearRect(0, 0, width, height);
    c.translate(width / 2, height / 2);
    if (lying) c.rotate(Math.PI / 2);
    c.scale(scale, scale);
    c.translate(0, LONG / 2 + 11);
    c.drawImage(sheet, left, -top, wide, tall);
    c.lineJoin = c.lineCap = "round";
    if (trail.length > 1) {
      c.strokeStyle = "#ffc23d";
      c.globalAlpha = 0.55;
      c.lineWidth = 6;
      line(trail, part);
      c.globalAlpha = 1;
    }
    c.strokeStyle = press.paper;
    c.lineWidth = 3.4;
    line(route, part);
    c.strokeStyle = press.accent;
    c.lineWidth = 1.7;
    const end = line(route, part);
    const size = Math.max(7, 24 / scale);
    bumps.forEach(({ x, y, beast }) => {
      if (!beast || route.length < 2 || y > end.y + 12) return;
      c.save();
      c.translate(x, -y);
      if (lying) c.rotate(-Math.PI / 2);
      drawBeast(c, beast, 0, size * 0.4, size, { ink: press.ink, paper: press.paper, dim: press.paper, accent: press.accent }, 0);
      c.restore();
    });
    const before = route[Math.max(0, Math.ceil(route.length * part) - 2)] ?? end;
    drawBoat(c, end.x, -end.y, Math.atan2(end.x - before.x, end.y - before.y), Math.max(3, 10 / scale), press.ink, press.accent);
    if (part < 1) frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}
