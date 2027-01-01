/** Um house francês em mi menor: baixo que anda, acorde cortado e espaço no meio para a voz. */
export const BPM = 118;
export const SWING = 0.14;
export const LOOP = 64;
/** Um acorde por compasso. */
export const CHORDS = [
  { root: 40, name: "em" },
  { root: 43, name: "g" },
  { root: 45, name: "a" },
  { root: 36, name: "c" },
] as const;
export const VOICINGS = { em: [59, 62, 64, 67], g: [59, 62, 66, 67], a: [57, 61, 64, 67], c: [59, 60, 64, 67] } as const;
export type Note = { sound: string; loud: number; /** Semitons acima da fundamental. */ up?: number };

/** O baixo fala, cala e responde em cima. */
const WALK: Record<number, readonly [up: number, loud: number]> = { 0: [0, 0.9], 3: [0, 0.6], 6: [12, 0.7], 7: [0, 0.5], 10: [7, 0.75], 11: [10, 0.55], 14: [12, 0.7] };
const CUTS = [2, 5, 8, 13] as const;

/** O que soa no passo. `bars` é há quantos compassos a música começou: as partes entram uma a uma. */
export function notesAt(step: number, bars: number): Note[] {
  const spot = step % LOOP;
  const bar = spot % 16;
  const out: Note[] = [];
  const add = (sound: string, loud: number, up?: number) => void out.push({ sound, loud, up });
  if (bar % 4 === 0) add("kick", 0.95);
  if (bars >= 1 && (bar === 4 || bar === 12)) add("clap", 0.6);
  if (bars >= 1 && WALK[bar]) add("bass", WALK[bar][1], WALK[bar][0]);
  if (bars >= 2 && bar % 4 === 2) add(spot === 62 ? "open" : "hat", 0.55);
  if (bars >= 2 && bar % 2 === 1) add("hat", 0.16);
  if (bars >= 3 && CUTS.includes(bar as (typeof CUTS)[number])) add(CHORDS[spot >> 4].name, bar === 2 || bar === 13 ? 0.6 : 0.42);
  return out;
}

/** A próxima semicolcheia a partir de uma hora. Quem errou por um triz entra já. */
export function snapTo(now: number, at: (step: number) => number, near: number, late = 0.035) {
  let step = Math.floor(near);
  while (at(step) < now - late) step++;
  return Math.max(now, at(step));
}
