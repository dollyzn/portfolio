import { keyOf, mod } from "../audio/key.ts";

export type Said = { note: number; /** Em segundos, a partir da primeira nota. */ at: number; long: number; force: number };
export const MOODS = ["tender", "playful", "stubborn", "dreamy", "curious"] as const;
export type Mood = (typeof MOODS)[number];

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
type Key = { tonic: number; minor: boolean };
const LOW = 48;
const HIGH = 91;

/** Quantos degraus da escala há até a nota, a partir da tônica mais grave. Nota de fora vai para a vizinha. */
export function degreeOf(note: number, { tonic, minor }: Key) {
  const scale = minor ? MINOR : MAJOR;
  const above = mod(note - tonic);
  const octave = Math.floor((note - tonic) / 12);
  let best = 0;
  scale.forEach((step, at) => Math.abs(step - above) < Math.abs(scale[best] - above) && (best = at));
  return octave * 7 + (above === 11 && minor ? 7 : best);
}
export const noteAt = (degree: number, { tonic, minor }: Key) => tonic + Math.floor(degree / 7) * 12 + (minor ? MINOR : MAJOR)[mod(degree, 7)];

/** O jeito de tocar vira humor: rápido, forte, devagar, subindo. */
export function moodOf(said: readonly Said[]): Mood {
  const gaps = said.slice(1).map(({ at }, index) => at - said[index].at);
  const pace = gaps.length ? gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length : 0.6;
  const force = said.reduce((sum, one) => sum + one.force, 0) / said.length;
  const climb = said[said.length - 1].note - said[0].note;
  const same = said.slice(1).filter(({ note }, index) => note === said[index].note).length;
  if (force > 0.78 || same > said.length / 3) return "stubborn";
  if (pace < 0.24) return "playful";
  if (pace > 0.72) return "dreamy";
  return climb > 3 ? "curious" : "tender";
}

/** O que ele aprende com a conversa: que passo costuma vir depois de qual, e os seus ritmos. */
export function createMemory() {
  const heard: Said[] = [];
  const steps = new Map<number, number[]>();
  let gaps: number[] = [];
  return {
    learn(said: readonly Said[]) {
      heard.push(...said);
      if (heard.length > 160) heard.splice(0, heard.length - 160);
      const key = this.key;
      const line = said.map(({ note }) => degreeOf(note, key));
      for (let at = 2; at < line.length; at++) {
        const before = line[at - 1] - line[at - 2];
        steps.set(before, [...(steps.get(before) ?? []), line[at] - line[at - 1]].slice(-12));
      }
      gaps = [...gaps, ...said.slice(1).map(({ at }, index) => at - said[index].at)].slice(-40);
    },
    get key(): Key {
      return heard.length ? keyOf(heard.slice(-60)) : { tonic: 2, minor: true };
    },
    /** O passo que você daria aqui, se já deu um parecido. */
    guess(before: number, random: () => number) {
      const known = steps.get(before);
      return known?.length ? known[Math.floor(random() * known.length)] : null;
    },
    get gaps() {
      return gaps;
    },
  };
}
export type Memory = ReturnType<typeof createMemory>;

type Manner = {
  /** Quanto o tempo estica, o quanto cada nota ocupa do espaço dela e a força. */
  stretch: number;
  legato: number;
  force: number;
  /** Em degraus, onde a resposta começa em relação a você. */
  shift: number;
  /** Quantas notas suas ele cita antes de seguir por conta. */
  quote: number;
  pedal: boolean;
};
export const MANNERS: Record<Mood, Manner> = {
  tender: { stretch: 1.12, legato: 1.15, force: 0.42, shift: 2, quote: 4, pedal: true },
  playful: { stretch: 0.62, legato: 0.5, force: 0.58, shift: 7, quote: 3, pedal: false },
  stubborn: { stretch: 1, legato: 0.8, force: 0.86, shift: 0, quote: 5, pedal: false },
  dreamy: { stretch: 1.5, legato: 1.9, force: 0.3, shift: 7, quote: 3, pedal: true },
  curious: { stretch: 0.9, legato: 0.85, force: 0.5, shift: 1, quote: 4, pedal: false },
};

/** Continua a conversa: cita o começo da sua frase do jeito dele, segue com os seus passos e ritmos, e fecha conforme o humor. */
export function answer(said: readonly Said[], mood: Mood, memory: Memory, random: () => number = Math.random): Said[] {
  const key = memory.key;
  const { stretch, legato, force, shift, quote } = MANNERS[mood];
  const line = said.map(({ note }) => degreeOf(note, key));
  const gaps = said.slice(1).map(({ at }, index) => Math.min(1.4, Math.max(0.09, at - said[index].at)));
  const usual = gaps.length ? [...gaps].sort((a, b) => a - b)[gaps.length >> 1] : 0.4;
  const gapAt = (at: number) => (gaps.length ? gaps[at % gaps.length] : usual);
  const loud = said.reduce((sum, one) => sum + one.force, 0) / said.length;
  const out: { degree: number; gap: number; force: number }[] = [];
  const put = (degree: number, gap: number, by = 1) => out.push({ degree, gap, force: by });

  // Primeiro, ele mostra que ouviu.
  const cited = line.slice(0, Math.min(quote, line.length));
  cited.forEach((degree, at) => {
    if (mood === "stubborn") return put(line[0] - (degree - line[0]), gapAt(at), at === 0 ? 1.1 : 1);
    if (mood === "playful") {
      put(degree + shift, gapAt(at) * (at % 2 ? 1 : 0.5));
      if (at % 2 === 0) put(degree + shift + 1, gapAt(at) * 0.5, 0.7);
      return;
    }
    put(degree + shift, gapAt(at));
  });

  // Depois, segue com a sua mão: os passos que você daria, nos seus ritmos.
  const length = Math.min(13, Math.max(4, Math.round(said.length * (mood === "dreamy" ? 0.8 : mood === "playful" ? 1.2 : 1))));
  let [before, now] = [out.length > 1 ? out[out.length - 1].degree - out[out.length - 2].degree : 1, out[out.length - 1].degree];
  const home = degreeOf(noteAt(line[0] + shift, key), key);
  for (let at = out.length; at < length - 1; at++) {
    let step = memory.guess(before, random) ?? [-1, 1, -2, 2][Math.floor(random() * 4)];
    if (mood === "stubborn" && random() < 0.4) step = 0;
    if (mood === "curious") step = Math.abs(step) * (at % 3 === 2 ? -1 : 1);
    if (mood === "dreamy") step = Math.abs(step) < 2 ? step * 2 : step;
    // Longe demais do começo, ele volta.
    if (Math.abs(now + step - home) > 8) step = -Math.sign(now - home) * Math.max(1, Math.abs(step));
    put((now += step), gapAt(at), 0.92);
    before = step;
  }

  // E fecha: em casa, com um ponto de interrogação ou batendo o pé.
  const tonicNear = Math.round((now - 0) / 7) * 7;
  if (mood === "tender") {
    put(tonicNear + 1, usual, 0.8);
    put(tonicNear, usual * 2.4, 0.75);
  } else if (mood === "playful") {
    const tail = out.slice(-2);
    for (const { degree } of tail) put(degree + 7, usual * 0.5, 0.8);
    put(tonicNear + 7, usual, 1);
  } else if (mood === "stubborn") {
    put(line[0], usual, 1.1);
    put(line[0], usual * 0.75, 1.15);
    put(line[0], usual * 2, 1.2);
  } else if (mood === "dreamy") {
    for (const up of [0, 2, 4, 8]) put(tonicNear + up, usual * 0.55, 0.75);
  } else {
    put(now + 2, usual * 0.8, 0.9);
    // O quinto grau, ou o segundo: nenhum dos dois encerra.
    put([1, 4, 8, 11].map((up) => tonicNear + up).reduce((best, one) => (one > now && Math.abs(one - now - 3) < Math.abs(best - now - 3) ? one : best), tonicNear + 8), usual * 2.2, 0.8);
  }

  let time = 0;
  const notes = out.map(({ degree, gap, force: by }, at) => {
    let note = noteAt(degree, key);
    while (note > HIGH) note -= 12;
    while (note < LOW) note += 12;
    // O tempo dele respira: nenhuma mão é um metrônomo.
    const long = gap * stretch * (1 + (random() - 0.5) * 0.05);
    const one = { note, at: time, long: Math.max(0.08, long * legato), force: Math.min(1, Math.max(0.12, (force * 0.75 + loud * 0.25) * by * (1 + Math.sin((at / out.length) * Math.PI) * 0.14))) };
    time += long;
    return one;
  });
  // A mão esquerda só aparece quando o humor pede calma.
  if (mood === "tender" || mood === "dreamy") {
    const last = notes[notes.length - 1];
    const chordAt = (index: number, up: number) => {
      const { note, at } = notes[index];
      let bass = noteAt(degreeOf(note, key) - up, key);
      while (bass > 55) bass -= 12;
      return { note: Math.max(36, bass), at, long: (last.at - at + last.long) * 0.9, force: force * 0.6 };
    };
    notes.push(chordAt(0, 2), { ...chordAt(notes.length - 1, 0), long: last.long * 1.4 });
  }
  return notes.sort((a, b) => a.at - b.at);
}

/** Se ninguém fala há um tempo, ele puxa assunto com três notas. */
export function opener(memory: Memory, random: () => number = Math.random): Said[] {
  const key = memory.key;
  const start = degreeOf(66, key) + Math.floor(random() * 3);
  const steps = [[0, 2, 1], [0, -1, 3], [0, 1, 4]][Math.floor(random() * 3)];
  return steps.map((step, at) => ({ note: noteAt(start + step, key), at: at * 0.42, long: at === 2 ? 1.2 : 0.36, force: 0.38 }));
}

/** O bom-dia dele: uma frase curta que sobe, para em cima e deixa a pergunta no ar. */
export function greeting(): Said[] {
  const melody = [62, 65, 69, 72, 69, 74].map((note, at) => ({ note, at: [0, 0.3, 0.6, 0.9, 1.5, 1.8][at], long: [0.34, 0.34, 0.34, 0.6, 0.34, 1.8][at], force: 0.34 + at * 0.03 }));
  return [...melody, { note: 50, at: 0, long: 1.7, force: 0.26 }, { note: 53, at: 1.8, long: 2, force: 0.26 }].sort((a, b) => a.at - b.at);
}

/** Quanto silêncio encerra a sua vez: quem toca devagar ganha mais tempo. */
export function waitOf(said: readonly Said[]) {
  const gaps = said.slice(1).map(({ at }, index) => at - said[index].at);
  const usual = gaps.length ? [...gaps].sort((a, b) => a - b)[gaps.length >> 1] : 0.5;
  return Math.min(1.7, Math.max(0.6, usual * 2.1));
}
