import { createLoop, onSize } from "../loop";
import type { Speaker } from "../speaker";
import type { Spot } from "./baton";
import { createOrchestra, type Played } from "./orchestra";
import { beamAt, placeOn } from "./score";

export type Colours = { page: string; ink: string; gold: string; /** Em `r g b`, para poder sumir sem acinzentar. */ glow: string };
export type Lead = { volume: number; bpm: number; /** Onde estão as mãos, de 0 a 1 na tela. A do volume só existe com a câmera. */ tempo: Spot | null; hand: Spot | null };

type Shown = Played & { heard: boolean };
const LINES = 5;
/** Pontos de cada corda. Mais que isso não se vê. */
const POINTS = 72;

type Options = { colours: Colours; still: boolean; speaker: Speaker; lead(): Lead };

/** Uma pauta de cordas de verdade: a música corre por ela e cada nota faz a sua corda vibrar. */
export function mountConductor(host: HTMLElement, { colours, still, speaker, lead }: Options) {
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

  let notes: Shown[] = [];
  const strings = Array.from({ length: LINES }, () => ({ swing: 0, waves: 3, phase: 0 }));
  const orchestra = createOrchestra((note) => notes.push({ ...note, heard: false }));
  let trail: (Spot & { at: number })[] = [];
  let idle = 0;
  let flash = 0;
  /** Onde a nota soa: dali para a esquerda, já foi tocada. */
  const PLAYHEAD = 0.62;

  const loop = createLoop({
    levels: 3,
    onLevel(next) {
      level = next;
      resize();
    },
    step(seconds, clock) {
      idle += seconds;
      const { volume, bpm, tempo, hand } = lead();
      const now = orchestra.run(speaker.now, idle, bpm, volume);
      const narrow = width < 700;
      const gap = Math.min(height * 0.064, width * 0.062);
      const middle = height * (narrow ? 0.36 : 0.45);
      const pace = Math.max(150, width * 0.2) * (0.6 + bpm / 160);
      const head = width * PLAYHEAD;

      context.fillStyle = paint.page;
      context.fillRect(0, 0, width, height);
      // A luz do palco abre com o volume.
      const reach = Math.max(width, height) * (0.3 + volume * 0.5 + flash * 0.06);
      const light = context.createRadialGradient(head, middle, 0, head, middle, reach);
      light.addColorStop(0, `rgb(${paint.glow} / 0.7)`);
      light.addColorStop(1, `rgb(${paint.glow} / 0)`);
      context.globalAlpha = 0.25 + volume * 0.75;
      context.fillStyle = light;
      context.fillRect(0, 0, width, height);
      context.globalAlpha = 1;
      flash *= Math.exp(-seconds * 5);

      for (const note of notes) {
        if (note.heard || note.at > now) continue;
        note.heard = true;
        flash = note.strength;
        const string = strings[Math.min(LINES - 1, Math.max(0, 2 - Math.round(placeOn(note.pitch) / 2)))];
        string.swing = Math.min(1.5, string.swing * 0.4 + 0.35 + note.strength * 1.1);
        string.waves = 2 + (note.step % 4);
        string.phase = clock;
      }

      strings.forEach((string, line) => {
        const y = middle + (line - 2) * gap;
        string.swing *= Math.exp(-seconds * 3.4);
        const size = still ? 0 : string.swing * gap * 0.42;
        const bend = (x: number) => {
          let pull = 0;
          for (const spot of [tempo, hand]) {
            if (!spot) continue;
            const away = spot.y * height - y;
            // A mão perto empurra a corda, como um arco.
            pull += Math.sign(away || 1) * gap * 0.55 * Math.exp(-((away / (gap * 1.6)) ** 2)) * Math.exp(-(((x - spot.x * width) / (width * 0.1)) ** 2));
          }
          return y + pull;
        };
        const shape = (part: number) => Math.sin(Math.PI * part) * Math.sin(Math.PI * string.waves * part);
        const shake = Math.cos((clock - string.phase) * 0.055) * size;
        if (size > 0.4) {
          // O olho não acompanha a corda: vê o borrão entre os dois extremos.
          context.beginPath();
          for (let at = 0; at <= POINTS; at++) context.lineTo((at / POINTS) * width, bend((at / POINTS) * width) + shape(at / POINTS) * size);
          for (let at = POINTS; at >= 0; at--) context.lineTo((at / POINTS) * width, bend((at / POINTS) * width) - shape(at / POINTS) * size);
          context.fillStyle = paint.gold;
          context.globalAlpha = Math.min(0.34, string.swing * 0.26);
          context.fill();
          context.globalAlpha = 1;
        }
        context.beginPath();
        for (let at = 0; at <= POINTS; at++) {
          const x = (at / POINTS) * width;
          context.lineTo(x, bend(x) + shape(at / POINTS) * shake);
        }
        context.strokeStyle = string.swing > 0.25 ? paint.gold : paint.ink;
        context.lineWidth = 1.4 + Math.min(1.6, string.swing * 1.6);
        context.stroke();
      });

      const xOf = (at: number) => head + (at - now) * pace;
      notes = notes.filter(({ at }) => xOf(at) > -gap * 2);
      const lineY = (place: number) => middle - (place * gap) / 2;
      const all: Shown[] = [...notes, ...orchestra.coming((width - head) / pace, bpm, volume).map((note) => ({ ...note, heard: false }))];
      context.lineCap = "butt";
      all.forEach((note, index) => {
        const x = xOf(note.at);
        const y = lineY(placeOn(note.pitch));
        const fresh = note.heard ? Math.max(0, 1 - (now - note.at) * 3.2) : 0;
        const size = gap * (0.5 + note.strength * 0.16 + fresh * 0.22);
        const colour = fresh > 0.02 ? paint.gold : paint.ink;
        context.globalAlpha = note.heard ? 0.35 + 0.65 * Math.min(1, x / head + 0.1) : 0.42;
        context.fillStyle = context.strokeStyle = colour;
        // Linha suplementar para a nota que passa da pauta.
        const place = placeOn(note.pitch);
        if (Math.abs(place) > 5) {
          context.lineWidth = 1.4;
          context.beginPath();
          context.moveTo(x - size * 1.25, middle - Math.sign(place) * gap * 3);
          context.lineTo(x + size * 1.25, middle - Math.sign(place) * gap * 3);
          context.stroke();
        }
        context.save();
        context.translate(x, y);
        context.rotate(-0.36);
        context.beginPath();
        context.ellipse(0, 0, size * 0.72, size * 0.5, 0, 0, Math.PI * 2);
        context.fill();
        context.restore();
        const beam = beamAt(note.step);
        const side = beam.up ? 1 : -1;
        const stemX = x + side * size * 0.62;
        const tip = lineY(beam.place);
        context.lineWidth = Math.max(1.4, gap * 0.05);
        context.beginPath();
        context.moveTo(stemX, y);
        context.lineTo(stemX, tip);
        context.stroke();
        // Colcheias do mesmo grupo de quatro andam ligadas.
        const after = all[index + 1];
        if (after && note.length === 1 && Math.floor(after.step / 4) === Math.floor(note.step / 4)) context.fillRect(stemX - 0.7, beam.up ? tip : tip - gap * 0.3, xOf(after.at) + side * size * 0.62 - stemX + 1.8, gap * 0.3);
        context.globalAlpha = 1;
      });

      if (tempo) trail.push({ ...tempo, at: clock });
      trail = trail.filter(({ at }) => clock - at < 420);
      context.lineCap = "round";
      context.strokeStyle = paint.gold;
      for (let at = 1; at < trail.length; at++) {
        const old = 1 - (clock - trail[at].at) / 420;
        context.globalAlpha = old * 0.9;
        context.lineWidth = 1 + old * 7;
        context.beginPath();
        context.moveTo(trail[at - 1].x * width, trail[at - 1].y * height);
        context.lineTo(trail[at].x * width, trail[at].y * height);
        context.stroke();
      }
      context.globalAlpha = 1;
      if (hand) {
        // A mão do volume segura um círculo que cresce com ele.
        context.lineWidth = 2.5;
        context.beginPath();
        context.arc(hand.x * width, hand.y * height, 14 + volume * 46, 0, Math.PI * 2);
        context.stroke();
      }
    },
  });

  return {
    canvas,
    paint: (next: Colours) => (paint = next),
    stop() {
      loop.stop();
      stopSizing();
      canvas.remove();
    },
  };
}
