import { mod } from "../audio/key.ts";
import { dice, type Place } from "./route.ts";

/** O que a pessoa mexe, sempre de 0 a 1. */
export type Ride = { speed: number; rain: number; open: number };
export type Chord = { root: number; notes: readonly number[] };
export type Note = { step: number; note: number; long: number; force: number };
export type Tune = { tonic: number; chords: readonly Chord[]; bass: readonly (readonly [step: number, up: number, long: number])[]; comp: readonly (readonly [step: number, long: number, force: number])[]; leads: readonly (readonly Note[])[]; drops: readonly number[] };

export const PACE = { slow: 110, fast: 126 };
export const bpmOf = (speed: number) => Math.round(PACE.slow + (PACE.fast - PACE.slow) * speed);

/** Graus menores com nonas, à moda do deep house: semitons acima da tônica e as notas do acorde. */
const KINDS = {
  i: [0, [0, 3, 7, 10, 14]],
  III: [3, [0, 4, 7, 11, 14]],
  iv: [5, [0, 3, 7, 10, 14]],
  // Com a quarta no lugar da nona, que sairia do tom.
  v: [7, [0, 3, 5, 7, 10]],
  VI: [8, [0, 4, 7, 11, 14]],
  VII: [10, [0, 4, 7, 9, 14]],
} as const;
/** Voltas de quatro compassos. Todas querem recomeçar. */
const ROUNDS: readonly (readonly (keyof typeof KINDS)[])[] = [
  ["i", "i", "VI", "v"],
  ["i", "iv", "VI", "VII"],
  ["VI", "VII", "i", "i"],
  ["i", "III", "iv", "iv"],
  ["iv", "v", "i", "III"],
  ["VI", "i", "iv", "v"],
];
const BASSES: readonly Tune["bass"][] = [
  [[2, 0, 1.7], [6, 0, 1.7], [10, 0, 1.7], [14, 0, 1.2], [15, 7, 0.9]],
  [[0, 0, 2.2], [3, 0, 0.9], [6, 12, 1.2], [10, 0, 2], [13, 10, 0.9]],
  [[0, 0, 4.5], [6, 7, 1.2], [8, 0, 3], [11, 12, 1], [14, 10, 1.6]],
  [[3, 0, 1.3], [6, 0, 1.3], [7, 12, 0.8], [11, 0, 1.3], [14, 7, 1.3]],
];
const COMPS: readonly Tune["comp"][] = [
  [[2, 1.5, 0.9], [7, 1.3, 0.7], [10, 1.5, 0.95], [15, 1, 0.6]],
  [[3, 2.2, 1], [6, 1.4, 0.75], [11, 2.2, 0.9]],
  [[0, 1.4, 0.8], [3, 1.4, 1], [10, 1.4, 0.9], [13, 1.6, 0.7]],
];

/** Abre o acorde perto do anterior, entre o lá de baixo e o mi de cima. */
function voice(root: number, tones: readonly number[], middle: number) {
  const notes = tones.map((tone) => {
    let note = 48 + mod(root + tone);
    while (note < middle - 6.5) note += 12;
    return note;
  });
  return [...new Set(notes)].sort((a, b) => a - b);
}

/** A música de uma viagem. Nada é sorteado depois: o que muda é quem está tocando. */
export function tuneOf(seed: number): Tune {
  const random = dice(seed * 3 + 11);
  const pick = <T,>(all: readonly T[]) => all[Math.floor(random() * all.length)];
  const tonic = pick([0, 2, 4, 5, 7, 9]);
  const round = pick(ROUNDS);
  let middle = 61;
  const chords = round.map((name): Chord => {
    const [up, tones] = KINDS[name];
    const root = mod(tonic + up);
    // A fundamental é do baixo: a mão fica com o resto.
    const notes = voice(root, tones.slice(1), middle);
    middle = notes.reduce((sum, note) => sum + note, 0) / notes.length;
    return { root, notes };
  });
  const five = [0, 3, 5, 7, 10];
  /** Frases de dois compassos: poucas notas, sempre com espaço depois. */
  const leads = Array.from({ length: 4 }, () => {
    const spots = [0, 3, 6, 8, 11, 14, 16, 19, 22].filter((_, at) => random() < (at < 5 ? 0.62 : 0.34));
    let degree = Math.floor(random() * 5) + 3;
    return (spots.length > 1 ? spots : [0, 6, 11]).map((step, at, all): Note => {
      degree = Math.max(2, Math.min(11, degree + Math.round((random() - 0.5) * 4.4)));
      const note = 60 + tonic + five[degree % 5] + Math.floor(degree / 5) * 12 - (tonic > 6 ? 12 : 0);
      return { step, note, long: Math.min(6, (all[at + 1] ?? step + 6) - step), force: 0.45 + random() * 0.35 };
    });
  });
  return { tonic, chords, bass: pick(BASSES), comp: pick(COMPS), leads, drops: five.map((up) => 72 + mod(tonic + up)) };
}

/** Quanto cada um toca, de 0 a 1. */
export type Mix = { rails: number; kick: number; hat: number; open: number; clap: number; bass: number; comp: number; pad: number; lead: number; drops: number; /** Dentro do túnel tudo soa em um tubo. */ tube: number; /** Semicolcheias: só com o trem correndo. */ fast: boolean; /** Devagar, o bumbo anda pela metade. */ half: boolean };
/** O compasso em que cada um entra pela primeira vez. Os trilhos já estavam lá. */
export const ENTERS = { kick: 2, hat: 4, bass: 6, pad: 8, comp: 8, clap: 16, lead: 20 } as const;

const FULL = { kick: 1, hat: 1, open: 0.7, clap: 1, bass: 1, comp: 1, pad: 0.5, lead: 0.6 };
/** A banda de cada lugar. O que não está escrito vem inteiro. */
const BANDS: Record<Place, Partial<typeof FULL>> = {
  fields: { clap: 0.5, open: 0.4, lead: 0.5 },
  forest: { clap: 0, open: 0.2, comp: 0.6, pad: 0.9, lead: 0.9 },
  village: { lead: 0, open: 0.5 },
  city: { lead: 0.4 },
  coast: { clap: 0.6, pad: 1, comp: 0.5, lead: 1 },
  river: { kick: 0, clap: 0, bass: 0.5, comp: 0.4, pad: 1, hat: 0.6, open: 0, lead: 0 },
  station: { kick: 0.55, clap: 0, bass: 0.7, hat: 0.5, open: 0, lead: 0, pad: 0.8 },
  tunnel: { kick: 0, hat: 0.25, open: 0, clap: 0, bass: 0, comp: 0.35, pad: 1, lead: 0 },
  works: { lead: 0, pad: 0.3, comp: 0.7 },
};

export function mixAt(bar: number, place: Place, { speed, rain }: Ride): Mix {
  const band = { ...FULL, ...BANDS[place] };
  const come = (enters: number) => Math.min(1, Math.max(0, (bar - enters + 1) / 2));
  const half = speed < 0.16;
  return {
    // No começo só há trilhos; depois eles viram a percussão da banda.
    rails: place === "tunnel" || place === "river" ? 1 : 0.62 + 0.38 * Math.max(0, 1 - bar / 10),
    kick: band.kick * come(ENTERS.kick),
    hat: band.hat * come(ENTERS.hat) * (half ? 0.5 : 1),
    open: band.open * come(ENTERS.clap) * (speed > 0.3 ? 1 : 0.4),
    clap: half ? 0 : band.clap * come(ENTERS.clap),
    bass: band.bass * come(ENTERS.bass),
    comp: band.comp * come(ENTERS.comp),
    // No túnel o tapete entra mesmo antes da hora: é ele que segura a pausa.
    pad: band.pad * Math.max(come(ENTERS.pad), place === "tunnel" ? 1 : 0),
    lead: band.lead * come(ENTERS.lead),
    drops: rain > 0.08 ? 0.25 + rain * 0.75 : 0,
    tube: place === "tunnel" ? 1 : 0,
    fast: speed > 0.62,
    half,
  };
}

/** A janela é o filtro da música: fechada, só o grave passa. */
export const filterOf = (open: number, tube = 0) => 620 * 29 ** (0.12 + 0.88 * open) * (tube ? 0.5 : 1);
/** O balanço dos trilhos em um compasso: dois pares de rodas, e o eco deles. */
export const RAILS: readonly (readonly [step: number, force: number, high: boolean])[] = [[0, 1, false], [1.5, 0.66, true], [6, 0.34, false], [8, 0.92, false], [9.5, 0.6, true], [14, 0.3, true]];
