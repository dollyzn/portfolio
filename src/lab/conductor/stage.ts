import { createLoop, onSize } from "../loop";
import type { Speaker } from "../audio/speaker";
import { groupAt, mixOf, type Baton, type Lead } from "./baton";
import { createOrchestra, type Played } from "./orchestra";
import { END, GROUPS, ROUND } from "./score";

export type Colours = { page: string; ink: string; gold: string; /** Em `r g b`, para poder sumir sem acinzentar. */ glow: string };
/** O caminho do gesto pela peça: o que vira a partitura do fim. */
export type Trace = { at: number; force: number; aim: number; hit: boolean }[];

const LINES = 26;
/** Quantos tremores cada naipe guarda ao mesmo tempo. */
const WAVES = 7;

type Options = {
  colours: Colours;
  still: boolean;
  speaker: Speaker;
  baton: Baton;
  names: readonly string[];
  font: string;
  /** Se a peça já começou de verdade. */
  live(): boolean;
  /** Quadro a quadro, para a entrada guiada e as marcas. */
  onTick(lead: Lead, seconds: number, group: number | null): void;
  onEnd(trace: Trace): void;
};
type Wave = { group: number; since: number; size: number; row: number; fast: number };
type Spark = { x: number; y: number; since: number; rise: number; size: number; group: number };

/**
 * A orquestra vista como tecido: linhas de lado a lado, como uma pauta enorme. Cada
 * naipe ocupa um pedaço da largura e faz o seu trecho ondular; a mão puxa as linhas.
 */
export function mountConductor(host: HTMLElement, { colours, still, speaker, baton, names, font, live, onTick, onEnd }: Options) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  host.append(canvas);
  let paint = colours;
  let width = 1;
  let height = 1;
  let level = 0;
  const resize = () => {
    const ratio = Math.min(devicePixelRatio, [2, 1.25, 1][level]);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const stopSizing = onSize(host, (w, h) => {
    [width, height] = [w, h];
    resize();
  });

  let queue: Played[] = [];
  let waves: Wave[] = [];
  let sparks: Spark[] = [];
  let trace: Trace = [];
  let idle = 0;
  let flash = 0;
  let covered = 0;
  let seats: number[][] = [];
  let tense = 0;
  let burst: { x: number; y: number; since: number } | null = null;
  let wasHeld = false;
  let pulled = { x: 0.5, y: 0.5, size: 0 };
  /** Sobe com a peça: o palco vai do quase escuro ao dourado. */
  let warmth = 0;
  let glow = GROUPS.map(() => 0.5);
  const orchestra = createOrchestra(
    (note) => queue.push(note),
    () => onEnd(trace),
    (from) => (queue = queue.filter(({ at }) => at <= from)),
  );
  orchestra.prepare();

  const loop = createLoop({
    levels: 3,
    heavy: true,
    onLevel(next) {
      level = next;
      resize();
    },
    step(seconds, clock) {
      idle += seconds;
      const lead = baton.tick(seconds);
      const group = lead.aim === null ? null : groupAt(lead.aim);
      onTick(lead, seconds, group);
      const playing = live();
      const now = orchestra.run(playing && !!speaker.now, idle, lead);
      if (playing && !orchestra.ended && (!trace.length || clock - trace.at(-1)!.at > 100)) trace.push({ at: clock, force: lead.force, aim: lead.aim ?? 0.5, hit: wasHeld && !lead.held });
      const mix = mixOf(lead.aim);
      glow = glow.map((value, at) => value + ((mix[at] - 0.4) - value) * (1 - Math.exp(-seconds * 9)));
      warmth += (Math.min(1, orchestra.step / (ROUND * 6)) - warmth) * (1 - Math.exp(-seconds * 1.5));

      queue = queue.filter((note) => {
        if (note.at > now) return true;
        const long = Math.min(1, note.length / 8);
        const size = note.weight * (0.3 + lead.force * 0.9) * (0.55 + mix[note.group] * 0.45);
        // A altura da nota decide a linha: graves embaixo, agudos em cima.
        const row = Math.min(LINES - 1, Math.max(0, (92 - Math.max(36, note.pitch)) / 56 * LINES));
        waves.push({ group: note.group, since: clock, size: size * (0.5 + long * 0.5), row, fast: 1 - long * 0.6 });
        if (note.voice === "drum" || note.voice === "crash") flash = Math.max(flash, note.weight * (0.3 + lead.force * 0.7));
        else if (!still && note.voice !== "choir") sparks.push({ x: (note.group + 0.2 + Math.random() * 0.6) / GROUPS.length, y: row / LINES, since: clock, rise: 0.5 + Math.random() * 0.6, size: 2 + size * 7, group: note.group });
        return false;
      });
      for (let which = 0; which < GROUPS.length; which++) {
        const mine = waves.filter((wave) => wave.group === which);
        if (mine.length > WAVES) waves = waves.filter((wave) => !mine.slice(0, mine.length - WAVES).includes(wave));
      }
      waves = waves.filter(({ since }) => clock - since < 1600);
      sparks = sparks.filter(({ since }) => clock - since < 1500);

      const [hand] = lead.hands;
      tense += (Number(lead.held) - tense) * (1 - Math.exp(-seconds * 8));
      if (wasHeld && !lead.held) {
        burst = { x: hand?.x ?? pulled.x, y: hand?.y ?? pulled.y, since: clock };
        flash = 1;
      }
      wasHeld = lead.held;
      const grab = 1 - Math.exp(-seconds * 12);
      if (hand) pulled = { x: pulled.size < 0.05 ? hand.x : pulled.x + (hand.x - pulled.x) * grab, y: pulled.y + (hand.y - pulled.y) * grab, size: pulled.size + (1 - pulled.size) * grab };
      else pulled.size *= Math.exp(-seconds * 1.6);

      const narrow = width < 700;
      const top = height * (narrow ? 0.2 : 0.24);
      // Os nomes dos naipes ficam sempre acima dos botões.
      const bottom = Math.max(height * 0.5, Math.min(height * (narrow ? 0.66 : 0.8), height * (1 - covered) - (narrow ? 42 : 60)));
      const gap = (bottom - top) / (LINES - 1);
      context.fillStyle = paint.page;
      context.fillRect(0, 0, width, height);
      const lit = (lead.aim ?? 0.5) * width;
      const reach = Math.max(width, height) * (0.32 + lead.force * 0.45 + flash * 0.08);
      const light = context.createRadialGradient(lit, height * 0.5, 0, lit, height * 0.5, reach);
      light.addColorStop(0, `rgb(${paint.glow} / ${(0.25 + lead.force * 0.45 + warmth * 0.25).toFixed(2)})`);
      light.addColorStop(1, `rgb(${paint.glow} / 0)`);
      context.fillStyle = light;
      context.fillRect(0, 0, width, height);
      flash *= Math.exp(-seconds * 4.5);

      const points = [narrow ? 64 : 120, 80, 56][level];
      const seat = (part: number, which: number) => {
        const away = (part - (which + 0.5) / GROUPS.length) * GROUPS.length;
        return Math.exp(-away * away * 2.6);
      };
      // Só muda com a qualidade: não precisa ser refeito a cada quadro.
      if (seats.length !== points + 1) seats = Array.from({ length: points + 1 }, (_, at) => GROUPS.map((__, which) => seat(at / points, which)));
      const lift = (0.12 + lead.force) * gap * (still ? 0.9 : 2.1);
      const breathe = still ? 0 : clock / 1000;
      const open = burst ? (clock - burst.since) / 1000 : 9;
      if (open > 1.2) burst = null;
      const pull = pulled.size * (pulled.y - 0.5) * height;

      context.lineJoin = "round";
      for (let line = 0; line < LINES; line++) {
        const base = top + line * gap;
        const across = line / (LINES - 1);
        const own = waves.filter(({ row }) => Math.abs(row - line) < 6);
        context.beginPath();
        for (let at = 0; at <= points; at++) {
          const part = at / points;
          let y = base + Math.sin(part * 7 + across * 3 + breathe * 0.7) * gap * 0.25;
          for (const wave of own) {
            const strength = seats[at][wave.group];
            if (strength < 0.03) continue;
            const age = (clock - wave.since) / 1000;
            const near = Math.exp(-(((wave.row - line) / 2.4) ** 2));
            const local = (part * GROUPS.length - wave.group - 0.5) * 9;
            y -= wave.size * near * strength * lift * Math.exp(-age * (1.6 + wave.fast * 2.4)) * Math.min(1, age * 14) * (1.1 + (still ? 0 : Math.cos(local * (1 + wave.fast) - age * 11)));
          }
          // A mão levanta o tecido em volta dela.
          const side = (part - pulled.x) / 0.13;
          const close = Math.exp(-side * side);
          const tall = Math.exp(-(((base - pulled.y * height) / (height * 0.2)) ** 2));
          y += pull * 0.18 * close * (1 - across * 0.4) * pulled.size - tall * close * gap * 1.6 * pulled.size * Math.sign(0.5 - pulled.y || 1);
          if (tense > 0.02 && !still) y += Math.sin(clock * 0.06 + at * 2.4 + line) * tense * gap * 0.32 * (0.35 + close);
          if (burst) {
            const far = Math.hypot((part - burst.x) * width, base - burst.y * height) - open * Math.max(width, height) * 0.9;
            y -= Math.exp(-((far / (width * 0.06)) ** 2)) * gap * (still ? 0.8 : 3) * (1 - open / 1.2);
          }
          if (at) context.lineTo(part * width, y);
          else context.moveTo(-4, y);
        }
        context.lineTo(width + 4, base);
        context.strokeStyle = strokes(line);
        context.lineWidth = 1 + lead.force * 0.7 + (line % 5 === 0 ? 0.5 : 0);
        context.stroke();
      }

      for (const spark of sparks) {
        const age = (clock - spark.since) / 1500;
        const x = spark.x * width;
        const y = top + spark.y * (bottom - top) - age * spark.rise * height * 0.2;
        context.globalAlpha = (1 - age) * (0.35 + glow[spark.group] * 0.6);
        context.fillStyle = paint.gold;
        // Cabeças de nota, que sobem e somem.
        context.beginPath();
        context.ellipse(x, y, spark.size * 1.25, spark.size * 0.85, -0.36, 0, Math.PI * 2);
        context.fill();
        context.fillRect(x + spark.size * 1.05, y - spark.size * 5, Math.max(1, spark.size * 0.2), spark.size * 5);
      }
      context.globalAlpha = 1;
      drawNames(lead, group, bottom + (narrow ? 30 : 44), narrow);
      drawHands(lead, group, clock, narrow);
      if (playing) {
        // Quanto da peça já foi, em um fio embaixo do topo.
        context.fillStyle = paint.gold;
        context.fillRect(0, 0, width * orchestra.part, 3);
      }
    },
  });

  function strokes(line: number) {
    const gradient = context.createLinearGradient(0, 0, width, 0);
    const base = 0.24 + 0.3 * (1 - Math.abs(line / (LINES - 1) - 0.5));
    gradient.addColorStop(0, mixed(glow[0], base));
    GROUPS.forEach((_, at) => gradient.addColorStop((at + 0.5) / GROUPS.length, mixed(glow[at], base)));
    gradient.addColorStop(1, mixed(glow[GROUPS.length - 1], base));
    return gradient;
  }
  const known = new Map<string, number[]>();
  function parse(hex: string) {
    let rgb = known.get(hex);
    if (!rgb) known.set(hex, (rgb = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))));
    return rgb;
  }
  function mixed(heat: number, base: number) {
    const [from, to] = [parse(paint.ink), parse(paint.gold)];
    const part = Math.min(1, Math.max(0, heat * 1.2 + warmth * 0.35));
    return `rgb(${from.map((value, at) => Math.round(value + (to[at] - value) * part)).join(" ")} / ${Math.min(1, base + heat * 0.7 + warmth * 0.15).toFixed(3)})`;
  }
  function drawNames(lead: Lead, group: number | null, y: number, narrow: boolean) {
    context.textAlign = "center";
    context.textBaseline = "alphabetic";
    names.forEach((name, at) => {
      const strong = Math.min(1, Math.max(0, glow[at]));
      context.font = `italic 500 ${(narrow ? 14 : 20) + strong * (narrow ? 4 : 12)}px ${font}`;
      context.fillStyle = at === group ? paint.gold : paint.ink;
      context.globalAlpha = at === group ? 1 : 0.62;
      context.fillText(name, ((at + 0.5) / GROUPS.length) * width, y);
    });
    context.globalAlpha = 1;
  }
  function drawHands({ hands, force }: Lead, group: number | null, clock: number, narrow: boolean) {
    hands.forEach((hand, which) => {
      const [x, y] = [hand.x * width, hand.y * height];
      const size = (which ? 0.6 : 1) * (narrow ? 26 : 34);
      context.lineWidth = 2;
      context.strokeStyle = paint.ink;
      context.globalAlpha = 0.35;
      context.beginPath();
      context.arc(x, y, size, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
      context.fillStyle = context.strokeStyle = paint.gold;
      if (which === 0) {
        // O arco enche com a força: dá para ver o que a altura faz.
        context.lineWidth = 6;
        context.lineCap = "round";
        context.beginPath();
        context.arc(x, y, size, Math.PI * 0.5, Math.PI * (0.5 + 2 * Math.max(0.02, force)));
        context.stroke();
      }
      context.beginPath();
      const beat = hand.closed && !still ? Math.sin(clock * 0.03) * 1.5 : 0;
      context.arc(x, y, hand.closed ? size * 0.72 + beat : 5 + (which ? 0 : force * 7), 0, Math.PI * 2);
      context.fill();
      if (which === 0 && group !== null) {
        context.font = `italic 500 ${narrow ? 17 : 24}px ${font}`;
        const right = x > width * 0.72;
        context.textAlign = right ? "right" : "left";
        context.textBaseline = "middle";
        context.fillText(names[group], x + (right ? -1 : 1) * (size + 14), y);
      }
    });
  }

  return {
    /** Quanto do pé da tela os botões cobrem, de 0 a 1. */
    raise: (part: number) => void (covered = part),
    canvas,
    paint: (next: Colours) => (paint = next),
    /** Do primeiro compasso. Chamar dentro de um clique. */
    begin() {
      trace = [];
      queue = [];
      void orchestra.begin(speaker.wake());
    },
    applaud: () => orchestra.applaud(3.6),
    get part() {
      return orchestra.step / END;
    },
    stop() {
      loop.stop();
      orchestra.stop();
      stopSizing();
      canvas.remove();
    },
  };
}

/** A partitura do gesto, em uma folha para guardar: as linhas da peça levantadas pela força de cada momento. */
export function drawScore(trace: Trace, { page, ink, gold }: Colours, words: { title: string; line: string; font: string; names: readonly string[] }) {
  const sheet = document.createElement("canvas");
  [sheet.width, sheet.height] = [2160, 1440];
  const context = sheet.getContext("2d")!;
  context.fillStyle = page;
  context.fillRect(0, 0, sheet.width, sheet.height);
  const [left, right, top] = [140, 2020, 430];
  const at = (part: number) => trace[Math.min(trace.length - 1, Math.floor(part * trace.length))] ?? { force: 0, aim: 0.5, hit: false };
  const rows = 34;
  for (let row = 0; row < rows; row++) {
    context.beginPath();
    for (let dot = 0; dot <= 420; dot++) {
      const part = dot / 420;
      const { force, aim } = at(part);
      const near = Math.exp(-(((row / (rows - 1) - (1 - aim)) / 0.2) ** 2));
      const y = top + row * 20 - near * force * 150 * (0.7 + 0.3 * Math.sin(part * 90 + row * 0.7));
      if (dot) context.lineTo(left + part * (right - left), y);
      else context.moveTo(left, y);
    }
    context.strokeStyle = row % 5 === 0 ? gold : ink;
    context.globalAlpha = row % 5 === 0 ? 0.95 : 0.55;
    context.lineWidth = row % 5 === 0 ? 3 : 2;
    context.stroke();
  }
  context.globalAlpha = 1;
  context.fillStyle = gold;
  trace.forEach(({ hit }, index) => {
    if (!hit) return;
    context.beginPath();
    context.arc(left + (index / trace.length) * (right - left), top - 120, 16, 0, Math.PI * 2);
    context.fill();
  });
  context.font = `italic 500 128px ${words.font}`;
  context.fillText(words.title, left, 230);
  context.fillStyle = ink;
  context.font = `italic 500 46px ${words.font}`;
  context.fillText(words.line, left, 1330);
  context.textAlign = "right";
  context.fillText("nsantos.dev/lab", right, 1330);
  return sheet;
}
