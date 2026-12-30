import type { Season } from "@/lib/season";
import type { WorldId } from "./progress";

export type Mix = { audio: AudioContext; music: AudioNode };
export type Track = WorldId | Season;
type Level = "menu" | "play" | "paused";

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);
const STEPS = 16;

/** Instrumentos: tudo passa por um filtro, que abafa a música na pausa, e por um eco. */
function createBand({ audio, music }: Mix) {
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 2400;
  const volume = audio.createGain();
  volume.gain.value = 0;
  filter.connect(volume).connect(music);

  // Sala grande: um segundo e meio de chiado que some.
  const length = Math.floor(audio.sampleRate * 2.4);
  const impulse = audio.createBuffer(2, length, audio.sampleRate);
  for (const channel of [0, 1]) {
    const samples = impulse.getChannelData(channel);
    for (let at = 0; at < length; at++) samples[at] = (Math.random() * 2 - 1) * (1 - at / length) ** 3;
  }
  const hall = audio.createConvolver();
  hall.buffer = impulse;
  const wet = audio.createGain();
  wet.gain.value = 0.5;
  hall.connect(wet).connect(filter);

  const hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const grains = hiss.getChannelData(0);
  for (let at = 0; at < grains.length; at++) grains[at] = Math.random() * 2 - 1;

  const voice = (at: number, attack: number, hold: number, release: number, loud: number, echo: number) => {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(loud, at + attack);
    gain.gain.setValueAtTime(loud, at + attack + hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
    gain.connect(filter);
    if (echo) {
      const send = audio.createGain();
      send.gain.value = echo;
      gain.connect(send).connect(hall);
    }
    return { gain, end: at + attack + hold + release + 0.05 };
  };
  const wave = (type: OscillatorType, frequency: number, at: number, end: number, to: AudioNode, detune = 0) => {
    const oscillator = audio.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.detune.value = detune;
    oscillator.connect(to);
    oscillator.start(at);
    oscillator.stop(end);
    return oscillator;
  };

  return {
    /** Acorde longo e macio. */
    pad(notes: number[], at: number, seconds: number, loud = 0.05, type: OscillatorType = "sawtooth") {
      const { gain, end } = voice(at, seconds * 0.3, seconds * 0.45, seconds * 0.5, loud, 0.5);
      const soft = audio.createBiquadFilter();
      soft.type = "lowpass";
      soft.frequency.setValueAtTime(420, at);
      soft.frequency.linearRampToValueAtTime(1150, at + seconds * 0.5);
      soft.frequency.linearRampToValueAtTime(420, end);
      soft.connect(gain);
      for (const note of notes) for (const detune of [-7, 7]) wave(type, hertz(note), at, end, soft, detune);
    },
    /** Nota curta, de corda ou de tecla. */
    pluck(note: number, at: number, loud = 0.08, release = 0.5, type: OscillatorType = "triangle", echo = 0.6) {
      const { gain, end } = voice(at, 0.005, 0, release, loud, echo);
      wave(type, hertz(note), at, end, gain);
    },
    /** Martelo de feltro: fundamental e um brilho que morre logo. */
    keys(note: number, at: number, loud = 0.12, release = 2.2) {
      const body = voice(at, 0.012, 0, release, loud, 0.7);
      wave("sine", hertz(note), at, body.end, body.gain);
      const shine = voice(at, 0.004, 0, release * 0.25, loud * 0.35, 0.3);
      wave("triangle", hertz(note + 12), at, shine.end, shine.gain);
    },
    /** Caixinha de música. */
    bell(note: number, at: number, loud = 0.09) {
      for (const [ratio, part, release] of [[1, 1, 1.5], [2.76, 0.32, 0.6], [5.4, 0.12, 0.25]] as const) {
        const { gain, end } = voice(at, 0.003, 0, release, loud * part, 0.45);
        wave("sine", hertz(note) * ratio, at, end, gain);
      }
    },
    bass(note: number, at: number, seconds: number, loud = 0.16) {
      const { gain, end } = voice(at, 0.008, seconds * 0.5, seconds * 0.5, loud, 0);
      const dark = audio.createBiquadFilter();
      dark.type = "lowpass";
      dark.frequency.setValueAtTime(900, at);
      dark.frequency.exponentialRampToValueAtTime(180, end);
      dark.connect(gain);
      wave("sawtooth", hertz(note), at, end, dark);
      wave("sine", hertz(note), at, end, dark);
    },
    kick(at: number, loud = 0.4) {
      const { gain, end } = voice(at, 0.002, 0, 0.24, loud, 0);
      wave("sine", 130, at, end, gain).frequency.exponentialRampToValueAtTime(40, at + 0.12);
    },
    /** Prato, caixa ou guizo: o mesmo chiado, em alturas diferentes. */
    noise(at: number, loud: number, release: number, frequency: number, echo = 0) {
      const { gain, end } = voice(at, 0.001, 0, release, loud, echo);
      const cut = audio.createBiquadFilter();
      cut.type = frequency > 5000 ? "highpass" : "bandpass";
      cut.frequency.value = frequency;
      cut.connect(gain);
      const source = audio.createBufferSource();
      source.buffer = hiss;
      source.connect(cut);
      source.start(at, Math.random() * 0.5);
      source.stop(end);
    },
    /** Sinal de sonar, que cai um pouco. */
    ping(note: number, at: number, loud = 0.06) {
      const { gain, end } = voice(at, 0.01, 0, 2.6, loud, 1);
      wave("sine", hertz(note), at, end, gain).frequency.exponentialRampToValueAtTime(hertz(note - 0.4), end);
    },
    set(level: Level | "off", gain = 1, sudden = false) {
      const now = audio.currentTime;
      const [loud, open] = { menu: [1.15, 3200], play: [1, 11000], paused: [0.8, 420], off: [0, 420] }[level];
      if (sudden) volume.gain.setValueAtTime(loud * gain, now);
      else volume.gain.setTargetAtTime(loud * gain, now, level === "off" ? 0.08 : 0.35);
      filter.frequency.setTargetAtTime(open, now, 0.25);
    },
  };
}
type Band = ReturnType<typeof createBand>;
type Beat = { step: number; bar: number; at: number; seconds: number; playing: boolean };
/** `gain` põe todas na mesma altura: medido, não chutado. */
type Score = { bpm: number; gain: number; play(band: Band, beat: Beat): void };

/** Notas e durações em colcheias viram "que nota começa neste passo". */
function tune(notes: string) {
  const starts = new Map<number, number>();
  let step = 0;
  for (const note of notes.trim().split(/\s+/)) {
    const [pitch, eighths] = note.split(":").map(Number);
    if (pitch) starts.set(step, pitch);
    step += eighths * 2;
  }
  return { starts, steps: step };
}
/** "Jingle Bells" (1857) e "Auld Lang Syne" (tradicional): domínio público. */
const JINGLE = tune(`76:2 76:2 76:4 76:2 76:2 76:4 76:2 79:2 72:3 74:1 76:8 77:2 77:2 77:3 77:1 77:2 76:2 76:2 76:1 76:1 76:2 74:2 74:2 76:2 74:4 79:4
  76:2 76:2 76:4 76:2 76:2 76:4 76:2 79:2 72:3 74:1 76:8 77:2 77:2 77:3 77:1 77:2 76:2 76:2 76:1 76:1 79:2 79:2 77:2 74:2 72:8`);
const JINGLE_ROOTS = [48, 48, 48, 48, 53, 48, 50, 55, 48, 48, 48, 48, 53, 48, 55, 48];
const SYNE = tune(`0:6 72:2 77:3 77:1 77:2 81:2 79:3 77:1 79:2 81:2 77:3 77:1 81:2 84:2 86:6 86:2 84:3 81:1 81:2 77:2 79:3 77:1 79:2 81:2 77:3 74:1 74:2 72:2 77:6 86:2
  84:3 81:1 81:2 77:2 79:3 77:1 79:2 86:2 84:3 81:1 81:2 84:2 86:6 86:2 84:3 81:1 81:2 77:2 79:3 77:1 79:2 81:2 77:3 74:1 74:2 72:2 77:8`);
const SYNE_ROOTS = [53, 53, 48, 53, 46, 53, 48, 46, 53, 53, 48, 53, 46, 53, 48, 46, 53];

/** Temas próprios. No menu fica só o ambiente; em jogo entram o ritmo e o baixo. */
const BLOCKS_MELODY = [
  [0, 76], [6, 79], [10, 74], [16, 71], [26, 72], [32, 69], [38, 72], [42, 76], [48, 74], [64, 79], [70, 76], [74, 83], [80, 81], [90, 79], [96, 76], [104, 72], [112, 74], [120, 71],
];
/** O passo do tema de blocos, em segundos, e a frase que leva o filme da ilha até o primeiro compasso dele. */
export const BLOCKS_STEP = 60 / 74 / 4;
export const BLOCKS_BRIDGE = [[0, 79], [2, 76], [4, 74], [6, 72], [8, 71], [8, 55], [12, 67], [12, 62]] as const;
const chord = (chords: number[][], bar: number) => chords[bar % chords.length];
const SCORES: Record<Track, Score> = {
  sala: {
    bpm: 98,
    gain: 0.95,
    play(band, { step, bar, at, seconds, playing }) {
      const notes = chord([[57, 60, 64], [57, 60, 64], [53, 57, 60], [53, 57, 60], [50, 57, 62], [50, 57, 62], [52, 56, 59], [52, 56, 62]], bar);
      if (step === 0 && bar % 2 === 0) band.pad(notes, at, seconds * 32, 0.04);
      if ([0, 6, 10].includes(step) && (bar + step) % 3 !== 1) band.pluck(notes[(step / 2 + bar) % 3] + 12, at, 0.045, 0.7);
      if (!playing) return;
      if (step === 0 || step === 7 || step === 10) band.kick(at, step ? 0.24 : 0.36);
      if (step === 4 || step === 12) band.noise(at, 0.09, 0.14, 1900, 0.4);
      if (step % 2 === 0) band.noise(at, step % 4 ? 0.035 : 0.018, 0.04, 8500);
      if ([0, 3, 6, 8, 11, 14].includes(step)) band.bass(notes[0] - 24, at, seconds * 2, 0.15);
    },
  },
  mar: {
    bpm: 62,
    gain: 1.5,
    play(band, { step, bar, at, seconds, playing }) {
      const notes = chord([[52, 59, 62, 66], [48, 55, 59, 64], [45, 55, 60, 64], [50, 57, 62, 66]], Math.floor(bar / 2));
      if (step === 0 && bar % 2 === 0) band.pad(notes, at, seconds * 34, 0.045, "triangle");
      if (step === 6 && bar % 2 === 1) band.ping(83 - (bar % 8), at);
      if (step === 8 && bar % 4 === 2) band.pad([notes[1] + 12, notes[1] + 13], at, seconds * 9, 0.012, "sine");
      if (!playing) return;
      if (step === 0 || step === 3) band.kick(at, step ? 0.2 : 0.3);
      if (step % 8 === 4) band.pluck(notes[(bar + step / 4) % 4] + 24, at, 0.03, 1.4, "sine", 1);
    },
  },
  blocos: {
    bpm: 74,
    gain: 2,
    play(band, { step, bar, at, seconds, playing }) {
      if (bar < 0) {
        for (const [when, note] of BLOCKS_BRIDGE) if (when === step) band.keys(note, at, note < 65 ? 0.07 : 0.11, 2.4);
        return;
      }
      const notes = chord([[48, 55, 64], [52, 59, 62], [53, 60, 64], [55, 62, 67], [48, 55, 64], [45, 52, 60], [53, 60, 64], [55, 59, 62]], bar);
      if (step === 0) band.keys(notes[0], at, 0.1, 3);
      if (step === 4) band.keys(notes[1], at, 0.05, 2.6);
      if (step === 8) band.keys(notes[2], at, 0.05, 2.6);
      // A cada volta a melodia respira: some por oito compassos.
      if (bar % 16 < 8) for (const [when, note] of BLOCKS_MELODY) if (when === (bar % 8) * STEPS + step) band.keys(note, at + 0.012, 0.11, 2.4);
      if (playing && bar % 2 === 0 && step === 0) band.pad(notes, at, seconds * 32, 0.018, "triangle");
      if (playing && step % 4 === 2) band.noise(at, 0.012, 0.05, 9000);
    },
  },
  cidade: {
    bpm: 106,
    gain: 0.85,
    play(band, { step, bar, at, seconds, playing }) {
      const notes = chord([[53, 60, 65, 68], [49, 56, 61, 65], [56, 60, 63, 68], [51, 58, 63, 67]], Math.floor(bar / 2));
      if (step === 0 && bar % 2 === 0) band.pad(notes, at, seconds * 32, 0.035);
      if (step % 2 === 0) band.pluck(notes[(step / 2 + bar) % 4] + 12 + (step % 8 === 6 ? 12 : 0), at, playing ? 0.045 : 0.026, 0.28, "square", 0.5);
      if (!playing) return;
      if (step % 4 === 0) band.kick(at, 0.4);
      if (step === 4 || step === 12) band.noise(at, 0.17, 0.2, 1700, 0.7);
      if (step % 4 === 2) band.noise(at, 0.04, 0.06, 9000);
      if (step % 2 === 0) band.bass(notes[0] - 24 + (step % 8 === 6 ? 12 : 0), at, seconds * 1.8, 0.17);
    },
  },
  pista: {
    bpm: 122,
    gain: 0.9,
    play(band, { step, bar, at, seconds, playing }) {
      const notes = chord([[50, 57, 60, 65], [50, 57, 60, 65], [46, 53, 58, 62], [48, 55, 60, 64]], Math.floor(bar / 2));
      if (step === 0 && bar % 2 === 0) band.pad(notes, at, seconds * 32, 0.034);
      if ([0, 3, 6, 10, 13].includes(step)) band.pluck(notes[(step + bar) % 4] + 12, at, playing ? 0.05 : 0.03, 0.22, "triangle", 0.4);
      if (!playing) return;
      if ([0, 6, 10].includes(step)) band.kick(at, step ? 0.28 : 0.4);
      if (step === 4 || step === 12) band.noise(at, 0.15, 0.12, 2100, 0.3);
      if (step % 2 === 0 || (bar % 4 === 3 && step > 11)) band.noise(at, step % 4 ? 0.04 : 0.02, 0.035, 9500);
      if ([0, 3, 6, 10].includes(step)) band.bass(notes[0] - 12, at, seconds * 2, 0.15);
    },
  },
  estacao: {
    bpm: 54,
    gain: 1.5,
    play(band, { step, bar, at, seconds, playing }) {
      const notes = chord([[38, 45, 50, 53], [38, 45, 50, 52], [36, 43, 51, 55], [37, 44, 49, 52]], Math.floor(bar / 2));
      if (step === 0 && bar % 2 === 0) band.pad(notes, at, seconds * 34, 0.05);
      // Duas notas vizinhas, bem baixinho: incomoda sem a pessoa saber por quê.
      if (step === 10 && bar % 4 === 1) band.pad([notes[3] + 24, notes[3] + 25], at, seconds * 12, 0.008, "sine");
      if (step === 5 && bar % 3 === 2) band.noise(at, 0.05, 1.1, 640, 1);
      if (step === 12 && bar % 4 === 3) band.ping(74 + (bar % 3) * 3, at, 0.035);
      if (!playing) return;
      // Um coração.
      if (step === 0 || step === 2) band.kick(at, step ? 0.2 : 0.34);
      if (step === 8 && bar % 2) band.bass(notes[0] - 12, at, seconds * 6, 0.1);
    },
  },
  natal: {
    bpm: 104,
    gain: 1.35,
    play(band, { step, bar, at, seconds, playing }) {
      const note = JINGLE.starts.get((bar * STEPS + step) % JINGLE.steps);
      const root = chord([JINGLE_ROOTS], 0)[bar % JINGLE_ROOTS.length];
      if (note) band.bell(note + 12, at, 0.08);
      if (step === 0) band.pad([root, root + 7, root + 16], at, seconds * 16, 0.022, "triangle");
      if (step % 4 === 0) band.noise(at, playing ? 0.035 : 0.018, 0.09, 7000);
      if (!playing) return;
      if (step % 4 === 2) band.noise(at, 0.022, 0.06, 7600);
      if (step === 0 || step === 8) band.bass(step ? root - 5 : root - 12, at, seconds * 3, 0.13);
      if (step === 4 || step === 12) band.noise(at, 0.05, 0.1, 1900, 0.3);
      if (step === 0 || step === 8) band.kick(at, 0.24);
    },
  },
  "ano-novo": {
    bpm: 88,
    gain: 1.1,
    play(band, { step, bar, at, seconds, playing }) {
      const note = SYNE.starts.get((bar * STEPS + step) % SYNE.steps);
      const root = SYNE_ROOTS[bar % SYNE_ROOTS.length];
      if (note) {
        band.keys(note, at, 0.12, 1.8);
        band.bell(note + 12, at, 0.03);
      }
      if (step === 0) band.pad([root, root + 7, root + 12, root + 16], at, seconds * 16, 0.028);
      if (!playing) return;
      if (step === 0 || step === 8) band.kick(at, 0.3);
      if (step === 4 || step === 12) band.noise(at, 0.09, 0.16, 1800, 0.6);
      if (step % 2 === 0) band.noise(at, 0.02, 0.04, 9000);
      if ([0, 6, 8, 14].includes(step)) band.bass(root - 12, at, seconds * 2, 0.14);
    },
  },
};

/** Quanto da música já fica marcado, em segundos: uma travada do jogo menor que isto não se ouve. */
const AHEAD = 0.7;

/** Toca sozinha e sem fim: agenda as notas um pouco antes da hora, para não depender do ritmo dos quadros. */
export function createMusic(mix: () => Mix, onTrack: (track: Track) => void) {
  let track: Track = "sala";
  let level: Level = "menu";
  let enabled = true;
  let began = false;
  let band: Band | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let step = 0;
  let next = 0;

  const schedule = () => {
    const parts = mix();
    if (parts.audio.state !== "running" || !band) return;
    const now = parts.audio.currentTime;
    const { bpm, play } = SCORES[track];
    const seconds = 60 / bpm / 4;
    if (next < now) next = now + 0.06;
    while (next < now + AHEAD) {
      play(band, { step: ((step % STEPS) + STEPS) % STEPS, bar: Math.floor(step / STEPS), at: next, seconds, playing: level === "play" });
      next += seconds;
      step++;
    }
  };
  const update = () => {
    clearInterval(timer);
    timer = undefined;
    if (!began || !enabled) return band?.set("off");
    const parts = mix();
    band ??= createBand(parts);
    band.set(level, SCORES[track].gain);
    onTrack(track);
    schedule();
    timer = setInterval(schedule, 90);
  };

  return {
    /** Só depois de um clique: antes, o navegador não deixa e a pessoa não pediu. */
    begin() {
      if (began) return;
      began = true;
      update();
    },
    /** Começa com hora marcada, `wait` segundos daqui. Com `bridge`, um compasso antes, na frase de entrada. */
    enter(wait: number, bridge: boolean) {
      const { audio } = mix();
      clearInterval(timer);
      began = enabled = true;
      step = bridge ? -STEPS : 0;
      next = audio.currentTime + wait;
      band ??= createBand(mix());
      band.set(level, SCORES[track].gain, true);
      onTrack(track);
      schedule();
      timer = setInterval(schedule, 90);
    },
    setLevel(value: Level) {
      level = value;
      if (began && enabled) band?.set(level, SCORES[track].gain);
    },
    setTrack(value: Track) {
      if (value === track) return;
      track = value;
      step = 0;
      if (!timer) return;
      band?.set(level, SCORES[track].gain);
      onTrack(track);
    },
    setEnabled(value: boolean) {
      if (value === enabled) return;
      enabled = value;
      update();
    },
    dispose: () => clearInterval(timer),
  };
}
