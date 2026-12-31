import { createLoop, onSize } from "../loop";
import { drawSample, SAMPLES } from "./samples";
import { blendPalettes, hexOf, paletteOf, type Lab, type Swatch } from "./palette";

/** Lado da miniatura de onde saem as cores. Basta para uma paleta e custa menos de 1 ms. */
const SMALL = 44;
/** Intervalo entre leituras da câmera, em ms. */
const READ = 110;
/** Quanto tempo cada amostra fica na lente, em segundos. */
const HOLD = 2.8;

type Ring = { born: number; lab: Lab; seed: number };
export type Source = { draw: CanvasImageSource; width: number; height: number; live: boolean };

type Options = {
  still: boolean;
  /** A paleta mudou o bastante para a tela acompanhar. */
  onPalette(palette: Swatch[]): void;
  /** Onde fica a lente: o centro e o raio, em pixels. */
  place(): { x: number; y: number; radius: number };
};

/** A lente no meio e, em volta, anéis de tinta que levam para fora o que ela viu. */
export function mountLens(host: HTMLElement, { still, onPalette, place }: Options) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  host.append(canvas);
  const small = document.createElement("canvas");
  small.width = small.height = SMALL;
  const reader = small.getContext("2d", { willReadFrequently: true })!;

  let width = 1;
  let height = 1;
  let level = 0;
  const resize = () => {
    const ratio = Math.min(devicePixelRatio, [2, 1.5, 1][level]);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const stopSizing = onSize(host, (w, h) => {
    [width, height] = [w, h];
    resize();
  });

  const samples = SAMPLES.map(drawSample);
  let source: Source | null = null;
  let frozen = false;
  let sample = 0;
  let time = 0;
  let turned = 0;
  let read = -Infinity;
  let wanted: Swatch[] | null = null;
  let shown: Swatch[] | null = null;
  let told = "";
  let rings: Ring[] = [];
  let next = 0;
  /** Percorre a paleta: cor que ocupa mais da imagem aparece em mais anéis. */
  const debts = [0, 0, 0, 0, 0];

  const cover = (to: CanvasRenderingContext2D, { draw, width: w, height: h }: Source, x: number, y: number, size: number) => {
    const scale = size / Math.min(w, h);
    to.drawImage(draw, x - (w * scale) / 2, y - (h * scale) / 2, w * scale, h * scale);
  };
  const current = (): Source => source ?? { draw: samples[sample], width: samples[sample].width, height: samples[sample].height, live: false };

  const look = (fresh: boolean) => {
    cover(reader, current(), SMALL / 2, SMALL / 2, SMALL);
    wanted = paletteOf(reader.getImageData(0, 0, SMALL, SMALL), fresh ? undefined : (wanted ?? undefined));
    if (fresh || !shown) shown = shown ? blendPalettes(shown, wanted, 0.85) : wanted;
  };

  const pick = () => {
    const palette = shown!;
    palette.forEach(({ share }, at) => (debts[at] += 0.12 + share));
    const most = debts.indexOf(Math.max(...debts));
    debts[most] -= palette.reduce((sum, { share }) => sum + 0.12 + share, 0);
    return palette[most].lab;
  };

  const blob = (x: number, y: number, radius: number, seed: number, wobble: number) => {
    context.beginPath();
    for (let at = 0; at <= 64; at++) {
      const angle = (at / 64) * Math.PI * 2;
      const size = radius * (1 + wobble * (Math.sin(angle * 3 + seed) * 0.5 + Math.sin(angle * 5 - seed * 1.7) * 0.3 + Math.sin(angle * 2 + seed * 0.6) * 0.5));
      context.lineTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size);
    }
    context.fill();
  };

  const loop = createLoop({
    levels: 3,
    onLevel(value) {
      level = value;
      resize();
    },
    step(seconds, clock) {
      time += seconds;
      if (!source && !still && time - turned > HOLD) {
        turned = time;
        sample = (sample + 1) % samples.length;
        look(true);
      }
      if (!shown) look(true);
      if (source?.live && !frozen && clock - read > READ) {
        read = clock;
        look(false);
      }
      shown = blendPalettes(shown!, wanted!, 1 - Math.exp(-seconds * 7));
      const signature = shown.map(({ lab }) => lab.map((value) => Math.round(value * 40)).join()).join(";");
      if (signature !== told) {
        told = signature;
        onPalette(wanted!);
      }

      const { x, y, radius } = place();
      const far = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) * 1.12;
      const gap = Math.max(34, far * 0.062);
      const speed = still ? 0 : gap * 1.7;
      if (still || !rings.length) {
        // Já abre com a página tomada; daí em diante, os anéis nascem na lente.
        rings = Array.from({ length: Math.ceil((far - radius) / gap) + 1 }, (_, at) => ({ born: time - (at * gap) / Math.max(1, speed), lab: pick(), seed: at * 0.55 })).reverse();
        next = time;
      }
      while (!still && time >= next) {
        rings.push({ born: next, lab: pick(), seed: next * 0.9 });
        next += gap / speed;
      }
      if (!still) rings = rings.filter(({ born }, at) => radius + (time - born) * speed < far * 1.3 || at > rings.length - 3);
      rings.forEach(({ born, lab, seed }, at) => {
        context.fillStyle = hexOf(lab);
        const reach = still ? radius + gap * (rings.length - at) : radius + (time - born) * speed;
        if (at === 0) context.fillRect(0, 0, width, height);
        else blob(x, y, reach, seed, Math.min(0.055, ((reach - radius) / far) * 0.16));
      });

      context.save();
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = "#fff";
      context.fill();
      context.beginPath();
      context.arc(x, y, radius - 6, 0, Math.PI * 2);
      context.clip();
      if (!frozen || !source?.live) cover(context, current(), x, y, radius * 2);
      else context.drawImage(kept, x - radius, y - radius, radius * 2, radius * 2);
      context.restore();
    },
  });

  /** O quadro parado de quando a pessoa segurou a cor. */
  const kept = document.createElement("canvas");
  return {
    canvas,
    /** O próximo objeto da vitrine, sem esperar a vez dele. */
    skip() {
      if (source) return;
      turned = time;
      sample = (sample + 1) % samples.length;
      look(true);
    },
    show(to: Source | null) {
      source = to;
      frozen = false;
      turned = time;
      if (to && !to.live) look(true);
    },
    /** Segura ou solta a cor. */
    hold(value: boolean) {
      if (value && source) {
        kept.width = kept.height = 480;
        cover(kept.getContext("2d")!, source, 240, 240, 480);
      }
      frozen = value;
    },
    stop() {
      loop.stop();
      stopSizing();
      canvas.remove();
    },
  };
}
