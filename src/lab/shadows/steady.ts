import { heartOf, palmOf, type Deep, type Spot } from "./hands.ts";
import { readHand, type Reading } from "./poses.ts";
import { PLAIN, type Girth } from "./silhouette.ts";
import { TUNING } from "./tuning.ts";

/**
 * Filtro que segura o tremor de quem está parado e quase não atrasa quem se mexe: quanto mais
 * rápida a mudança, mais ele confia na leitura nova. (Casiez e outros, "1€ Filter", 2012.)
 */
export function createCalm() {
  let value = 0;
  let speed = 0;
  let started = false;
  const part = (cut: number, seconds: number) => 1 - Math.exp(-2 * Math.PI * cut * seconds);
  return {
    feed(next: number, seconds: number, { still, quick }: { still: number; quick: number }) {
      if (!started || seconds > 0.5) {
        [value, speed, started] = [next, 0, true];
        return value;
      }
      speed += ((next - value) / seconds - speed) * part(1.2, seconds);
      value += (next - value) * part(still + quick * Math.abs(speed), seconds);
      return value;
    },
    get speed() {
      return speed;
    },
    reset: () => void (started = false),
  };
}

/** O que a câmera viu de uma mão, já espelhado e com x e y na mesma medida. */
export type Seen = { points: readonly Spot[]; world?: readonly Deep[]; girth?: readonly (number | null)[] };
export type Hand = {
  id: number;
  /** Os 21 pontos em palmos, em volta do meio da mão. */
  shape: Spot[];
  /** O meio da palma na imagem, e o tamanho do palmo nela. */
  heart: Spot;
  palm: number;
  girth: Girth;
  reading: Reading;
  /** Quando foi vista pela última vez, em segundos, e há quanto tempo está em cena. */
  seenAt: number;
  since: number;
  /** Velocidade do meio da mão, em larguras de imagem por segundo. */
  speed: Spot;
};

type Kept = Hand & { calm: ReturnType<typeof createCalm>[]; place: ReturnType<typeof createCalm>[]; size: ReturnType<typeof createCalm> };

/**
 * Acompanha até duas mãos de uma leitura para a outra. Cada uma continua sendo ela mesma quando
 * se cruzam ou quando a câmera perde uma por um instante.
 */
export function createTracker() {
  let hands: Kept[] = [];
  let next = 1;
  const settle = (hand: Kept, { points, world, girth }: Seen, now: number) => {
    const gap = Math.max(1 / 120, now - hand.seenAt);
    const { fingers, place, width } = TUNING.steady;
    const palm = palmOf(points);
    const heart = heartOf(points);
    hand.palm = hand.size.feed(palm, gap, { still: place.still * 0.7, quick: place.quick });
    hand.heart = { x: hand.place[0].feed(heart.x, gap, place), y: hand.place[1].feed(heart.y, gap, place) };
    hand.speed = { x: hand.place[0].speed, y: hand.place[1].speed };
    hand.shape = points.map(({ x, y }, at) => ({ x: hand.calm[at * 2].feed((x - heart.x) / palm, gap, fingers), y: hand.calm[at * 2 + 1].feed((y - heart.y) / palm, gap, fingers) }));
    // A largura de um dedo não muda: cada medida só empurra um pouco a que já se tinha.
    if (girth) hand.girth = hand.girth.map((old, at) => old + ((girth[at] ?? old) - old) * width) as unknown as Girth;
    // A pose se lê nos pontos já firmes, para não piscar junto com a câmera.
    hand.reading = { ...readHand(hand.shape, world), heart: hand.heart, palm: hand.palm };
    hand.seenAt = now;
  };
  return {
    get hands(): readonly Hand[] {
      return hands;
    },
    see(seen: readonly Seen[], now: number) {
      const free = new Set(hands);
      // A dupla mais próxima se acha primeiro.
      const pairs = seen.flatMap((one, at) => hands.map((hand) => ({ at, hand, far: Math.hypot(heartOf(one.points).x - hand.heart.x - hand.speed.x * (now - hand.seenAt) * 0.5, heartOf(one.points).y - hand.heart.y - hand.speed.y * (now - hand.seenAt) * 0.5) / hand.palm }))).sort((a, b) => a.far - b.far);
      const taken = new Map<number, Kept>();
      for (const { at, hand, far } of pairs) {
        if (taken.has(at) || !free.has(hand) || far >= 3.4) continue;
        taken.set(at, hand);
        free.delete(hand);
      }
      seen.slice(0, 2).forEach((one, at) => {
        // A mesma mão às vezes vem duas vezes, uma em cima da outra.
        const twin = seen.slice(0, at).some((other) => Math.hypot(heartOf(other.points).x - heartOf(one.points).x, heartOf(other.points).y - heartOf(one.points).y) < palmOf(one.points) * 0.45);
        if (twin) return;
        let hand = taken.get(at);
        if (!hand) {
          if (hands.length >= 2 && !free.size) return;
          if (hands.length >= 2) hands = hands.filter((old) => old !== [...free][0]);
          hand = { id: next++, shape: [], heart: heartOf(one.points), palm: palmOf(one.points), girth: PLAIN, reading: readHand(one.points, one.world), seenAt: -Infinity, since: now, speed: { x: 0, y: 0 }, calm: Array.from({ length: 42 }, createCalm), place: [createCalm(), createCalm()], size: createCalm() };
          hands.push(hand);
        }
        settle(hand, one, now);
      });
    },
    /** Esquece quem sumiu há tempo demais e devolve os que se foram. */
    sweep(now: number): number[] {
      const gone = hands.filter((hand) => now - hand.seenAt > TUNING.steady.lost).map(({ id }) => id);
      if (gone.length) hands = hands.filter(({ id }) => !gone.includes(id));
      return gone;
    },
    clear: () => void (hands = []),
  };
}

/** Da largura do palmo na imagem ao quanto a mão está perto da vela, de 0 a 1. */
export const nearOf = (palm: number) => {
  const { far, near } = TUNING.depth;
  return Math.min(1, Math.max(0, Math.log(palm / far) / Math.log(near / far)));
};
