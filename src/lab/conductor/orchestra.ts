import { hissOf } from "../speaker";
import { BPM, mixOf, type Lead } from "./baton";
import { chordAt, crownAt, END, GROUPS, notesAt, paceAt, ROUND, swellAt, type Note } from "./score";

type Out = { audio: AudioContext; out: AudioNode };
export type Played = Note & { step: number; at: number };

/** Quanto adiante as notas são marcadas, em segundos. Cobre um quadro atrasado sem prender o andamento antigo. */
const AHEAD = 0.12;
const hertz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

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
function filter(audio: AudioContext, type: BiquadFilterType, frequency: number, to: AudioNode, q = 0.7) {
  const made = audio.createBiquadFilter();
  made.type = type;
  made.frequency.value = frequency;
  made.Q.value = q;
  made.connect(to);
  return made;
}
/** Sobe, fica e desce. O fim passa um pouco da nota, para uma encostar na outra. */
function shape({ audio, out }: Out, at: number, peak: number, rise: number, hold: number, fall: number) {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + rise);
  gain.gain.setValueAtTime(peak, at + Math.max(rise, hold));
  gain.gain.setTargetAtTime(0, at + Math.max(rise, hold), fall / 4);
  gain.connect(out);
  return gain;
}
function wobble(audio: AudioContext, targets: OscillatorNode[], at: number, seconds: number, cents: number) {
  const lfo = audio.createOscillator();
  lfo.frequency.value = 5.1 + Math.random() * 0.6;
  const depth = audio.createGain();
  // O vibrato entra depois da nota, como no arco.
  depth.gain.setValueAtTime(0, at);
  depth.gain.linearRampToValueAtTime(cents, at + 0.5);
  lfo.connect(depth);
  for (const { detune } of targets) depth.connect(detune);
  lfo.start(at);
  lfo.stop(at + seconds);
}

/** Naipe de cordas: vozes quase iguais, com ataque macio. */
function bow(to: Out, pitch: number, at: number, seconds: number, volume: number) {
  const long = seconds > 0.5;
  const fall = long ? 0.5 : 0.16;
  const body = shape(to, at, volume, Math.min(long ? 0.2 : 0.035, seconds * 0.4), seconds, fall);
  const tone = filter(to.audio, "lowpass", Math.min(6500, 700 + hertz(pitch) * 3.2), body);
  const voices = (long ? [-11, -3, 9] : [-7, 6]).map((detune) => wave(to.audio, "sawtooth", hertz(pitch), at, seconds + fall, tone, detune));
  if (long) wobble(to.audio, voices, at, seconds + fall, 9);
}
/** Harpa e corda beliscada. */
function pluck(to: Out, pitch: number, at: number, volume: number) {
  const { audio } = to;
  const gain = audio.createGain();
  const ring = pitch < 55 ? 0.5 : 1.1;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + ring);
  gain.connect(to.out);
  wave(audio, "triangle", hertz(pitch), at, ring, gain);
  const bright = audio.createGain();
  bright.gain.setValueAtTime(0.5, at);
  bright.gain.exponentialRampToValueAtTime(0.001, at + ring * 0.3);
  bright.connect(gain);
  wave(audio, "sine", hertz(pitch) * 2, at, ring * 0.3, bright);
}
/** Flauta com um pouco de oboé. */
function reed(to: Out, pitch: number, at: number, seconds: number, volume: number) {
  const body = shape(to, at, volume, Math.min(0.05, seconds * 0.4), seconds * 0.94, 0.14);
  const tone = filter(to.audio, "lowpass", hertz(pitch) * 4, body);
  const thin = to.audio.createGain();
  thin.gain.value = 0.22;
  thin.connect(tone);
  const voices = [wave(to.audio, "triangle", hertz(pitch), at, seconds + 0.2, tone), wave(to.audio, "sawtooth", hertz(pitch), at, seconds + 0.2, thin, 4)];
  if (seconds > 0.35) wobble(to.audio, voices, at, seconds + 0.2, 14);
}
/** Metal: o brilho abre junto com o sopro. */
function horn(to: Out, pitch: number, at: number, seconds: number, volume: number) {
  const body = shape(to, at, volume, Math.min(0.09, seconds * 0.4), seconds * 0.96, 0.3);
  const tone = filter(to.audio, "lowpass", 300, body, 1.1);
  const open = Math.min(5200, 500 + hertz(pitch) * 4);
  tone.frequency.setValueAtTime(hertz(pitch) * 1.2, at);
  tone.frequency.linearRampToValueAtTime(open, at + 0.12);
  tone.frequency.setTargetAtTime(open * 0.6, at + 0.14, 0.3);
  for (const detune of [-5, 5]) wave(to.audio, "sawtooth", hertz(pitch), at, seconds + 0.35, tone, detune);
}
/** Vozes ao longe, em "a". */
function choir(to: Out, pitch: number, at: number, seconds: number, volume: number) {
  const body = shape(to, at, volume, 0.35, seconds, 0.7);
  const voices: OscillatorNode[] = [];
  for (const [formant, loud] of [[750, 1], [1180, 0.6], [2700, 0.2]]) {
    const gain = to.audio.createGain();
    gain.gain.value = loud * 2;
    gain.connect(body);
    voices.push(wave(to.audio, "sawtooth", hertz(pitch), at, seconds + 0.7, filter(to.audio, "bandpass", formant, gain, 6), formant / 200 - 6));
  }
  wobble(to.audio, voices, at, seconds + 0.7, 16);
}
function drum(to: Out, pitch: number, at: number, volume: number) {
  const { audio } = to;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume * 1.5, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
  gain.connect(to.out);
  const skin = wave(audio, "sine", hertz(pitch), at, 1.1, gain);
  skin.frequency.setValueAtTime(hertz(pitch) * 1.5, at);
  skin.frequency.exponentialRampToValueAtTime(hertz(pitch), at + 0.06);
}
function crash(to: Out, at: number, volume: number, seconds = 2.2) {
  const { audio } = to;
  const source = audio.createBufferSource();
  source.buffer = hissOf(audio);
  source.loop = true;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume * 0.5, at + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  gain.connect(to.out);
  source.connect(filter(audio, "highpass", 4600, gain));
  source.start(at, Math.random());
  source.stop(at + seconds);
}

/** A sala: um eco longo feito de chiado que se apaga, mais escuro no fim. */
function hall({ audio, out }: Out) {
  const long = Math.floor(audio.sampleRate * 2.6);
  const echo = audio.createBuffer(2, long, audio.sampleRate);
  for (let side = 0; side < 2; side++) {
    const data = echo.getChannelData(side);
    let soft = 0;
    for (let at = 0; at < long; at++) {
      const part = at / long;
      soft += (Math.random() * 2 - 1 - soft) * (0.55 - part * 0.42);
      data[at] = soft * (1 - part) ** 2.6 * (at < 400 ? at / 400 : 1);
    }
  }
  const room = audio.createConvolver();
  room.buffer = echo;
  const wet = audio.createGain();
  wet.gain.value = 0.55;
  room.connect(wet).connect(out);
  return room;
}

type Bus = { to: Out; gain: GainNode; tone: BiquadFilterNode };
/** Onde cada naipe senta, da esquerda para a direita: o mesmo lugar que ele tem na tela. */
const SEATS = [-0.55, -0.2, 0.2, 0.55];

/**
 * Toca a peça. As notas saem sempre certas e na hora; o que o gesto muda é o volume e
 * o brilho de cada naipe, e isso acontece dentro da nota que já está soando.
 */
export function createOrchestra(onNote: (note: Played) => void, onEnd: () => void) {
  let source: AudioContext | null = null;
  let buses: Bus[] = [];
  let step = 0;
  let next = 0;
  let ended = false;
  let held: { gains: GainNode[]; since: number; stop(): void } | null = null;
  let loud = 1;

  const build = (sound: Out) => {
    source = sound.audio;
    const master = sound.audio.createGain();
    master.gain.value = 1;
    master.connect(sound.out);
    const room = hall({ audio: sound.audio, out: master });
    buses = GROUPS.map((_, at) => {
      const seat = sound.audio.createStereoPanner();
      seat.pan.value = SEATS[at];
      seat.connect(master);
      seat.connect(room);
      const gain = sound.audio.createGain();
      gain.gain.value = 0.2;
      gain.connect(seat);
      const tone = filter(sound.audio, "lowpass", 1200, gain);
      return { to: { audio: sound.audio, out: tone }, gain, tone };
    });
  };
  const sing = ({ group, voice, pitch, length, weight }: Note, at: number, sixteenth: number) => {
    const bus = buses[group];
    if (!bus) return;
    const seconds = length * sixteenth;
    if (voice === "bow") bow(bus.to, pitch, at, seconds, weight * 0.3);
    else if (voice === "pluck") pluck(bus.to, pitch, at, weight * 0.75);
    else if (voice === "reed") reed(bus.to, pitch, at, seconds, weight * 0.62);
    else if (voice === "horn") horn(bus.to, pitch, at, seconds, weight * 0.34);
    else if (voice === "choir") choir(bus.to, pitch, at, seconds, weight * 0.3);
    else if (voice === "drum") drum(bus.to, pitch, at, weight);
    else crash(bus.to, at, weight);
  };

  const fermata = (now: number) => {
    const { bass, pad } = chordAt(Math.max(0, step - 1));
    const stops: (() => void)[] = [];
    const gains: GainNode[] = [];
    if (buses.length)
      for (const [group, pitch] of [[0, bass], [1, pad[1] + 12], [1, pad[2] + 12], [2, pad[0] + 24], [3, pad[0]], [3, pad[2]]]) {
        const { to } = buses[group];
        const gain = to.audio.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.13, now + 0.18);
        // Segurar pede crescendo: a nota incha enquanto a mão fica fechada.
        gain.gain.linearRampToValueAtTime(0.3, now + 5);
        const shiver = to.audio.createGain();
        shiver.gain.value = 0.78;
        shiver.connect(gain);
        gain.connect(to.out);
        const tone = filter(to.audio, "lowpass", Math.min(5200, 600 + hertz(pitch) * 3), shiver);
        const sources = [-8, 0, 8].map((detune) => {
          const voice = to.audio.createOscillator();
          voice.type = "sawtooth";
          voice.frequency.value = hertz(pitch);
          voice.detune.value = detune;
          voice.connect(tone);
          voice.start(now);
          return voice;
        });
        const lfo = to.audio.createOscillator();
        lfo.frequency.value = 9 + Math.random() * 2;
        const depth = to.audio.createGain();
        depth.gain.value = 0.22;
        lfo.connect(depth).connect(shiver.gain);
        lfo.start(now);
        gains.push(gain);
        stops.push(() => [...sources, lfo].forEach((voice) => voice.stop(to.audio.currentTime + 0.6)));
      }
    return {
      gains,
      since: now,
      stop() {
        for (const gain of gains) {
          const { currentTime } = gain.context;
          gain.gain.cancelScheduledValues(currentTime);
          gain.gain.setTargetAtTime(0, currentTime, 0.09);
        }
        stops.forEach((stop) => stop());
      },
    };
  };
  /** O ataque de quem abre a mão: o acorde da vez, com tudo. Quanto mais se segurou, mais forte. */
  const attack = (now: number, power: number) => {
    const { bass, pad } = chordAt(step);
    const hits: Note[] = [
      { group: 0, voice: "bow", pitch: bass, length: 5, weight: 1 },
      ...pad.map((pitch): Note => ({ group: 1, voice: "bow", pitch: pitch + 12, length: 5, weight: 0.8 })),
      ...pad.map((pitch): Note => ({ group: 3, voice: "horn", pitch, length: 5, weight: 0.9 })),
      { group: 2, voice: "pluck", pitch: pad[0] + 24, length: 4, weight: 0.8 },
      { group: 3, voice: "drum", pitch: 38, length: 4, weight: 0.6 + power * 0.4 },
      { group: 3, voice: "crash", pitch: 0, length: 4, weight: 0.3 + power * 0.5 },
    ];
    for (const note of hits) {
      sing({ ...note, weight: note.weight * (0.6 + power * 0.4) }, now, 0.19);
      onNote({ ...note, step, at: now });
    }
  };

  return {
    /** De 0 a 1, quanto da peça já passou. */
    get part() {
      return Math.min(1, step / END);
    },
    get round() {
      return Math.floor(step / ROUND);
    },
    get step() {
      return step;
    },
    get ended() {
      return ended;
    },
    /** Do começo, com som. */
    begin(sound: Out) {
      if (source !== sound.audio) build(sound);
      step = 0;
      ended = false;
      next = sound.audio.currentTime + 0.12;
    },
    /** `sound` vazio é a versão muda, que fica dando voltas no começo. Devolve a hora no relógio da música. */
    run(sound: Out | null, idle: number, lead: Lead) {
      const live = sound && source === sound.audio;
      const now = live ? sound.audio.currentTime : idle;
      const sixteenth = 15 / (BPM * lead.pace * paceAt(step));
      if (live) {
        const mix = mixOf(lead.aim);
        const swell = swellAt(step);
        // A mão continua valendo no fim, mas o final nunca sai murcho.
        const force = step >= END ? Math.max(0.75, lead.force) : lead.force;
        loud = (0.14 + 0.86 * force ** 1.3) * swell;
        buses.forEach(({ gain, tone }, at) => {
          gain.gain.setTargetAtTime(loud * mix[at], now, 0.045);
          tone.frequency.setTargetAtTime(650 + 9500 * (force * (0.55 + mix[at] * 0.35)) ** 1.6, now, 0.05);
        });
      }
      if (lead.held && !held && !ended) held = fermata(now);
      if (!lead.held && held) {
        const power = Math.min(1, (now - held.since) / 1.6);
        held.stop();
        held = null;
        attack(now + 0.01, power);
        // Depois do ataque, a peça segue do próximo acorde.
        step = Math.min(END, Math.ceil((step + 1) / 8) * 8);
        next = now + sixteenth * 4;
      }
      if (next < now - 0.3) next = now;
      while (!held && !ended && next < now + AHEAD) {
        for (const note of lead.force > 0.7 ? [...notesAt(step), ...crownAt(step)] : notesAt(step)) {
          if (live) sing(note, next, sixteenth);
          onNote({ ...note, step, at: next });
        }
        if (step === END) {
          ended = true;
          onEnd();
          break;
        }
        step++;
        if (!live && step >= ROUND * 2) step = 0;
        next += sixteenth;
      }
      return now;
    },
    /** A plateia: muitas palmas soltas que viram uma massa e se cansam. */
    applaud(sound: Out, wait: number) {
      const { audio } = sound;
      const out = audio.createGain();
      out.gain.value = 0.5;
      out.connect(sound.out);
      const start = audio.currentTime + wait;
      for (let clap = 0; clap < 420; clap++) {
        const at = start + Math.random() ** 0.8 * 5.5;
        const part = (at - start) / 5.5;
        const source = audio.createBufferSource();
        source.buffer = hissOf(audio);
        const gain = audio.createGain();
        const peak = 0.2 * Math.min(1, part * 6 + 0.15) * (1 - part) ** 0.7 * (0.4 + Math.random() * 0.6);
        gain.gain.setValueAtTime(peak, at);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.03 + Math.random() * 0.02);
        const seat = audio.createStereoPanner();
        seat.pan.value = Math.random() * 1.6 - 0.8;
        source.connect(filter(audio, "bandpass", 900 + Math.random() * 1500, gain, 1.4));
        gain.connect(seat).connect(out);
        source.start(at, Math.random() * 1.8, 0.06);
      }
    },
  };
}
