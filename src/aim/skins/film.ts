import type { SkinId } from "../progress";
import { SKINS } from ".";
import { createBrush } from "./brush";
import type { Bounds } from "./sheet";

type Context = CanvasRenderingContext2D;
/** Um gesto do pincel numa das três telas: uma chamada, com `args`, ou um ajuste, com `value`. */
type Step = { screen: number; name: string; args?: unknown[]; value?: unknown; at: number; stroke: number };

/** O que conta como pincelada. */
const STROKES = new Set(["fill", "stroke", "fillRect", "fillText"]);
/** Estas não deixam marca na tela. */
const SILENT = /^(constructor|create|get|is|measure)/;
const WIDTH = 1100;

/** Pinta uma skin anotando cada gesto. Depois dá para parar em qualquer ponto da pintura. */
export function filmSkin(id: SkinId, { x, band, focus }: Bounds) {
  const height = Math.round((WIDTH * (band[1] - band[0])) / (x[1] - x[0]));
  const brush = createBrush(WIDTH, height, focus * WIDTH);
  const screens = [brush.color, brush.relief, brush.glow];
  const steps: Step[] = [];
  let at = 0;
  let stroke = 0;

  const listen = (context: Context, screen: number) => {
    for (const [name, { value, get, set }] of Object.entries(Object.getOwnPropertyDescriptors(CanvasRenderingContext2D.prototype))) {
      if (typeof value === "function" && !SILENT.test(name)) {
        const act = value as (...args: unknown[]) => unknown;
        const heard = (...args: unknown[]) => {
          if (screen === 0 && STROKES.has(name)) {
            stroke++;
            // O grão são milhares de pontinhos: passam depressa.
            at += name === "fillRect" && Number(args[2]) * Number(args[3]) < 14 ? 0.04 : 1;
          }
          steps.push({ screen, name, args, at, stroke });
          return act.apply(context, args);
        };
        Object.defineProperty(context, name, { value: heard });
      } else if (get && set) {
        Object.defineProperty(context, name, {
          get: () => get.call(context),
          set: (next: unknown) => {
            steps.push({ screen, name, value: next, at, stroke });
            set.call(context, next);
          },
        });
      }
    }
  };
  screens.forEach(listen);
  SKINS[id].body(brush);

  let head = 0;
  const rewind = (reels: HTMLCanvasElement[]) => {
    head = 0;
    reels.forEach((reel, i) => {
      // Mudar o tamanho também apaga a tela e os ajustes dela.
      reel.width = screens[i].canvas.width;
      reel.height = screens[i].canvas.height;
      const pen = reel.getContext("2d")!;
      pen.fillRect(0, 0, reel.width, reel.height);
      pen.scale(reel.width / WIDTH, reel.height / height);
    });
  };

  return {
    strokes: stroke,
    rewind,
    /** Mostra a pintura até `part`, de 0 a 1. Devolve quantas pinceladas já foram dadas. */
    seek(reels: HTMLCanvasElement[], part: number) {
      const until = part * at;
      if (head > 0 && steps[head - 1].at > until) rewind(reels);
      const pens = reels.map((reel) => reel.getContext("2d") as unknown as Record<string, unknown>);
      for (; head < steps.length && steps[head].at <= until; head++) {
        const { screen, name, args, value } = steps[head];
        if (args) (pens[screen][name] as (...args: unknown[]) => void)(...args);
        else pens[screen][name] = value;
      }
      return head > 0 ? steps[head - 1].stroke : 0;
    },
  };
}
