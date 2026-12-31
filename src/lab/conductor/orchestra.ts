import { createClips, playClip, type Clips, type Playing, type Sketch } from "../audio/clips";
import { createClock } from "../audio/clock";
import { hissOf } from "../audio/speaker";
import { onStrain, trouble, vitals } from "../audio/vitals";
import { BPM, mixOf, type Lead } from "./baton";
import { ATTACK, blocksAt, blocksOf, FERMATA, hitsAt, type Block } from "./blocks";
import { chordAt, END, GROUPS, paceAt, ROUND, swellAt, type Note } from "./score";

type Out = { audio: BaseAudioContext; out: AudioNode };
export type Played = Note & { step: number; at: number };

const hertz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

function wave(audio: BaseAudioContext, type: OscillatorType, frequency: number, at: number, seconds: number, to: AudioNode, detune = 0) {
  const oscillator = audio.createOscillator();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  oscillator.detune.value = detune;
  oscillator.connect(to);
  oscillator.start(at);
  oscillator.stop(at + seconds);
  return oscillator;
}
function filter(audio: BaseAudioContext, type: BiquadFilterType, frequency: number, to: AudioNode, q = 0.7) {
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
function wobble(audio: BaseAudioContext, targets: OscillatorNode[], at: number, seconds: number, cents: number) {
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

/** A sala: um eco longo feito de chiado que se apaga, mais escuro no fim. É a peça mais cara que sobrou ao vivo: em celular ela encurta. */
function hall({ audio, out }: Out, seconds: number) {
  const long = Math.floor(audio.sampleRate * seconds);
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
  return { room, wet };
}

const sing = (to: Out, { voice, pitch, weight }: Note, at: number, seconds: number) => {
  if (voice === "bow") bow(to, pitch, at, seconds, weight * 0.3);
  else if (voice === "pluck") pluck(to, pitch, at, weight * 0.75);
  else if (voice === "reed") reed(to, pitch, at, seconds, weight * 0.62);
  else if (voice === "horn") horn(to, pitch, at, seconds, weight * 0.34);
  else if (voice === "choir") choir(to, pitch, at, seconds, weight * 0.3);
  else if (voice === "drum") drum(to, pitch, at, weight);
  else crash(to, at, weight);
};
/** Quantos segundos o final de cada voz ainda soa depois da nota. */
const TAIL: Record<Note["voice"], number> = { bow: 0.5, reed: 0.2, horn: 0.35, choir: 0.7, pluck: 0, drum: 0, crash: 0 };
const spanOf = ({ voice, notes, seconds }: Block) => (voice === "crash" ? 2.2 : voice === "drum" ? 1.1 : voice === "pluck" ? (notes[0].pitch < 55 ? 0.5 : 1.1) : seconds + TAIL[voice]);
const sketchOf = (block: Block): Sketch => ({
  key: block.key,
  seconds: spanOf(block),
  draw: (out, at) => block.notes.forEach((note) => sing(out, { ...note, weight: 1 }, at, block.seconds)),
});

/** A nota segurada: três arcos tremendo, em uma volta que emenda nela mesma. */
const LOOP = 2;
const holdKey = (pitch: number) => `hold ${pitch}`;
const holdSketch = (pitch: number): Sketch => ({
  key: holdKey(pitch),
  seconds: LOOP * 2,
  draw({ audio, out }, at) {
    const shiver = audio.createGain();
    shiver.gain.value = 0.78;
    shiver.connect(out);
    const tone = filter(audio, "lowpass", Math.min(5200, 600 + hertz(pitch) * 3), shiver);
    // Cada arco dá um número inteiro de voltas no trecho: o fim encosta no começo sem degrau.
    for (const beat of [-1, 0, 1]) wave(audio, "sawtooth", Math.round(hertz(pitch) * LOOP + beat) / LOOP, at, LOOP * 2, tone);
    const lfo = audio.createOscillator();
    lfo.frequency.value = 9 + (pitch % 3) / LOOP;
    const depth = audio.createGain();
    depth.gain.value = 0.22;
    lfo.connect(depth).connect(shiver.gain);
    lfo.start(at);
    lfo.stop(at + LOOP * 2);
  },
});

/** A plateia: muitas palmas soltas que viram uma massa e se cansam. */
const CLAPS = 5.6;
const clapSketch: Sketch = {
  key: "claps",
  seconds: CLAPS + 0.1,
  draw({ audio, out }, start) {
    for (let clap = 0; clap < 420; clap++) {
      const part = Math.random() ** 0.8;
      const at = start + part * (CLAPS - 0.1);
      const source = audio.createBufferSource();
      source.buffer = hissOf(audio);
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.2 * Math.min(1, part * 6 + 0.15) * (1 - part) ** 0.7 * (0.4 + Math.random() * 0.6), at + 0.001);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.03 + Math.random() * 0.02);
      source.connect(filter(audio, "bandpass", 900 + Math.random() * 1500, gain, 1.4));
      gain.connect(out);
      source.start(at, Math.random() * 1.8, 0.06);
    }
  },
};

/** Tudo que a peça usa, na ordem em que aparece. O que serve à mão que segura vem logo depois da primeira volta. */
function sketches() {
  const found = new Map<string, Sketch>();
  const add = (sketch: Sketch) => found.has(sketch.key) || found.set(sketch.key, sketch);
  const steps = (from: number, to: number) => {
    for (let step = from; step <= to; step++) for (const block of blocksAt(step, true)) add(sketchOf(block));
  };
  steps(0, ROUND - 1);
  for (let step = 0; step < ROUND; step += 8) {
    for (const [, pitch] of FERMATA(chordAt(step))) add(holdSketch(pitch));
    for (const block of blocksOf(ATTACK(chordAt(step), 1), () => hitsAt)) add(sketchOf(block));
  }
  steps(ROUND, END);
  add(clapSketch);
  return [...found.values()];
}

type Bus = { out: AudioNode; gain: GainNode; tone: BiquadFilterNode; loud: number; bright: number };
/** Onde cada naipe senta, da esquerda para a direita: o mesmo lugar que ele tem na tela. */
const SEATS = [-0.55, -0.2, 0.2, 0.55];
type Marked = { step: number; at: number; playing: Playing[] };

/**
 * Toca a peça. As notas saem sempre certas e na hora; o que o gesto muda é o volume e
 * o brilho de cada naipe, e isso acontece dentro da nota que já está soando.
 * Nenhum oscilador roda ao vivo: os naipes são preparados antes, em trechos, e aqui só se misturam.
 */
export function createOrchestra(onNote: (note: Played) => void, onEnd: () => void, onCut: (at: number) => void = () => {}) {
  let source: AudioContext | null = null;
  let buses: Bus[] = [];
  let clips: Clips | null = null;
  let clock: ReturnType<typeof createClock> | null = null;
  let master: AudioNode | null = null;
  let step = 0;
  let next = 0;
  let ended = false;
  let marked: Marked[] = [];
  let held: { since: number; stop(): void } | null = null;
  let lead: Lead | null = null;
  let off = () => {};

  const prepare = () => {
    clips ??= createClips(sketches());
    return clips;
  };
  const build = ({ audio, out }: { audio: AudioContext; out: AudioNode }) => {
    source = audio;
    const touch = matchMedia("(pointer: coarse)").matches;
    master = out;
    const { room, wet } = hall({ audio, out }, touch ? 1.3 : 2.6);
    buses = GROUPS.map((_, at) => {
      const seat = audio.createStereoPanner();
      seat.pan.value = SEATS[at];
      seat.connect(out);
      seat.connect(room);
      const gain = audio.createGain();
      gain.gain.value = 0.2;
      gain.connect(seat);
      const tone = filter(audio, "lowpass", 1200, gain);
      // Recalcular o filtro a cada amostra custa caro e não se ouve: um valor por bloco basta.
      tone.frequency.automationRate = "k-rate";
      return { out: tone, gain, tone, loud: 0, bright: 0 };
    });
    let strains = 0;
    off();
    off = onStrain(() => {
      // Desenho e rastreio cedem primeiro. Se ainda assim faltar, a sala é o que mais alivia.
      if (++strains !== 3) return;
      wet.gain.setTargetAtTime(0, audio.currentTime, 0.2);
      setTimeout(() => room.disconnect(), 1500);
    });
  };
  const play = (block: Block, at: number, volume = 1) => {
    const buffer = clips?.get(block.key);
    const bus = buses[block.group];
    if (!source || !bus) return null;
    if (!buffer) return void trouble("missing", 0);
    return playClip(source, buffer, bus.out, at, block.weight * volume);
  };

  const fermata = (now: number) => {
    const stops: (() => void)[] = [];
    if (source)
      for (const [group, pitch] of FERMATA(chordAt(Math.max(0, step - 1)))) {
        const buffer = clips?.get(holdKey(pitch));
        if (!buffer) continue;
        const { gain, source: voice, cut } = playClip(source, buffer, buses[group].out, now, 0);
        voice.loop = true;
        [voice.loopStart, voice.loopEnd] = [LOOP * 0.5, LOOP * 1.5];
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.13, now + 0.18);
        // Segurar pede crescendo: a nota incha enquanto a mão fica fechada.
        gain.gain.linearRampToValueAtTime(0.3, now + 5);
        stops.push(() => cut(0.3));
      }
    return { since: now, stop: () => stops.forEach((stop) => stop()) };
  };
  /** O ataque de quem abre a mão: o acorde da vez, com tudo. Quanto mais se segurou, mais forte. */
  const attack = (now: number, power: number) => {
    for (const block of blocksOf(ATTACK(chordAt(step), power), () => hitsAt)) {
      if (source) play(block, now, 0.6 + power * 0.4);
      for (const note of block.notes) onNote({ ...note, step, at: now });
    }
  };
  /** Desmarca o que ainda não soou e volta ao primeiro passo que ficou para trás. */
  const rewind = (now: number) => {
    const future = marked.filter(({ at }) => at > now);
    for (const { playing } of future) for (const voice of playing) voice.cut();
    if (future.length) [step, next] = [future[0].step, future[0].at];
    marked = [];
    onCut(now);
  };
  const fill = (until: number, now: number, live: boolean) => {
    if (next < now) next = now;
    marked = marked.filter(({ at }) => at > now - 0.1);
    while (lead && !held && !ended && next < until) {
      const playing: Playing[] = [];
      for (const block of blocksAt(step, lead.force > 0.7)) {
        const voice = live ? play(block, next) : null;
        if (voice) playing.push(voice);
        for (const note of block.notes) onNote({ ...note, step, at: next });
      }
      marked.push({ step, at: next, playing });
      if (step === END) {
        ended = true;
        setTimeout(onEnd, Math.max(0, next - now) * 1000);
        break;
      }
      next += 15 / (BPM * lead.pace * paceAt(step));
      step++;
      if (!live && step >= ROUND * 2) step = 0;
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
    /** Começa a preparar os trechos, sem som nenhum: pode ser antes do clique. */
    prepare: () => void prepare(),
    /** Do começo, com som. */
    async begin(sound: { audio: AudioContext; out: AudioNode }) {
      if (source !== sound.audio) build(sound);
      clock?.stop();
      clock = null;
      held?.stop();
      held = null;
      for (const { playing } of marked) for (const voice of playing) voice.cut();
      marked = [];
      onCut(-Infinity);
      const { audio } = sound;
      const early = new Set(Array.from({ length: ROUND / 2 }, (_, at) => blocksAt(at, true)).flatMap((blocks) => blocks.map(({ key }) => key)));
      await prepare().until(early);
      if (source !== audio) return;
      step = 0;
      ended = false;
      next = audio.currentTime + 0.15;
      clock = createClock(audio, (until, now) => fill(until, now, true));
    },
    /** A cada quadro. `idle` é o relógio da versão muda, que fica dando voltas no começo. Devolve a hora no relógio da música. */
    run(live: boolean, idle: number, hand: Lead) {
      lead = hand;
      const now = live && source ? source.currentTime : idle;
      if (live && source) {
        const mix = mixOf(lead.aim);
        const swell = swellAt(step);
        // A mão continua valendo no fim, mas o final nunca sai murcho.
        const force = step >= END ? Math.max(0.75, lead.force) : lead.force;
        const loud = (0.14 + 0.86 * force ** 1.3) * swell;
        buses.forEach((bus, at) => {
          const [want, bright] = [loud * mix[at], 650 + 9500 * (force * (0.55 + mix[at] * 0.35)) ** 1.6];
          // Só o que mudou de verdade vira ordem: sessenta por segundo, em oito controles, entupiam a fila.
          if (Math.abs(want - bus.loud) > 0.004) bus.gain.gain.setTargetAtTime((bus.loud = want), now, 0.045);
          if (Math.abs(bright - bus.bright) > bus.bright * 0.015) bus.tone.frequency.setTargetAtTime((bus.bright = bright), now, 0.05);
        });
        vitals.clips = clips?.part ?? 0;
      }
      // O desenho espera o som sair de verdade da placa, para a onda subir junto com a nota.
      const heard = live && source ? now - (source.outputLatency || 0) : now;
      if (live && !clock) return heard;
      if (lead.held && !held && !ended) {
        rewind(now);
        held = fermata(now + 0.01);
      }
      if (!lead.held && held) {
        const power = Math.min(1, (now - held.since) / 1.6);
        held.stop();
        held = null;
        attack(now + 0.01, power);
        // Depois do ataque, a peça segue do próximo acorde.
        step = Math.min(END, Math.ceil((step + 1) / 8) * 8);
        next = now + (15 / (BPM * lead.pace * paceAt(step))) * 4;
      }
      if (!live) fill(now + 0.12, now, false);
      return heard;
    },
    applaud(wait: number) {
      const buffer = clips?.get(clapSketch.key);
      if (source && master && buffer) playClip(source, buffer, master, source.currentTime + wait, 0.7);
    },
    stop() {
      off();
      clock?.stop();
      clips?.stop();
      source = null;
    },
  };
}
