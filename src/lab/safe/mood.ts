/** O temperamento do gato: o que ele sente, o que faz com isso e o que diz. Sem tela e sem som. */

export const OPENINGS = ["stretch", "peek", "asleep", "refuse"] as const;
export type Opening = (typeof OPENINGS)[number];
export type Act = "asleep" | "lie" | "sit" | "stretch" | "peek" | "duck" | "back";
export type Said = "ask" | "content" | "grumble" | "hiss" | "steps" | "swat" | "yawn";
/** O que se conta por escrito, para quem está sem som ou sem tela. */
export type Tale = Opening | "stirs" | "purrs" | "warns" | "swats" | "sulks" | "forgives" | "hunts" | "dozes" | "comes";

export type Hand = {
  /** O cursor ou o dedo está sobre o gato, andando devagar. */
  stroking: boolean;
  /** De 0 a 1: quanto o cursor está agitado perto dele. */
  tease: number;
};
export const IDLE_HAND: Hand = { stroking: false, tease: 0 };

/** A abertura muda a cada vez: nunca a mesma duas vezes seguidas. */
export const openingAfter = (last: string | null, random = Math.random): Opening => {
  const rest = OPENINGS.filter((opening) => opening !== last);
  return rest[Math.floor(random() * rest.length)];
};

const FIRST: Record<Opening, Act> = { stretch: "stretch", peek: "peek", asleep: "asleep", refuse: "back" };
const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function createMood(opening: Opening, random: () => number = Math.random) {
  const between = (low: number, high: number) => low + random() * (high - low);
  /** Cada gato nasce de um jeito. */
  const temper = { patience: between(5.5, 10), lazy: between(0.6, 1.5), nosy: between(0.6, 1.4) };
  let act: Act = FIRST[opening];
  /** Segundos neste gesto, e quanto falta para o próximo, quando ele tem hora. */
  let since = 0;
  let next = { stretch: 2.3, peek: between(2.6, 4), asleep: Infinity, refuse: between(4, 6) }[opening];
  let quiet = 0;
  let pats = 0;
  let spoke = 0;
  let purring = false;
  const feel = { fond: 0, cross: 0, keen: 0, sleepy: opening === "asleep" ? 1 : 0.2 };
  let said: Said[] = [];
  let told: Tale | null = opening;

  const go = (to: Act, time = Infinity) => ([act, since, next] = [to, 0, time]);
  const speak = (word: Said, gap = 2.4) => {
    if (spoke < gap) return;
    spoke = 0;
    said.push(word);
  };
  const storm = () => {
    said.push("swat", "hiss");
    spoke = 0;
    told = "swats";
    purring = false;
    feel.fond = 0;
    go("back", between(5, 8));
  };
  const calm = () => act === "back" || act === "peek" || act === "duck" || act === "stretch";

  return {
    feel,
    temper,
    get act() {
      return act;
    },
    get purring() {
      return purring;
    },
    /** Um toque só: o clique, a barra de espaço, um dedo rápido. */
    pat() {
      quiet = 0;
      pats++;
      if (act === "asleep") {
        feel.sleepy -= 0.4;
        told = "stirs";
        if (feel.sleepy > 0.3) return void speak("content", 1.4);
        go("lie");
        return void speak("ask", 0.8);
      }
      if (act === "back") {
        // Insistir com quem emburrou só aumenta a espera.
        feel.cross = clamp(feel.cross + 0.25);
        next = Math.min(since + between(4, 6), since + 7);
        told = "sulks";
        return void speak("grumble", 1.6);
      }
      if (act === "peek") return void ((next = since + between(1.5, 2.5)), speak("grumble", 1.6));
      feel.cross = clamp(feel.cross + 1.15 / temper.patience);
      feel.fond = clamp(feel.fond + 0.3);
      feel.sleepy = clamp(feel.sleepy - 0.15);
      if (feel.cross >= 1) return storm();
      if (feel.cross > 0.62) return void ((told = "warns"), speak("grumble"));
      if (pats % 3 === 1) speak(random() < 0.6 ? "content" : "ask");
    },
    /** Chamar a cada quadro. */
    tick(seconds: number, { stroking, tease }: Hand = IDLE_HAND) {
      since += seconds;
      spoke += seconds;
      const touched = stroking || tease > 0.25;
      quiet = touched ? 0 : quiet + seconds;
      const settled = !calm() && act !== "asleep";

      if (stroking && act === "asleep") feel.sleepy = clamp(feel.sleepy - seconds * 0.12);
      if (stroking && (settled || act === "asleep")) {
        feel.fond = clamp(feel.fond + seconds * 0.45);
        if (settled) feel.cross = clamp(feel.cross + seconds / temper.patience);
      } else {
        feel.fond = clamp(feel.fond - seconds * 0.1);
        feel.cross = clamp(feel.cross - seconds * (act === "back" ? 0.1 : 0.16));
      }
      feel.keen = clamp(feel.keen + (settled && tease > 0.25 ? tease * temper.nosy * seconds * 0.7 : -seconds * 0.35));

      if (settled && feel.cross >= 1) storm();
      else if (settled && feel.cross > 0.68 && told !== "warns" && stroking) {
        told = "warns";
        speak("grumble");
      }
      const warm = feel.fond > 0.35 && feel.cross < 0.68 && !calm();
      if (warm && !purring) told = "purrs";
      purring = purring ? feel.fond > 0.12 && feel.cross < 0.68 && !calm() : warm;

      if (settled && feel.keen > 0.75) {
        feel.keen = 0.2;
        told = "hunts";
        said.push("swat");
        if (act === "lie") go("sit");
      }

      if (since > next) {
        if (act === "stretch") {
          go("sit");
          speak("ask", 0);
        } else if (act === "peek") {
          said.push("steps");
          go("duck", 0.75);
        } else if (act === "duck") {
          go("sit");
          told = "comes";
          speak("content", 0);
        } else if (act === "back") {
          // Deixado em paz, a curiosidade vence.
          feel.cross = 0.1;
          told = "forgives";
          go("sit");
          speak("content", 0);
        } else next = Infinity;
      }

      // Sem ninguém por perto, a preguiça ganha.
      if (settled) feel.sleepy = clamp(feel.sleepy + (quiet > 5 ? seconds * 0.045 * temper.lazy : -seconds * 0.05));
      if (act === "sit" && quiet > 9 / temper.lazy && since > 6) {
        speak("yawn", 3);
        go("lie");
      }
      if (act === "lie" && feel.sleepy > 0.85) {
        told = "dozes";
        feel.sleepy = 1;
        go("asleep");
      }
      if (act === "asleep") feel.sleepy = feel.sleepy < 0.25 ? feel.sleepy : clamp(feel.sleepy + seconds * 0.05);
      if (act === "asleep" && feel.sleepy < 0.25) {
        told = "stirs";
        go("lie");
        speak("ask", 0.8);
      }
    },
    /** O que ele disse desde a última pergunta. */
    words() {
      const now = said;
      said = [];
      return now;
    },
    get tale() {
      return told;
    },
  };
}
export type Mood = ReturnType<typeof createMood>;
