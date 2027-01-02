/** Um lugar no vidro: de 0 a 1, do canto de cima à esquerda de quem tocou. */
export type Spot = { x: number; y: number };
/** O dedo de alguém: onde está, se encosta, e se dá para ver a mão. */
export type Finger = Spot & { down: boolean; near: boolean };

/** Quanto o vidro leva para embaçar de novo, em segundos. */
export const LIFE = 24;
/** Os dedos se encontram a esta distância, e só se separam a esta outra. Em alturas do vidro. */
const MEET = 0.05;
const PART = 0.085;

/** O formato do vidro que serve às duas telas: nenhuma das duas fica com uma tirinha. */
export const paneOf = (mine: number, theirs: number | null) => Math.min(1.9, Math.max(0.52, theirs ? Math.sqrt(mine * theirs) : mine));
/** O que o outro tocou, visto daqui. Em um vidro de verdade, a direita dele é a minha esquerda. */
export const seenFrom = ({ x, y }: Spot, mirrored: boolean): Spot => ({ x: mirrored ? 1 - x : x, y });
export const farBetween = (a: Spot, b: Spot, aspect: number) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);

/** O encontro de dois dedos: esquenta enquanto dura e esfria depois. */
export function createWarmth() {
  let heat = 0;
  let together = false;
  let held = 0;
  let spot: Spot = { x: 0.5, y: 0.5 };
  return {
    step(mine: Finger, theirs: Finger, aspect: number, seconds: number) {
      const before = together;
      const close = farBetween(mine, theirs, aspect) < (together ? PART : MEET);
      together = mine.down && theirs.down && close;
      if (together) spot = { x: (mine.x + theirs.x) / 2, y: (mine.y + theirs.y) / 2 };
      held = together ? held + seconds : 0;
      heat += ((together ? 1 : 0) - heat) * (1 - Math.exp(-seconds * (together ? 1.9 : 1.1)));
      return { heat, together, held, spot, began: together && !before };
    },
  };
}

/** Pontos em inteiros pequenos: cabem muitos em um recado. */
const FINE = 4000;
/** Quantos pontos cada recado repete: se um se perder, o próximo traz o que faltou. */
export const TAIL = 8;

export type Mail =
  /** Um pedaço do traço de agora. `n` é o número do último ponto, e `p`, os últimos pontos: x, y, x, y… */
  | { t: "draw"; id: number; n: number; p: number[] }
  /** O dedo perto do vidro, sem encostar, ou longe dele. */
  | { t: "hover"; x: number; y: number; near: boolean }
  | { t: "up"; id: number }
  /** O formato da tela, para os dois terem o mesmo vidro. */
  | { t: "shape"; aspect: number }
  | { t: "mode"; mirrored: boolean }
  | { t: "fog" };

const between = (value: unknown, low: number, high: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
export function readMail(value: unknown): Mail | null {
  const { t, id, n, p, x, y, near, aspect, mirrored } = (typeof value === "object" && value ? value : {}) as Record<string, unknown>;
  switch (t) {
    case "draw":
      if (!Number.isSafeInteger(id) || !Number.isSafeInteger(n) || (n as number) < 0 || !Array.isArray(p) || !p.length || p.length > TAIL * 2 || p.length % 2 || !p.every((one) => between(one, -FINE, FINE * 2))) return null;
      return { t, id: id as number, n: n as number, p: p as number[] };
    case "hover":
      return between(x, -1, 2) && between(y, -1, 2) && typeof near === "boolean" ? { t, x, y, near } : null;
    case "up":
      return Number.isSafeInteger(id) ? { t, id: id as number } : null;
    case "shape":
      return between(aspect, 0.2, 5) ? { t, aspect } : null;
    case "mode":
      return typeof mirrored === "boolean" ? { t, mirrored } : null;
    case "fog":
      return { t };
    default:
      return null;
  }
}

/** O meu traço, pronto para viajar. */
export function createPencil() {
  let now: { id: number; points: Spot[] } | null = null;
  let last = 0;
  return {
    down(spot: Spot) {
      now = { id: (last = Math.max(last + 1, Date.now())), points: [spot] };
    },
    /** `true` se o dedo andou o bastante para valer um ponto novo. */
    move(spot: Spot, aspect: number) {
      if (!now) return false;
      if (farBetween(now.points.at(-1)!, spot, aspect) < 0.004) return false;
      now.points.push(spot);
      return true;
    },
    up() {
      const id = now?.id ?? null;
      now = null;
      return id;
    },
    /** O recado de agora. Parado, ele se repete: é assim que o outro sabe que o dedo continua ali. */
    told(): Mail | null {
      if (!now) return null;
      return { t: "draw", id: now.id, n: now.points.length - 1, p: now.points.slice(-TAIL).flatMap(({ x, y }) => [Math.round(x * FINE), Math.round(y * FINE)]) };
    },
  };
}

/** Os traços do outro, remontados: recado repetido, fora de ordem ou perdido não risca duas vezes nem emenda errado. */
export function createReader(draw: (from: Spot, to: Spot) => void) {
  let now: { id: number; n: number; spot: Spot } | null = null;
  let ended = 0;
  return {
    hear({ id, n, p }: Extract<Mail, { t: "draw" }>): Spot | null {
      if (id <= ended || (now && id < now.id)) return null;
      const points = Array.from({ length: p.length / 2 }, (_, at) => ({ n: n - p.length / 2 + 1 + at, x: p[at * 2] / FINE, y: p[at * 2 + 1] / FINE }));
      const fresh = now?.id === id ? points.filter((one) => one.n > now!.n) : points;
      let before = now?.id === id ? now.spot : null;
      for (const { x, y } of fresh) {
        draw(before ?? { x, y }, { x, y });
        before = { x, y };
      }
      if (fresh.length || now?.id !== id) now = { id, n: Math.max(n, now?.id === id ? now.n : 0), spot: before! };
      return now.spot;
    },
    up(id: number) {
      ended = Math.max(ended, id);
      if (now && now.id <= id) now = null;
    },
    clear: () => void (now = null),
  };
}
