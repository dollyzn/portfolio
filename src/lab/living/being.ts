import { dice, LIPS, type Lips } from "./voice.ts";

/** Jeitos de ser: o quanto o olho abre, a sobrancelha, a boca parada e o tamanho de cada peça. */
export const NATURES = [
  { name: "curious", lid: 1, low: 0, brow: 0.16, tilt: 0.06, smile: 0.5, eye: 1, gap: 1, mouth: 0.9, iris: 0 },
  { name: "grumpy", lid: 0.62, low: 0.16, brow: -0.1, tilt: -0.34, smile: -0.45, eye: 0.92, gap: 0.94, mouth: 1.05, iris: 1 },
  { name: "sleepy", lid: 0.42, low: 0.06, brow: 0.2, tilt: 0.2, smile: 0.12, eye: 1.04, gap: 1.06, mouth: 0.74, iris: 2 },
  { name: "sweet", lid: 0.94, low: 0.26, brow: 0.22, tilt: 0.14, smile: 0.95, eye: 0.96, gap: 1.02, mouth: 1.15, iris: 3 },
  { name: "startled", lid: 1.12, low: -0.1, brow: 0.36, tilt: 0.1, smile: -0.05, eye: 1.16, gap: 1.12, mouth: 0.56, iris: 4 },
] as const;

type Spring = { at: number; by: number };
/** Uma mola: `stiff` é a pressa, e `calm` é o quanto ela não balança. */
function pull(spring: Spring, goal: number, dt: number, stiff: number, calm = 1) {
  const steps = Math.max(1, Math.ceil((dt * stiff) / 0.4));
  for (let step = 0; step < steps; step++) {
    spring.by += ((goal - spring.at) * stiff * stiff - spring.by * 2 * calm * stiff) * (dt / steps);
    spring.at += spring.by * (dt / steps);
  }
  return spring.at;
}
const spring = (at = 0): Spring => ({ at, by: 0 });

/** O que existe em volta dele, na medida do próprio rosto. */
export type Around = {
  /** O dedo ou o mouse, quando há um por perto. */
  finger: [number, number] | null;
  /** Quem está falando agora, ou os vizinhos. */
  speaker: [number, number] | null;
  mates: [number, number][];
  /** A pessoa está falando no microfone, e com que força. */
  hearing: number | null;
  /** O quanto ele andou na tela, em rostos por segundo. */
  speed: [number, number];
  still: boolean;
};

export type Being = ReturnType<typeof createBeing>;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
/** Para que lado olhar para ver um ponto. De longe, o olho vai até o canto, e não além. */
const toward = ([x, y]: [number, number]): [number, number] => {
  const far = Math.hypot(x, y);
  return [x / (far + 0.9), y / (far + 0.9)];
};

export function createBeing(seed: number, nature = Math.floor(dice(seed)() * NATURES.length)) {
  const next = dice(seed + 17);
  const gaze = [spring(), spring()];
  const [lid, brow, squash, jaw, wide, smile, lean] = [spring(0), spring(0), spring(0.7), spring(0), spring(0.5), spring(0), spring(0)];
  let kind = nature;
  let age = 0;
  let blink = 1.4 + next();
  let shut = 0;
  let look: { at: [number, number]; until: number; mate?: number } = { at: [0, 0], until: 1.6 };
  let shaken = 0;
  let dizzy = 0;
  let bored = 0;
  let tickled = 0;
  let speech: { lips: Lips; from: number } | null = null;
  return {
    get nature() {
      return NATURES[kind];
    },
    /** As peças, na medida do rosto: cada uma pode ser arrastada. */
    parts: { left: [-0.5, -0.1], right: [0.5, -0.1], mouth: [0, 0.72] } as Record<"left" | "right" | "mouth", [number, number]>,
    /** O que se desenha neste quadro. */
    face: { lid: 0, low: 0, brow: 0, tilt: 0, open: 0, wide: 0.5, smile: 0, gaze: [0, 0] as [number, number], dizzy: 0, grow: 0, squash: 0, lean: 0, wonder: 0 },
    get talking() {
      return speech !== null;
    },
    get dizzy() {
      return dizzy > 0;
    },
    get bored() {
      return bored;
    },
    change(to?: number) {
      kind = to ?? (kind + 1) % NATURES.length;
      shut = 0.12;
      squash.by += 2.4;
    },
    /** `wait` é quanto falta para o som sair, em segundos. */
    say(lips: Lips, wait = 0) {
      speech = { lips, from: age + wait };
      bored = 0;
    },
    hush() {
      speech = null;
    },
    poke() {
      tickled = 0.7;
      squash.by -= 4.5;
      bored = 0;
    },
    step(dt: number, around: Around) {
      age += dt;
      bored += dt;
      const own = NATURES[kind];
      const { still } = around;
      const fast = Math.hypot(...around.speed);
      // Sacudir deixa tonto. Andar devagar com a câmera, não.
      shaken = Math.max(0, shaken + (Math.max(0, fast - 5) * 0.09 - 0.55) * dt);
      if (shaken > 1 && dizzy <= 0) [dizzy, shaken] = [still ? 1.2 : 2.6, 0];
      dizzy = Math.max(0, dizzy - dt);
      tickled = Math.max(0, tickled - dt);

      if (age > look.until || (look.mate !== undefined && !around.mates[look.mate])) {
        const luck = next();
        const rest = 0.7 + next() * 2.2;
        if (around.mates.length && luck < 0.32) look = { at: [0, 0], until: age + rest, mate: Math.floor(next() * around.mates.length) };
        else if (luck < 0.62) look = { at: [0, 0], until: age + rest };
        else look = { at: [(next() * 2 - 1) * 0.85, (next() * 2 - 1) * 0.55], until: age + rest * 0.6 };
        // Quem muda o olhar de lugar costuma piscar no caminho.
        if (next() < 0.3) blink = 0;
      }
      let goal = look.mate === undefined ? look.at : toward(around.mates[look.mate]);
      if (around.hearing !== null) goal = [0, 0];
      else if (around.speaker) goal = toward(around.speaker);
      else if (around.finger && !speech) goal = toward(around.finger);
      // O olhar fica para trás quando o objeto anda na tela, e depois alcança.
      const drag = (by: number) => clamp(-by * 0.07, -0.5, 0.5);
      const x = pull(gaze[0], clamp(goal[0] + drag(around.speed[0]), -1, 1), dt, 26, 0.9);
      const y = pull(gaze[1], clamp(goal[1] + drag(around.speed[1]), -1, 1), dt, 26, 0.9);

      blink -= dt;
      if (blink <= 0) {
        shut = 0.13;
        blink = next() < 0.16 ? 0.24 : 1.8 + next() * 3.6;
      }
      shut = Math.max(0, shut - dt);
      const yawning = bored > 24 && bored < 25.4;
      const drowsy = clamp((bored - 18) / 8, 0, 0.55);
      const wonder = around.hearing !== null ? 1 : 0;
      const woken = clamp((age - 0.12) / 0.16, 0, 1);
      const wideOpen = own.lid + wonder * 0.14 + (fast > 4 ? 0.1 : 0) - drowsy - (tickled > 0 ? 0.5 : 0);
      const eyelid = pull(lid, shut > 0 || !woken || yawning ? 0 : clamp(wideOpen, 0.12, 1.2), dt, shut > 0 ? 60 : 34);

      let [opened, spread, curve]: number[] = [0, 0.5, own.smile];
      if (speech) {
        const at = (age - speech.from) * LIPS;
        const size = speech.lips.open.length;
        if (at >= size) speech = null;
        else if (at >= 0) {
          const [left, part] = [Math.floor(at), at % 1];
          const read = (line: Float32Array) => line[left] + ((line[left + 1] ?? 0) - line[left]) * part;
          [opened, spread] = [read(speech.lips.open), read(speech.lips.wide)];
          bored = 0;
        }
      } else if (around.hearing !== null) opened = around.hearing * 0.85;
      else if (yawning) opened = 1;
      if (tickled > 0) curve = 1;
      if (dizzy > 0) curve = -0.3;
      const mouth = pull(jaw, opened, dt, 55);
      const breath = still ? 0 : Math.sin(age * 1.9 + seed) * 0.018;
      const face = this.face;
      face.lid = clamp(eyelid, 0, 1.25);
      face.low = own.low + (tickled > 0 ? 0.3 : 0);
      face.brow = pull(brow, own.brow + wonder * 0.14 + mouth * 0.06 + (speech ? 0.05 * Math.sin(age * 5) : 0), dt, 16);
      face.tilt = own.tilt * (tickled > 0 ? 0.2 : 1);
      face.open = clamp(mouth, 0, 1.1);
      face.wide = clamp(pull(wide, spread, dt, 30), 0, 1);
      face.smile = pull(smile, curve, dt, 12);
      face.gaze = [x, y];
      face.dizzy = clamp(dizzy * 2, 0, 1);
      // Nasce crescendo de dentro do objeto, com um salto.
      face.grow = still ? 1 : clamp(1 - Math.exp(-age * 9) * Math.cos(age * 14), 0, 1.25);
      face.squash = (still ? 0 : pull(squash, 0, dt, 17, 0.28) * 0.1) + breath + mouth * (still ? 0.02 : 0.05);
      face.lean = still ? 0 : pull(lean, clamp(-around.speed[0] * 0.02, -0.2, 0.2) + (speech ? Math.sin(age * 4.2 + seed) * 0.035 : 0) + (dizzy > 0 ? Math.sin(age * 5) * 0.09 : 0), dt, 11, 0.45);
      face.wonder = wonder;
    },
  };
}
