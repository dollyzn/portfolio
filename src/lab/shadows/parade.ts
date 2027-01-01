import { BODY, drawBeast } from "./beasts";
import type { Beast } from "./hands";

/** Unidades por segundo. */
const PACE = 122;
/** A fila: quem vem atrás de quem, e quem pega carona. */
const ORDER: readonly Beast[] = ["dog", "rabbit", "ox", "crab", "giraffe", "snail"];
const ON: readonly (readonly [Beast, Beast])[] = [["turtle", "ox"], ["bird", "giraffe"]];

/** O desfile do fim: todos, em fila, cada um no seu passo. */
export function createParade(width: number, still: boolean) {
  const spots: { beast: Beast; back: number; up: number; size: number; flies?: boolean }[] = [];
  let back = 0;
  for (const beast of ORDER) {
    back += BODY[beast].wide;
    spots.push({ beast, back, up: 0, size: 1 });
    const rider = ON.find(([, host]) => host === beast)?.[0];
    if (rider) spots.push({ beast: rider, back: back + 24, up: BODY[beast].seat[1] * -1 - 2, size: 0.62 });
    back += BODY[beast].wide + 34;
  }
  spots.push({ beast: "owl", back: 120, up: 215, size: 1, flies: true });
  const long = still ? 7 : (width + back + 60) / PACE;
  return {
    long,
    draw(paint: CanvasRenderingContext2D, clock: number, time: number, ground: number, scale: number, whale: boolean) {
      const far = clock * PACE;
      const squeeze = still ? Math.min(1, width / (back + 60)) : 1;
      if (still) paint.globalAlpha = Math.min(1, clock, Math.max(0, long - clock));
      for (const { beast, back: behind, up, size, flies } of whale ? [{ beast: "whale" as const, back: back * 0.72, up: 250, size: 0.9, flies: true }, ...spots] : spots) {
        const x = still ? width / 2 + (back / 2 - behind) * squeeze : far - behind - 30;
        const rides = up > 0 && !flies;
        const step = still || rides ? 0.6 : flies ? time * (beast === "whale" ? 1.5 : 7) : (far / 100) * Math.max(0.9, Math.min(1.9, BODY[beast].steps)) * Math.PI * 2;
        const bob = still ? 0 : Math.sin(time * 1.6 + behind) * (flies ? 9 : 0);
        drawBeast(paint, beast, x * scale, ground + 1.5 - (up + bob) * scale, scale * size * squeeze, 1, { step, time, air: flies ? 1 : 0, a: flies ? Math.sin(step) : beast === "turtle" ? 1 : 0.2, wag: 1, open: Math.max(0, Math.sin(time * 5 + behind)) ** 4 * 0.6 });
      }
      paint.globalAlpha = 1;
    },
  };
}
export type Parade = ReturnType<typeof createParade>;
