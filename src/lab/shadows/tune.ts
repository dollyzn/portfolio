import { createDesk } from "../audio/desk";
import { breeze, hissOf, type Out } from "../audio/speaker";
import type { Beast } from "./hands";
import type { Scene } from "./mood";
import type { Cue } from "./tales";

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);
/** Cada cenário tem o seu andamento e uma volta de quatro acordes: a raiz no baixo e as notas de cima. */
const SONG: Record<Scene, { bpm: number; chords: readonly (readonly [root: number, ...upper: number[]])[]; scale: readonly number[] }> = {
  forest: { bpm: 74, chords: [[50, 62, 65, 69], [43, 62, 67, 71], [50, 62, 65, 72], [48, 60, 64, 67]], scale: [62, 64, 65, 67, 69, 71, 72, 74] },
  sea: { bpm: 62, chords: [[53, 60, 64, 69], [43, 59, 62, 67], [45, 60, 64, 67], [52, 59, 64, 67]], scale: [60, 62, 64, 65, 67, 69, 71, 72] },
  roofs: { bpm: 68, chords: [[45, 60, 64, 67], [41, 57, 60, 64], [48, 59, 64, 67], [40, 59, 62, 64]], scale: [57, 59, 60, 62, 64, 67, 69, 71] },
};

type Say = { wave?: OscillatorType; /** Sopro: quanto de ar entra junto. */ air?: number; attack?: number; long?: number; cut?: number; bend?: number; sway?: number; wet?: number; pan?: number };

/**
 * A música e as vozes do teatro. Tudo é feito na hora, por contas. Ela começa com quase nada e
 * ganha um instrumento para cada tipo de bicho em cena.
 */
export function createTune() {
  const desk = createDesk({ volume: 1.3, limitAt: -14, room: 2.1, wet: 0.5 });
  let beds: { room: ReturnType<typeof breeze>; rain: ReturnType<typeof breeze>; sea: ReturnType<typeof breeze>; mix: GainNode } | null = null;
  let scene: Scene = "forest";
  let crew = new Set<Beast>();
  let feast = false;
  let spark = 1;
  let quiet = true;
  let weather = { rain: 0, tide: 0 };

  const note = (pitch: number, loud: number, at: number, { wave = "sine", air = 0, attack = 0.006, long = 0.5, cut = 6000, bend = 0, sway = 0, wet = 0.5, pan = 0 }: Say = {}, music = true) => {
    const now = desk.now;
    if (!now) return;
    const { audio, room } = now;
    const start = Math.max(at, audio.currentTime + 0.004);
    const tone = audio.createOscillator();
    tone.type = wave;
    tone.frequency.setValueAtTime(hertz(pitch + bend), start);
    if (bend) tone.frequency.exponentialRampToValueAtTime(hertz(pitch), start + Math.min(0.14, long * 0.4));
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cut;
    filter.Q.value = 0.5;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(loud, start + attack);
    gain.gain.setTargetAtTime(0, start + attack + long * 0.25, long * 0.34);
    const end = start + attack + long * 2.1;
    if (sway) {
      const slow = audio.createOscillator();
      const wide = audio.createGain();
      slow.frequency.value = 4.6;
      wide.gain.value = hertz(pitch) * sway;
      slow.connect(wide).connect(tone.frequency);
      slow.start(start + 0.12);
      slow.stop(end);
    }
    const seat = audio.createStereoPanner();
    seat.pan.value = pan;
    const send = audio.createGain();
    send.gain.value = wet;
    tone.connect(filter).connect(gain).connect(seat);
    seat.connect(music && beds ? beds.mix : now.out);
    seat.connect(send).connect(room);
    tone.start(start);
    tone.stop(end);
    tone.onended = () => (seat.disconnect(), send.disconnect());
    if (air) puff(loud * air, hertz(pitch) * 2, long * 0.8, start, 1.4, attack);
  };
  /** Um chiado curto com filtro: folha, água, madeira, sopro. */
  function puff(loud: number, pitch: number, long: number, at = 0, q = 1, attack = 0.002, to = pitch) {
    const now = desk.now;
    if (!now) return;
    const { audio, room, out } = now;
    const start = Math.max(at, audio.currentTime + 0.003);
    const source = audio.createBufferSource();
    source.buffer = hissOf(audio);
    source.loop = true;
    const band = audio.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = q;
    band.frequency.setValueAtTime(pitch, start);
    if (to !== pitch) band.frequency.exponentialRampToValueAtTime(to, start + long);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(loud, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + long);
    const send = audio.createGain();
    send.gain.value = 0.3;
    source.connect(band).connect(gain).connect(out);
    gain.connect(send).connect(room);
    source.start(start, Math.random() * 1.6);
    source.stop(start + attack + long + 0.02);
    source.onended = () => (gain.disconnect(), send.disconnect());
  }
  /** Uma garganta: serra ou onda redonda que passa por duas caixas de ressonância. */
  const throat = (path: readonly (readonly [time: number, hertz: number])[], loud: number, mouths: readonly (readonly [hertz: number, q: number, part: number])[], wave: OscillatorType = "sawtooth", wet = 0.35) => {
    const now = desk.now;
    if (!now) return;
    const { audio, out, room } = now;
    const start = audio.currentTime + 0.01;
    const long = path[path.length - 1][0];
    const tone = audio.createOscillator();
    tone.type = wave;
    tone.frequency.setValueAtTime(path[0][1], start);
    for (const [time, value] of path.slice(1)) tone.frequency.linearRampToValueAtTime(value, start + time);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(loud, start + Math.min(0.08, long * 0.2));
    gain.gain.setValueAtTime(loud, start + long * 0.55);
    gain.gain.linearRampToValueAtTime(0, start + long);
    for (const [pitch, q, part] of mouths) {
      const band = audio.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = pitch;
      band.Q.value = q;
      const share = audio.createGain();
      share.gain.value = part;
      tone.connect(band).connect(share).connect(gain);
    }
    const send = audio.createGain();
    send.gain.value = wet;
    gain.connect(out);
    gain.connect(send).connect(room);
    tone.start(start);
    tone.stop(start + long + 0.02);
    tone.onended = () => (gain.disconnect(), send.disconnect());
  };

  /** O que cada bicho toca em um compasso. `bar` conta de zero; são quatro acordes que voltam. */
  const PARTS: Record<Beast, (step: number, bar: number, at: number, loud: number) => void> = {
    rabbit(step, bar, at, loud) {
      const { chords } = SONG[scene];
      const line = [0, -1, 2, -1, 1, -1, 3, 2][step / 2];
      if (step % 2 || line === undefined || line < 0) return;
      const [, ...upper] = chords[bar % 4];
      note(upper[line % upper.length] + (line === 3 ? 12 : 0), 0.085 * loud, at, { wave: "triangle", long: 0.16, cut: 3200, pan: -0.35 });
    },
    bird(step, bar, at, loud) {
      const { scale } = SONG[scene];
      const line = bar % 4 === 1 ? { 4: 7, 6: 6, 7: 7, 10: 4 } : bar % 4 === 3 ? { 2: 4, 5: 5, 6: 7, 12: 6 } : {};
      const which = (line as Record<number, number>)[step];
      if (which !== undefined) note(scale[which] + 12, 0.05 * loud, at, { air: 0.25, attack: 0.03, long: 0.34, sway: 0.006, bend: -0.6, pan: 0.4, wet: 0.9 });
    },
    ox(step, bar, at, loud) {
      const [root] = SONG[scene].chords[bar % 4];
      if (step === 0 || step === 10) note(root - 12, 0.2 * loud, at, { wave: "triangle", long: step ? 0.4 : 0.8, cut: 420, attack: 0.012, wet: 0.15 });
      if (step === 6 && bar % 2) note(root - 5, 0.13 * loud, at, { wave: "triangle", long: 0.3, cut: 420, attack: 0.012, wet: 0.15 });
    },
    dog(step, bar, at, loud) {
      const { scale } = SONG[scene];
      const line = ({ 0: 4, 3: 4, 4: 5, 6: 7, 8: 5, 11: 4, 14: 2 } as Record<number, number>)[step];
      if (bar % 2 || line === undefined) return;
      note(scale[line], 0.042 * loud, at, { wave: "square", attack: 0.018, long: 0.2, cut: 1100, pan: 0.2 });
    },
    giraffe(step, bar, at, loud) {
      if (step !== 0) return;
      const [, one, , top] = SONG[scene].chords[bar % 4];
      note(bar % 2 ? top - 12 : one - 12, 0.06 * loud, at, { wave: "sawtooth", attack: 0.5, long: 1.7, cut: 760, sway: 0.004, pan: -0.15, wet: 0.8 });
    },
    turtle(step, bar, at, loud) {
      const [root, one, two] = SONG[scene].chords[bar % 4];
      const pitch = ({ 0: root, 8: one - 12, 12: two - 12 } as Record<number, number>)[step];
      if (pitch === undefined) return;
      note(pitch, 0.12 * loud, at, { long: 0.5, cut: 1600, pan: -0.25 });
      note(pitch + 24, 0.022 * loud, at, { long: 0.09, pan: -0.25 });
    },
    owl(step, bar, at, loud) {
      const { scale } = SONG[scene];
      const line = bar % 4 === 2 ? ({ 4: 0, 7: 0, 8: 2 } as Record<number, number>)[step] : undefined;
      if (line !== undefined) note(scale[line], 0.075 * loud, at, { attack: 0.05, long: step === 8 ? 0.75 : 0.18, air: 0.12, sway: 0.004, wet: 1, pan: 0.1 });
    },
    crab(step, _, at, loud) {
      const hit = ({ 2: 1, 5: 0.6, 6: 0.5, 10: 1, 13: 0.5, 14: 0.8 } as Record<number, number>)[step];
      if (!hit) return;
      puff(0.16 * hit * loud, step % 4 === 2 ? 1900 : 2600, 0.03, at, 7);
      note(step % 4 === 2 ? 88 : 93, 0.02 * hit * loud, at, { long: 0.03, pan: 0.3 });
    },
    snail(step, bar, at, loud) {
      const { chords } = SONG[scene];
      if (step !== 0 && step !== 6 && step !== 12) return;
      const [, ...upper] = chords[bar % 4];
      const pitch = upper[(step / 6 + bar) % upper.length] + 24;
      note(pitch, 0.03 * loud, at, { long: 0.9, wet: 1, pan: 0.25 });
      note(pitch + 19, 0.008 * loud, at, { long: 0.3, wet: 1, pan: 0.25 });
    },
    whale(step, bar, at, loud) {
      if (step !== 0) return;
      const [root, one] = SONG[scene].chords[bar % 4];
      note(root - 12, 0.1 * loud, at, { attack: 0.9, long: 2.4, cut: 500, wet: 1 });
      if (bar % 4 === 0) note(one + 12, 0.035 * loud, at + 0.6, { attack: 0.5, long: 1.8, bend: -5, sway: 0.01, wet: 1 });
    },
  };
  const onStep = (count: number, at: number) => {
    const [step, bar] = [count % 16, Math.floor(count / 16)];
    const { chords } = SONG[scene];
    // Sem ninguém em cena, só duas notas longas dizem onde se está.
    if (step === 0 && bar % 2 === 0) {
      const [root, , two] = chords[bar % 4];
      note(root, 0.028, at, { attack: 0.8, long: 2.6, cut: 900, wet: 1, pan: -0.2 });
      note(two, 0.016, at + 0.4, { attack: 0.9, long: 2.4, cut: 1200, wet: 1, pan: 0.2 });
    }
    // Com muita gente, cada um toca mais baixo: a soma fica do mesmo tamanho.
    const loud = (feast ? 1.25 : 1) / Math.sqrt(Math.max(1, crew.size * 0.62));
    for (const beast of crew) PARTS[beast](step, bar, at, loud);
    if (feast) {
      if (step % 4 === 2) puff(0.05, 6400, 0.05, at, 1.5);
      if (step === 4 || step === 12) puff(0.07, 1500, 0.06, at, 2);
    }
  };
  const wake = (): Out => {
    const place = desk.wake();
    if (!beds) {
      const mix = place.audio.createGain();
      mix.gain.value = 0.9;
      mix.connect(place.out);
      beds = { room: breeze(place, "lowpass", 240, 0.5), rain: breeze(place, "bandpass", 3400, 0.35), sea: breeze(place, "lowpass", 620, 0.4), mix };
      beds.room.gain.gain.setTargetAtTime(0.02, place.audio.currentTime, 0.8);
      desk.run({ bpm: SONG[scene].bpm, swing: 0.08, onStep });
    }
    quiet = false;
    return place;
  };
  const soon = () => (desk.now?.audio.currentTime ?? 0) + 0.02;
  const glide = (from: number, steps: number, gap: number, loud: number, way = 1) => {
    const { scale } = SONG[scene];
    for (let at = 0; at < steps; at++) {
      const which = from + at * way;
      const pitch = scale[((which % 7) + 7) % 7] + Math.floor(which / 7) * 12 + 12;
      note(pitch, loud * (0.5 + (at / steps) * 0.5), soon() + at * gap, { wave: "triangle", long: 0.4, cut: 4200, wet: 0.9, pan: (at / steps) * 0.6 - 0.3 }, false);
    }
  };

  return {
    wake,
    desk,
    scene(next: Scene) {
      scene = next;
      if (desk.transport) desk.transport.bpm = SONG[next].bpm;
    },
    /** Quem está em cena agora: cada tipo de bicho é um instrumento. */
    cast(beasts: Iterable<Beast>) {
      crew = new Set(beasts);
    },
    feast(on: boolean) {
      feast = on;
      if (desk.transport) desk.transport.bpm = SONG[scene].bpm * (on ? 1.28 : 1);
    },
    weather(rain: number, tide: number) {
      if (!beds || !desk.now || (Math.abs(rain - weather.rain) < 0.01 && Math.abs(tide - weather.tide) < 0.01)) return;
      weather = { rain, tide };
      const at = desk.now.audio.currentTime;
      beds.rain.gain.gain.setTargetAtTime(rain * 0.05, at, 0.3);
      beds.sea.gain.gain.setTargetAtTime(tide * 0.085, at, 0.6);
    },
    /** O estalar da vela, e o mar que vai e volta. */
    burn(seconds: number, time: number) {
      if (quiet || !desk.now) return;
      spark -= seconds;
      if (spark <= 0) {
        spark = 0.25 + Math.random() * 1.8;
        puff(0.05 + Math.random() * 0.06, 2400 + Math.random() * 2600, 0.012 + Math.random() * 0.02, 0, 1);
      }
      if (beds && weather.tide > 0.05) beds.sea.filter.frequency.value = 480 + Math.sin(time * 0.75) * 240;
    },
    /** A mão começa a virar: um arrepio de harpa que sobe com ela. */
    melt: () => glide(0, 9, 0.055, 0.035),
    born(beast: Beast) {
      for (let step = 0; step < 16; step++) PARTS[beast](step, beast === "bird" ? 1 : beast === "owl" ? 2 : 0, soon() + step * 0.12, 1.7);
      this.voice(beast);
    },
    /** Uma sombra que floresce. */
    bloom: () => glide(4, 5, 0.09, 0.02),
    voice(beast: Beast, loud = 1) {
      const at = soon();
      const wide = 0.9 + Math.random() * 0.2;
      switch (beast) {
        case "rabbit":
          for (const late of [0, 0.11]) note(91 * wide, 0.03 * loud, at + late, { long: 0.045, bend: -5, cut: 5000 }, false);
          puff(0.05 * loud, 2600, 0.05, at + 0.2, 2);
          break;
        case "bird":
          for (const [late, pitch] of [[0, 98], [0.1, 101], [0.2, 96], [0.3, 101]]) note(pitch * (0.99 + Math.random() * 0.02), 0.04 * loud, at + late, { long: 0.05, bend: 4 }, false);
          break;
        case "ox":
          throat([[0, 92 * wide], [0.25, 122 * wide], [0.8, 116 * wide], [1.15, 84 * wide]], 0.3 * loud, [[280, 3, 1], [620, 4, 0.7], [1500, 6, 0.12]]);
          break;
        case "dog":
          for (const late of [0, 190]) setTimeout(() => (throat([[0, 420 * wide], [0.03, 520 * wide], [0.12, 210 * wide]], 0.26 * loud, [[520, 2.4, 1], [1150, 3, 0.6]]), puff(0.1 * loud, 900, 0.07, 0, 1)), late);
          break;
        case "giraffe":
          throat([[0, 88], [0.4, 104 * wide], [1.1, 92]], 0.2 * loud, [[190, 3, 1], [420, 4, 0.4]], "triangle");
          break;
        case "turtle":
          note(62, 0.07 * loud, at, { long: 0.24, attack: 0.05, bend: 4, air: 0.5, cut: 900 }, false);
          break;
        case "owl":
          for (const [late, long, pitch] of [[0, 0.13, 65], [0.34, 0.1, 64], [0.5, 0.5, 65]]) note(pitch, 0.11 * loud, at + late, { attack: 0.05, long, bend: -0.8, air: 0.06, wet: 0.9 }, false);
          break;
        case "crab":
          for (const late of [0, 0.08, 0.2]) puff(0.22 * loud, 2100 + Math.random() * 700, 0.022, at + late, 8);
          break;
        case "snail":
          for (const late of [0, 0.13]) note(81 + Math.random() * 5, 0.045 * loud, at + late, { long: 0.05, bend: -9 }, false);
          break;
        case "whale":
          note(57, 0.13 * loud, at, { attack: 0.35, long: 1.6, bend: -7, sway: 0.008, wet: 1.2 }, false);
          note(69, 0.07 * loud, at + 1.1, { attack: 0.3, long: 1.3, bend: 5, sway: 0.01, wet: 1.2 }, false);
          break;
        default:
      }
    },
    purr: () => puff(0.05, 240, 0.5, 0, 1.2, 0.1),
    step: (loud: number, heavy: boolean) => puff(0.035 * loud, heavy ? 190 : 620, 0.045, 0, 1.3),
    land: (loud: number) => (note(36, 0.12 * loud, soon(), { long: 0.1, bend: 7, wet: 0.1, cut: 500 }, false), puff(0.06 * loud, 500, 0.08)),
    chew: () => puff(0.05, 1500 + Math.random() * 900, 0.03, 0, 2),
    crumb: () => puff(0.04, 3800, 0.02, 0, 5),
    cue(one: Cue) {
      const at = soon();
      switch (one) {
        case "peep":
          for (const late of [0, 0.14]) note(99, 0.035, at + late, { long: 0.06, bend: 3 }, false);
          break;
        case "glad":
          for (const [late, pitch] of [[0, 96], [0.09, 100], [0.18, 103]]) note(pitch, 0.03, at + late, { long: 0.06, bend: -2 }, false);
          break;
        case "mew":
          throat([[0, 560], [0.12, 820], [0.38, 610]], 0.13, [[900, 4, 1], [1900, 5, 0.5]]);
          break;
        case "thunder":
          puff(0.34, 95, 2.4, 0, 0.5, 0.25, 50);
          break;
        case "clear":
          glide(7, 8, 0.11, 0.028);
          break;
        case "lift":
          glide(2, 6, 0.05, 0.03);
          break;
        case "rise":
          glide(0, 15, 0.13, 0.03);
          break;
        case "fall":
          glide(14, 12, 0.07, 0.03, -1);
          break;
        case "crack":
          puff(0.22, 3200, 0.03, 0, 3);
          puff(0.12, 1500, 0.05, at + 0.03, 3);
          break;
        case "bump":
          note(41, 0.16, at, { long: 0.1, bend: 5, cut: 600, wet: 0.2 }, false);
          break;
        case "roll":
          puff(0.15, 170, 1.9, 0, 0.8, 0.3);
          break;
        case "beacon":
          for (const pitch of [45, 52]) note(pitch, 0.07, at, { wave: "sawtooth", attack: 0.3, long: 1.3, cut: 520, wet: 1 }, false);
          break;
        case "splash":
          puff(0.2, 900, 0.9, 0, 0.5, 0.05, 380);
          break;
        case "window": {
          const { scale } = SONG[scene];
          note(scale[Math.floor(Math.random() * 7)] + 24, 0.028, at, { long: 0.7, wet: 1 }, false);
          break;
        }
        case "deep":
          this.voice("whale");
          break;
        case "home": {
          const [root, ...upper] = SONG[scene].chords[0];
          [root, ...upper, upper[0] + 12].forEach((pitch, which) => note(pitch, 0.06, at + which * 0.07, { long: 1.6, wet: 1, wave: "triangle", cut: 2400 }, false));
          break;
        }
        default:
      }
    },
    /** O sopro que apaga. */
    snuff() {
      puff(0.5, 700, 0.5, 0, 0.6);
      quiet = true;
      crew = new Set();
      feast = false;
    },
    stop: () => desk.stop(),
  };
}
export type Tune = ReturnType<typeof createTune>;
