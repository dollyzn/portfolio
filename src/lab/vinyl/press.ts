/** Um giro do disco são dois compassos: trinta e duas semicolcheias. */
export const STEPS = 32;
export const RINGS = 12;
export const BPM = 122;
export const STEP = 15 / BPM;
/** Um giro, em segundos. */
export const TURN = STEPS * STEP;
export const INKS = ["piano", "bass", "drums", "chords"] as const;
export type Ink = (typeof INKS)[number];
/** Um ponto do disco: `turn` é a volta, de 0 a 1, e `far`, do selo, 0, até a borda, 1. */
export type Dot = { turn: number; far: number };
export type Stroke = { ink: Ink | "wipe"; dots: Dot[] };
export type Note = { step: number; ink: Ink; /** Em MIDI. Na bateria, a peça. */ note: number; loud: number; /** Em semicolcheias. */ long: number; /** Em segundos, para um traço que atravessa o disco virar um arpejo. */ late: number; ring: number };

/** As cinco notas que nunca brigam, do selo para a borda. */
const PENTA = [0, 3, 5, 7, 10];
const ladder = (from: number) => Array.from({ length: RINGS }, (_, ring) => from + 12 * Math.floor(ring / 5) + PENTA[ring % 5]);
export const TUNES = { piano: ladder(57), bass: ladder(33) } as const;
/** Seis acordes de lá menor, do mais fundo ao mais aberto, dois anéis para cada um. */
export const CHORDS = [
  [53, 57, 60, 64, 67],
  [57, 60, 62, 65, 69],
  [57, 60, 64, 67, 71],
  [59, 62, 67, 69, 74],
  [60, 64, 67, 71, 74],
  [62, 64, 67, 72, 76],
] as const;
/** As peças da bateria: o bumbo perto do selo, a palma no meio e os pratos na borda. */
export const DRUMS = ["kick", "tom", "clap", "shaker", "hat", "open"] as const;
export const drumAt = (ring: number) => DRUMS[Math.min(DRUMS.length - 1, Math.floor((ring / RINGS) * DRUMS.length))];

/**
 * Onde um traço comprido volta a soar. Um ponto toca sempre, na hora dele. Já um arco
 * inteiro soaria como metralhadora: aqui ele vira o balanço que cada um teria em uma pista.
 */
const GROOVE: Record<Ink, (spot: number, ring: number) => number> = {
  piano: (spot) => [0.7, 0, 0, 0.9, 0, 0, 0.75, 0, 0, 0, 0.85, 0, 0, 0.7, 0, 0][spot],
  bass: (spot) => [0, 0, 0.95, 0, 0, 0.6, 0.9, 0, 0, 0, 0.95, 0, 0, 0.7, 0.9, 0][spot],
  chords: (spot) => [0, 0, 0, 0.9, 0, 0, 0.7, 0, 0, 0, 0, 1, 0, 0, 0, 0][spot],
  drums: (spot, ring) => {
    switch (drumAt(ring)) {
      case "kick":
        return spot % 4 === 0 ? 1 : 0;
      case "tom":
        return [3, 6, 11, 14].includes(spot) ? 0.8 : 0;
      case "clap":
        return spot === 4 || spot === 12 ? 1 : 0;
      case "shaker":
        return [0.5, 0.3, 0.7, 0.35][spot % 4];
      case "hat":
        return spot % 2 === 0 ? 0.75 : 0;
      case "open":
        return spot % 4 === 2 ? 0.9 : 0;
    }
  },
};

const stepOf = (turn: number) => ((Math.round(turn * STEPS) % STEPS) + STEPS) % STEPS;
const ringOf = (far: number) => Math.min(RINGS - 1, Math.max(0, Math.floor(far * RINGS)));
/** O caminho mais curto entre duas voltas: ninguém desenha o disco inteiro para trás. */
const swing = (from: number, to: number) => ((((to - from + 0.5) % 1) + 1) % 1) - 0.5;

/** Por onde um traço passa, casa por casa. */
export function cellsOf(dots: readonly Dot[]): [step: number, ring: number][] {
  const cells = new Map<string, [number, number]>();
  const mark = ({ turn, far }: Dot) => cells.set(`${stepOf(turn)}:${ringOf(far)}`, [stepOf(turn), ringOf(far)]);
  dots.forEach((dot, at) => {
    const before = dots[at - 1];
    if (!before) return mark(dot);
    const [by, out] = [swing(before.turn, dot.turn), dot.far - before.far];
    const parts = Math.max(1, Math.ceil(Math.max(Math.abs(by) * STEPS, Math.abs(out) * RINGS) * 3));
    for (let part = 1; part <= parts; part++) mark({ turn: before.turn + (by * part) / parts, far: before.far + (out * part) / parts });
  });
  return [...cells.values()];
}

/** A matriz do disco: que tinta cobre cada casa. A borracha limpa todas, com uma casa de folga para os lados. */
export function gridOf(strokes: readonly Stroke[]): Record<Ink, Uint8Array> {
  const grid = Object.fromEntries(INKS.map((ink) => [ink, new Uint8Array(STEPS * RINGS)])) as Record<Ink, Uint8Array>;
  for (const { ink, dots } of strokes)
    for (const [step, ring] of cellsOf(dots)) {
      if (ink !== "wipe") grid[ink][step * RINGS + ring] = 1;
      else for (const one of INKS) for (const side of [-1, 0, 1]) if (ring + side >= 0 && ring + side < RINGS) grid[one][step * RINGS + ring + side] = 0;
    }
  return grid;
}

/** O mais de notas que um traço atravessado vira, e o intervalo entre elas. */
const MOST: Record<Ink, number> = { piano: 5, bass: 1, drums: 3, chords: 1 };
const STRUM = 0.024;

/** O desenho virando música: o que soa em cada casa de um giro. */
export function notesOf(strokes: readonly Stroke[]): Note[] {
  const grid = gridOf(strokes);
  const notes: Note[] = [];
  for (const ink of INKS) {
    const on = (step: number, ring: number) => grid[ink][((step + STEPS) % STEPS) * RINGS + ring] === 1;
    for (let step = 0; step < STEPS; step++) {
      const here: { ring: number; loud: number }[] = [];
      for (let ring = 0; ring < RINGS; ring++) {
        if (!on(step, ring)) continue;
        // Começou aqui: soa. Veio da casa de trás: só soa onde o balanço pede.
        const loud = on(step - 1, ring) ? GROOVE[ink](step % 16, ring) : 1;
        if (loud) here.push({ ring, loud });
      }
      if (!here.length) continue;
      // O traço que cruza muitos anéis de uma vez fica com alguns, bem espalhados.
      const kept = ink === "drums" ? here.filter(({ ring }, at) => here.findIndex((one) => drumAt(one.ring) === drumAt(ring)) === at) : here;
      const some = kept.length <= MOST[ink] ? kept : Array.from({ length: MOST[ink] }, (_, at) => kept[MOST[ink] === 1 ? 0 : Math.round((at * (kept.length - 1)) / (MOST[ink] - 1))]);
      some.forEach(({ ring, loud }, at) => {
        let long = 1;
        while (long < 8 && on(step + long, ring)) long++;
        const note = ink === "piano" || ink === "bass" ? TUNES[ink][ring] : ink === "chords" ? Math.min(CHORDS.length - 1, ring >> 1) : DRUMS.indexOf(drumAt(ring));
        notes.push({ step, ink, note, ring, loud: loud / Math.sqrt(ink === "piano" ? some.length : 1), long: Math.max(ink === "chords" ? 2 : 1.5, long), late: ink === "drums" ? 0 : at * STRUM });
      });
    }
  }
  return notes.sort((a, b) => a.step - b.step);
}

const TAU = Math.PI * 2;
const ring = (far: number, from = 0, to = 1, wave = 0, waves = 0): Dot[] =>
  Array.from({ length: Math.ceil((to - from) * 96) + 1 }, (_, at) => {
    const turn = from + (at / Math.ceil((to - from) * 96)) * (to - from);
    return { turn, far: far + Math.sin(turn * TAU * waves) * wave };
  });
const dot = (step: number, far: number): Dot[] => [{ turn: step / STEPS, far }];
const petal = (middle: number, wide: number, low: number, high: number): Dot[] =>
  Array.from({ length: 25 }, (_, at) => {
    const part = at / 24;
    return { turn: middle + Math.sin(part * TAU) * wide * 0.5, far: low + (high - low) * Math.sin(part * Math.PI) };
  });

/** Discos já desenhados: cada um parece uma coisa e toca outra. */
export const SLEEVES: readonly Stroke[][] = [
  // Um sol.
  [
    { ink: "drums", dots: ring(0.06) },
    { ink: "bass", dots: ring(0.3, 0, 1, 0.1, 4) },
    ...Array.from({ length: 8 }, (_, at): Stroke => ({ ink: "piano", dots: [{ turn: at / 8 + 0.02, far: 0.56 }, { turn: at / 8 + 0.05, far: at % 2 ? 0.78 : 0.94 }] })),
    { ink: "chords", dots: ring(0.48, 0.08, 0.42) },
    { ink: "chords", dots: ring(0.22, 0.58, 0.92) },
    ...[2, 6, 10, 14, 18, 22, 26, 30].map((step): Stroke => ({ ink: "drums", dots: dot(step, 0.95) })),
  ],
  // Uma flor.
  [
    ...Array.from({ length: 6 }, (_, at): Stroke => ({ ink: at % 2 ? "piano" : "chords", dots: petal(at / 6, 0.13, 0.2, at % 2 ? 0.96 : 0.8) })),
    { ink: "drums", dots: ring(0.05) },
    { ink: "bass", dots: ring(0.12, 0, 1, 0.07, 6) },
    ...[4, 12, 20, 28].map((step): Stroke => ({ ink: "drums", dots: dot(step, 0.4) })),
    { ink: "drums", dots: ring(0.71) },
  ],
  // Um peixe atrás do outro.
  [
    { ink: "piano", dots: ring(0.62, 0.02, 0.44, 0.2, 2) },
    { ink: "piano", dots: ring(0.62, 0.02, 0.44, -0.2, 2) },
    { ink: "chords", dots: ring(0.34, 0.5, 0.95, 0.14, 2) },
    { ink: "chords", dots: ring(0.34, 0.5, 0.95, -0.14, 2) },
    { ink: "bass", dots: ring(0.14, 0, 1, 0.1, 8) },
    { ink: "drums", dots: ring(0.03) },
    ...[3, 7, 12, 15, 19, 23, 28, 31].map((step, at): Stroke => ({ ink: "drums", dots: dot(step, at % 4 === 2 ? 0.42 : 0.8) })),
    { ink: "piano", dots: dot(10, 0.64) },
  ],
  // Um caracol, do selo até a borda.
  [
    { ink: "piano", dots: Array.from({ length: 200 }, (_, at) => ({ turn: (at / 199) * 2.6, far: 0.12 + (at / 199) * 0.84 })) },
    { ink: "drums", dots: ring(0.04) },
    { ink: "drums", dots: ring(0.9, 0.5, 0.98) },
    { ink: "bass", dots: ring(0.2, 0.06, 0.5) },
    { ink: "bass", dots: ring(0.36, 0.56, 0.98) },
    { ink: "chords", dots: dot(3, 0.6) },
    { ink: "chords", dots: dot(19, 0.35) },
    ...[4, 12, 20, 28].map((step): Stroke => ({ ink: "drums", dots: dot(step, 0.4) })),
  ],
];
