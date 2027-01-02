import { BLINKS, SEASONS, STORY, type Scene } from "./story.ts";

/**
 * O caminho da história. Quem escolhe é o piscar: depressa, no tempo normal, depois de segurar
 * os olhos abertos, ou duas vezes seguidas. Nada na tela conta isso antes da hora: o fim, sim.
 */
export type Pace = "quick" | "even" | "held" | "twice";
/** Em segundos, entre uma piscada e a anterior. Uma pessoa calma pisca a cada três ou quatro. */
export const QUICK = 1.9;
export const HELD = 6;
/** Duas piscadas seguidas são um cumprimento, se antes delas houve calma. */
export const TWICE = 1.15;
export const paceOf = (seconds: number, before: number): Pace => (seconds < TWICE && before >= QUICK ? "twice" : seconds < QUICK ? "quick" : seconds >= HELD ? "held" : "even");

/** Uma cena: `tell` é o texto que a descreve, e `hush` pede silêncio. */
export type Beat = Scene & { tell: string; hush?: boolean };
export const ENDS = { fright: ["open", "return", "stare", "straw", "tea"], calm: ["guest", "year", "dawn", "visit"] } as const;
export type Version = keyof typeof ENDS;
export type End = (typeof ENDS)[Version][number];
/** Os fins em que alguém pula na tela. */
export const SCARES: readonly End[] = ["open", "return", "stare"];

type Tell = "far" | "gone" | "first" | "closer" | "dark" | "beside" | "open" | "behind" | "room" | "seat" | "window" | "nobody" | "corner" | "again" | "back" | "wave" | "knock" | "tea" | "pale" | "straw";
type Node = { scene: Scene & { hush?: boolean }; /** Para onde cada jeito de piscar leva. Com mais de um, vale o que ainda não foi visto. */ quick: Step[]; even: Step[]; held: Step[]; /** Só onde há alguém a quem responder. */ twice?: Step; /** Aqui, encarar demais também acaba. */ stare?: boolean };
type Step = Tell | `!${(typeof ENDS)["fright"][number]}`;
const indoors = { place: "room", lamp: true, out: true, cup: true } as const;

const ROAD: Record<Tell, Node> = {
  far: { scene: { place: "field", near: 0.62, lit: ["right"], bird: true }, quick: ["gone"], even: ["gone"], held: ["gone"] },
  gone: { scene: { place: "field", near: 0.62, lit: ["attic"], bird: false }, quick: ["first"], even: ["first"], held: ["first"] },
  // Depressa, ele ganha terreno. Encarado de longe, ele para.
  first: { scene: { place: "field", near: 1.25, lit: ["attic"], posts: true, other: 0 }, quick: ["beside"], even: ["closer", "dark"], held: ["dark", "open"] },
  closer: { scene: { place: "field", near: 1.25, lit: ["attic"], posts: true, other: 1 }, quick: ["behind"], even: ["dark", "beside"], held: ["back"], twice: "wave" },
  dark: { scene: { place: "field", near: 1.25, lit: [], posts: true }, quick: ["behind"], even: ["beside", "open"], held: ["open"] },
  beside: { scene: { place: "field", near: 2.3, lit: ["left"], posts: true, other: 2 }, quick: ["behind"], even: ["open", "behind"], held: ["back"], twice: "wave" },
  back: { scene: { place: "field", near: 2.3, lit: ["left"], posts: true, other: 0 }, quick: ["behind"], even: ["open"], held: ["pale"] },
  open: { scene: { place: "field", near: 2.3, lit: ["door"], posts: true }, quick: ["behind", "room"], even: ["room"], held: ["behind"] },
  behind: { scene: { place: "field", near: 4.6, lit: ["door"], other: 3 }, quick: ["!open"], even: ["room"], held: ["room"], twice: "wave", stare: true },
  room: { scene: { place: "room", lamp: true, picture: "house" }, quick: ["window"], even: ["seat", "window"], held: ["seat"] },
  seat: { scene: { ...indoors, picture: "room", hush: true }, quick: ["corner"], even: ["window"], held: ["window"] },
  window: { scene: { ...indoors, picture: "room", other: "window" }, quick: ["corner"], even: ["nobody", "corner"], held: ["pale"], twice: "knock" },
  nobody: { scene: { ...indoors, picture: "empty", hush: true }, quick: ["corner"], even: ["corner", "again"], held: ["again"] },
  corner: { scene: { ...indoors, lamp: false, picture: "empty", other: "corner", hush: true }, quick: ["!open"], even: ["!open"], held: ["!open"], twice: "tea", stare: true },
  // O começo de novo, só que sem luz e sem vento.
  again: { scene: { place: "field", near: 0.62, lit: [], bird: false, hush: true }, quick: ["!return"], even: ["!return"], held: ["!return"] },
  // Ele responde. Quem continua com calma ganha companhia, e quem se afoba quebra a conversa.
  wave: { scene: { place: "field", near: 2.3, lit: ["left", "door"], posts: true, other: 2, wave: true }, quick: ["behind"], even: ["knock"], held: ["knock"], twice: "knock" },
  knock: { scene: { ...indoors, picture: "room", other: "window", wave: true }, quick: ["corner"], even: ["tea"], held: ["tea"], twice: "tea" },
  tea: { scene: { ...indoors, picture: "room", other: "tea" }, quick: ["!tea"], even: ["!tea"], held: ["!tea"] },
  // Segurar os olhos faz o tempo passar do lado de fora, e o dia não deixa ninguém assustar.
  pale: { scene: { place: "field", near: 1.25, lit: ["attic"], posts: true, other: 0, dawn: 1 }, quick: ["dark"], even: ["straw"], held: ["straw"] },
  straw: { scene: { place: "field", near: 1.25, lit: [], posts: true, bird: true, other: 1, straw: true, dawn: 3 }, quick: ["!straw"], even: ["!straw"], held: ["!straw"] },
};
/** As duas cenas que já são o fim: as palavras chegam sozinhas, sem mais uma piscada. */
const LAST: Partial<Record<string, End>> = { tea: "tea", straw: "straw" };

export type Walk = {
  readonly beat: Beat;
  /** Quantas piscadas até aqui. */
  readonly steps: number;
  /** De 0 a 1, o quanto a cena aperta. */
  readonly tension: number;
  /** Quantos segundos ele aguenta ser encarado, onde encarar não ajuda. */
  readonly wait: number | null;
  readonly seen: readonly string[];
  /** Uma piscada. Com `end`, a história acabou: de susto, ou na cena que acabou de chegar. */
  blink(pace: Pace): { end?: End };
};

/** `known` são as cenas da vez anterior: entre dois caminhos possíveis, vale o que for novidade. */
function walkFright(roll: () => number, known: readonly string[]): Walk {
  let at: Tell = "far";
  const seen: Tell[] = ["far"];
  const pick = (ways: readonly Step[]) => {
    // Nunca a mesma cena duas vezes na mesma história, a não ser que não haja outra.
    const fresh = ways.filter((way) => !seen.includes(way as Tell));
    const unseen = fresh.filter((way) => !known.includes(way));
    const list = unseen.length && roll() < 0.85 ? unseen : fresh.length ? fresh : ways;
    return list[Math.floor(roll() * list.length)];
  };
  return {
    get beat() {
      return { ...ROAD[at].scene, tell: at };
    },
    get steps() {
      return seen.length - 1;
    },
    get tension() {
      return at === "tea" || at === "straw" ? 0 : Math.min(1, (seen.length - 1) / 8);
    },
    get wait() {
      return ROAD[at].stare ? HELD + 1.5 + roll() * 3 : null;
    },
    get seen() {
      return seen;
    },
    blink(pace) {
      const { twice, quick, even, held } = ROAD[at];
      let next = pace === "twice" ? (twice ?? pick(quick)) : pick({ quick, even, held }[pace]);
      // Dando voltas no mesmo lugar, a história acha um fim.
      if (seen.length > 13 && !next.startsWith("!") && !(next in LAST)) next = "!open";
      if (next.startsWith("!")) return { end: next.slice(1) as End };
      at = next as Tell;
      seen.push(at);
      return LAST[at] ? { end: LAST[at] } : {};
    },
  };
}

/** A calma: a mesma visita de sempre, mas a pressa faz passar o ano, e a paciência traz o dia. */
function walkCalm(): Walk {
  let [at, seasons, dawn, steps] = [0, 0, 0, 0];
  let visit = false;
  const seen = ["0"];
  return {
    get beat(): Beat {
      const air = { ...(seasons && seasons <= SEASONS.length ? { season: SEASONS[seasons - 1] } : {}), ...(dawn ? { dawn: dawn as 1 | 2 | 3 } : {}) };
      if (visit) return { place: "room", lamp: true, picture: "house", out: true, cup: true, guest: true, tell: "visit", ...air };
      // Nos outros dois fins, a casa inteira acorda.
      if (seasons > SEASONS.length) return { place: "field", near: 1.25, lit: ["left", "right", "attic"], bird: true, posts: true, tell: "year", ...air };
      if (dawn === 3) return { place: "field", near: 1.25, lit: [], bird: true, posts: true, tell: "morning", ...air };
      return { ...STORY[at], tell: String(at), ...air };
    },
    get steps() {
      return steps;
    },
    tension: 0,
    wait: null,
    get seen() {
      return seen;
    },
    blink(pace) {
      steps++;
      const scene = STORY[at];
      if (pace === "twice" && ((scene.place === "field" && scene.someone) || (scene.place === "room" && scene.visitor))) {
        visit = true;
        return { end: "visit" };
      }
      // A primeira piscada ainda não diz nada sobre a pressa de ninguém.
      if (pace === "quick" && steps > 1) {
        seasons++;
        if (seasons > SEASONS.length) return { end: "year" };
        if (at < 6 && seasons % 2) at++;
      } else if (pace === "held" && steps > 1) {
        dawn++;
        if (dawn >= 3) return { end: "dawn" };
        if (at < BLINKS - 2) at++;
      } else at++;
      seen.push(String(at));
      return at >= BLINKS ? { end: "guest" } : {};
    },
  };
}
export const createWalk = (version: Version, roll: () => number = Math.random, known: readonly string[] = []): Walk => (version === "calm" ? walkCalm() : walkFright(roll, known));
