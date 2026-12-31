/** Tudo aqui parte só de intervalos, em milissegundos. Nenhuma tecla é conhecida. */

export const KEYS = 40;
/** Uma pausa deste tamanho vira cicatriz. */
export const PAUSE = 900;
const SCARS = 5;
/** Depois disto a pessoa foi fazer outra coisa: não conta como ritmo. */
const AWAY = 4000;

export type Pattern = "arch" | "loopLeft" | "loopRight" | "whorl";
export type Spot = { x: number; y: number };
export type Seed = Spot & { size: number };
export type Scar = Spot & { angle: number; long: number };
/** O molde das linhas: em volta dos núcleos elas dão a volta, nos deltas elas se separam. */
export type Mould = { cores: [Spot, Spot]; deltas: [Spot, Spot]; /** Distância entre duas linhas, em partes do desenho. */ gap: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const middleOf = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};

export type Rhythm = { pace: number; sway: number; drift: number; pauses: number; pattern: Pattern };
/** O resumo do ritmo: a pressa, o quanto ela varia e se a pessoa acelera ou freia. */
export function rhythmOf(gaps: number[]): Rhythm {
  const steady = gaps.filter((gap) => gap < PAUSE);
  const pauses = gaps.length - steady.length;
  if (!steady.length) return { pace: 0, sway: 0, drift: 0, pauses, pattern: "arch" };
  const pace = middleOf(steady);
  // Em proporção ao ritmo de cada um: quem digita devagar não é mais irregular por isso.
  const sway = middleOf(steady.map((gap) => Math.abs(gap - pace))) / Math.max(1, pace);
  const half = Math.ceil(steady.length / 2);
  const drift = steady.length < 4 ? 0 : (middleOf(steady.slice(half)) - middleOf(steady.slice(0, half))) / pace;
  const pattern: Pattern = sway < 0.12 ? "arch" : sway > 0.34 ? "whorl" : drift < 0 ? "loopLeft" : "loopRight";
  return { pace, sway, drift, pauses, pattern };
}

/** Quem digita rápido tem linhas finas; quem pensa entre as teclas, linhas largas. */
export function mouldOf({ pace, sway, pattern }: Rhythm): Mould {
  const gap = 0.0175 + clamp((pace - 90) / 360, 0, 1) * 0.0105;
  const lean = (sway - 0.2) * 0.5;
  // Um núcleo em cima de um delta se anula: é onde o par fica quando não é usado.
  const hidden = () => ({ x: 0.9, y: -1.7 });
  if (pattern === "whorl") return { gap, cores: [{ x: lean, y: 0.2 }, { x: -lean, y: -0.06 }], deltas: [{ x: -0.62, y: -0.62 }, { x: 0.62, y: -0.66 }] };
  if (pattern === "arch") return { gap, cores: [{ x: 0, y: -0.12 }, hidden()], deltas: [{ x: 0.02, y: -0.3 }, hidden()] };
  const side = pattern === "loopRight" ? 1 : -1;
  return { gap, cores: [{ x: side * -0.04, y: 0.12 + lean * 0.3 }, hidden()], deltas: [{ x: side * -0.56, y: -0.6 }, hidden()] };
}

/** Onde cada tecla deixa a sua gota: do centro para fora, com o tempo desviando o caminho. */
export function seedOf(at: number, gap: number): Seed {
  const beat = clamp(gap, 30, AWAY);
  const angle = at * 2.39996 + beat * 0.013;
  const far = 0.9 * Math.sqrt((at + 0.4) / KEYS);
  return { x: Math.cos(angle) * far * 0.78, y: Math.sin(angle) * far, size: 0.02 + clamp(beat / PAUSE, 0, 1) * 0.035 };
}

/** Cada pausa longa corta a digital; quanto mais longa, maior o corte. */
export function scarsOf(gaps: number[]): Scar[] {
  return gaps
    .map((gap, at) => ({ gap, at }))
    .filter(({ gap }) => gap >= PAUSE)
    .slice(0, SCARS)
    .map(({ gap, at }) => {
      const turn = gap * 0.0071 + at * 1.7;
      return { x: Math.cos(turn) * 0.38, y: Math.sin(turn * 1.3) * 0.5, angle: turn * 0.6, long: 0.12 + clamp((gap - PAUSE) / (AWAY - PAUSE), 0, 1) * 0.26 };
    });
}

/**
 * O quanto dois ritmos se parecem, de 0 a 1. Olha a pressa, a regularidade, o
 * arranque ou a freada, as pausas e o desenho das batidas uma a uma.
 */
export function likenessOf(one: number[], other: number[]) {
  const [a, b] = [rhythmOf(one), rhythmOf(other)];
  if (!a.pace || !b.pace) return 0;
  const steps = Math.min(one.length, other.length);
  const beat = (gaps: number[], pace: number, at: number) => Math.log(clamp(gaps[at] / pace, 0.25, 4));
  let apart = 0;
  for (let at = 0; at < steps; at++) apart += Math.abs(beat(one, a.pace, at) - beat(other, b.pace, at));
  const off = Math.abs(Math.log(a.pace / b.pace)) * 1.5 + Math.abs(a.sway - b.sway) * 1.6 + Math.abs(a.drift - b.drift) * 0.4 + Math.abs(a.pauses - b.pauses) * 0.08 + (apart / Math.max(1, steps)) * 0.5;
  return Math.exp(-off);
}
