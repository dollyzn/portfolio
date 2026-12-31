import { hissOf } from "../speaker";
import { BAR, bassAt, liftAt, melodyAt } from "./score";

type Out = { audio: AudioContext; out: AudioNode };
/** O que o desenho precisa saber: a nota e quando ela soa, no relógio da música. */
export type Played = { step: number; pitch: number; length: number; at: number; strength: number; lift: number };

/** Quanto adiante as notas são marcadas, em segundos. Cobre um quadro atrasado sem prender o andamento antigo. */
const AHEAD = 0.12;
const hertz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

function envelope({ audio, out }: Out, at: number, peak: number, rise: number, fall: number) {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + rise);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + rise + fall);
  gain.connect(out);
  return gain;
}

function wave(audio: AudioContext, type: OscillatorType, frequency: number, at: number, seconds: number, to: AudioNode, detune = 0) {
  const oscillator = audio.createOscillator();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  oscillator.detune.value = detune;
  oscillator.connect(to);
  oscillator.start(at);
  oscillator.stop(at + seconds);
  return oscillator;
}

function lowpass(audio: AudioContext, frequency: number, to: AudioNode, q = 0.8) {
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = frequency;
  filter.Q.value = q;
  filter.connect(to);
  return filter;
}

/** Corda beliscada. */
function pluck(to: Out, pitch: number, at: number, volume: number) {
  const body = envelope(to, at, volume, 0.004, 0.32);
  const filter = lowpass(to.audio, hertz(pitch) * 7, body, 2);
  filter.frequency.setValueAtTime(hertz(pitch) * 8, at);
  filter.frequency.exponentialRampToValueAtTime(hertz(pitch) * 1.6, at + 0.18);
  wave(to.audio, "sawtooth", hertz(pitch), at, 0.4, filter);
  wave(to.audio, "triangle", hertz(pitch), at, 0.4, body);
}

/** Fagote, curto e anasalado. */
function reed(to: Out, pitch: number, at: number, seconds: number, volume: number) {
  const body = envelope(to, at, volume, 0.018, seconds);
  const nose = to.audio.createBiquadFilter();
  Object.assign(nose, { type: "peaking" });
  nose.frequency.value = 520;
  nose.Q.value = 2.2;
  nose.gain.value = 11;
  nose.connect(lowpass(to.audio, 1500, body));
  wave(to.audio, "sawtooth", hertz(pitch), at, seconds + 0.05, nose);
}

/** Naipe de cordas: três vozes quase iguais. */
function bow(to: Out, pitch: number, at: number, seconds: number, volume: number) {
  const body = envelope(to, at, volume, 0.03, seconds);
  const filter = lowpass(to.audio, Math.min(7000, hertz(pitch) * 5), body);
  for (const detune of [-9, 0, 8]) wave(to.audio, "sawtooth", hertz(pitch), at, seconds + 0.06, filter, detune);
}

function drum(to: Out, at: number, volume: number) {
  const body = envelope(to, at, volume, 0.003, 0.5);
  const skin = wave(to.audio, "sine", 110, at, 0.55, body);
  skin.frequency.setValueAtTime(110, at);
  skin.frequency.exponentialRampToValueAtTime(58, at + 0.12);
}

function crash(to: Out, at: number, volume: number) {
  const source = to.audio.createBufferSource();
  source.buffer = hissOf(to.audio);
  const filter = to.audio.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 5200;
  source.connect(filter).connect(envelope(to, at, volume, 0.002, 0.9));
  source.start(at, Math.random(), 1);
}

/** Uma sala de concerto: ecos curtos que se realimentam. */
function hall({ audio, out }: Out): AudioNode {
  const input = audio.createGain();
  input.connect(out);
  for (const [seconds, back] of [[0.061, 0.42], [0.097, 0.36]]) {
    const delay = audio.createDelay(0.5);
    delay.delayTime.value = seconds;
    const again = audio.createGain();
    again.gain.value = back;
    const soft = lowpass(audio, 2400, again);
    const send = audio.createGain();
    send.gain.value = 0.3;
    input.connect(send).connect(delay).connect(soft);
    again.connect(delay);
    again.connect(out);
  }
  return input;
}

/**
 * Toca a partitura no andamento e no volume do instante. Antes do primeiro
 * clique não há som: um relógio comum faz as notas correrem mudas na tela.
 */
export function createOrchestra(onNote: (note: Played) => void) {
  let room: Out | null = null;
  let source: AudioContext | null = null;
  let step = 0;
  let next = 0;

  const play = (to: Out | null, at: number, eighth: number, volume: number) => {
    const lift = liftAt(step);
    const bass = bassAt(step);
    const loud = 0.12 + volume ** 1.5 * 0.88;
    if (to && bass !== null) {
      pluck(to, bass, at, 0.5 * loud);
      if (volume > 0.55) bow(to, bass + 12, at, eighth * 0.8, 0.09 * loud);
      if (volume > 0.66 && step % 4 === 0) drum(to, at, 0.75 * loud);
      if (volume > 0.82 && step % BAR === 4) crash(to, at, 0.16 * loud);
    }
    const note = melodyAt(step);
    if (!note) return;
    const pitch = note.pitch + lift;
    const seconds = Math.max(0.09, eighth * note.length * 0.62);
    if (to) {
      pluck(to, pitch + 12, at, 0.3 * loud);
      reed(to, pitch, at, seconds, 0.24 * loud);
      // Pedir forte chama mais gente: primeiro as cordas, depois a oitava de cima.
      if (volume > 0.32) bow(to, pitch + 12, at, seconds, 0.1 * loud);
      if (volume > 0.6) bow(to, pitch + 24, at, seconds, 0.07 * loud);
    }
    onNote({ step, pitch: note.pitch, length: note.length, at, strength: volume, lift });
  };

  return {
    /** `sound` vazio é a versão muda. Devolve a hora no relógio da música. */
    run(sound: Out | null, idle: number, bpm: number, volume: number) {
      if (sound && source !== sound.audio) {
        // Começou de verdade: do início da peça.
        source = sound.audio;
        room = { audio: sound.audio, out: hall(sound) };
        step = 0;
        next = sound.audio.currentTime + 0.15;
      }
      const now = sound ? sound.audio.currentTime : idle;
      const eighth = 30 / bpm;
      if (next < now - 0.3) next = now;
      while (next < now + AHEAD) {
        play(sound ? room : null, next, eighth, volume);
        next += eighth;
        step++;
      }
      return now;
    },
    /** As próximas notas, onde vão cair se o andamento não mudar. */
    coming(seconds: number, bpm: number, strength: number) {
      const eighth = 30 / bpm;
      return Array.from({ length: Math.ceil(seconds / eighth) }, (_, ahead) => ({ ahead, note: melodyAt(step + ahead) })).flatMap(({ ahead, note }) => (note ? [{ ...note, step: step + ahead, at: next + ahead * eighth, strength, lift: 0 }] : []));
    },
  };
}
