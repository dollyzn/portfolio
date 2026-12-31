/** Quanto dura um voo, em segundos de som, e quantos pontos por segundo ficam no desenho. */
export const LONG = 12;
export const RATE = 30;
/** Um respiro entre duas notas ainda conta como voo; mais que isto, o pássaro espera. */
const BREATH = 0.45;
/** O menor número de semitons entre o alto e o baixo da tela: assim um tremor não vira montanha. */
const SPAN = 14;

export type Point = { /** A altura desenhada, em semitons. */ note: number; /** A nota que toca de volta. */ tone: number; /** De 0 a 1. */ loud: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

const SCALE = [0, 2, 4, 7, 9];
/** A nota mais próxima em uma escala de cinco notas, em que qualquer caminho soa bem. */
export function tuned(note: number, root = 60) {
  const octave = Math.floor((note - root) / 12);
  const options = [-1, 0, 1].flatMap((up) => SCALE.map((step) => root + (octave + up) * 12 + step));
  return options.reduce((best, one) => (Math.abs(one - note) < Math.abs(best - note) ? one : best));
}
/** Um assobio de verdade quase acerta a nota: puxa para ela sem trocar a melodia. */
export const nudged = (note: number) => note + (Math.round(note) - note) * 0.7;

/** Um voo do começo ao fim. O tempo só anda enquanto há som. */
export function createFlight() {
  const points: Point[] = [];
  let recent: number[] = [];
  let note: number | null = null;
  let flown = 0;
  let silent = Infinity;
  let range: { low: number; high: number } | null = null;
  let shown: { low: number; high: number } | null = null;
  return {
    points,
    get part() {
      return Math.min(1, flown / LONG);
    },
    get state(): "waiting" | "flying" | "resting" | "over" {
      if (flown >= LONG) return "over";
      if (note === null) return "waiting";
      return silent > BREATH ? "resting" : "flying";
    },
    get note() {
      return note;
    },
    /** De 0 a 1 na altura da tela. */
    heightOf(value: number) {
      return shown ? clamp((value - shown.low) / (shown.high - shown.low), 0, 1) : 0.5;
    },
    /** `free` é para o cursor: a tela já é a régua, então ela não se ajusta. */
    feed(heard: { note: number; loud: number } | null, seconds: number, free?: { low: number; high: number }) {
      if (flown >= LONG) return;
      if (heard) {
        // O meio das últimas três leituras: um engano sozinho não faz o pássaro pular.
        recent = [...recent.slice(-2), heard.note];
        const middle = [...recent].sort((a, b) => a - b)[recent.length >> 1];
        note = note === null || silent > BREATH ? middle : note + (middle - note) * (1 - Math.exp(-seconds * 26));
        silent = 0;
      } else {
        silent += seconds;
        recent = [];
        if (note === null || silent > BREATH) return;
        note -= seconds * 3;
      }
      if (free) range = shown = free;
      else {
        range ??= { low: note - SPAN / 2, high: note + SPAN / 2 };
        range = { low: Math.min(range.low, note - 1.5), high: Math.max(range.high, note + 1.5) };
        shown ??= { ...range };
        const ease = 1 - Math.exp(-seconds * 5);
        shown = { low: shown.low + (range.low - shown.low) * ease, high: shown.high + (range.high - shown.high) * ease };
      }
      flown += seconds;
      const loud = heard ? clamp(heard.loud, 0.12, 1) : 0;
      while (points.length < flown * RATE && points.length < LONG * RATE) points.push({ note, tone: free ? tuned(note) : nudged(note), loud });
    },
  };
}
export type Flight = ReturnType<typeof createFlight>;

/** Alisa sem tirar os picos do lugar: cada ponto vira a média dos vizinhos. */
export function smoothed(values: readonly number[], radius: number) {
  return values.map((_, at) => {
    let [sum, weight] = [0, 0];
    for (let near = Math.max(0, at - radius); near <= Math.min(values.length - 1, at + radius); near++) {
      const part = 1 - Math.abs(near - at) / (radius + 1);
      sum += values[near] * part;
      weight += part;
    }
    return sum / weight;
  });
}
