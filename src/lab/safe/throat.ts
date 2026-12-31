import { hissOf, type createSpeaker } from "../audio/speaker";
import type { Said } from "./mood";
import { createPicker, DOOR, TAPE, VOICES } from "./voices";

const OPEN = { cut: 15000, gain: 1 };
/** Quanto o gato baixa a cada clique, e em quanto tempo volta, em segundos. */
/** A gravação do ronronar é bem mais cheia que a dos miados. */
const MOTOR = 0.3;
export const HUSH = { to: 0.12, hold: 0.42, back: 0.3 };

export function createThroat(speaker: ReturnType<typeof createSpeaker>, random: () => number = Math.random) {
  const between = (low: number, high: number) => low + random() * (high - low);
  const pick = createPicker(random);
  /** O timbre deste gato, igual até a página fechar. */
  const own = between(0.95, 1.05);
  let tape: AudioBuffer | undefined;
  let loop: AudioBuffer | undefined;
  let bus: { door: BiquadFilterNode; duck: GainNode; pass: GainNode } | undefined;
  let motor: { gain: GainNode; source: AudioBufferSourceNode } | null = null;
  let through: { cut: number; gain: number } = DOOR[0];
  let gone = false;
  let asked = false;

  const live = () => {
    const now = speaker.now;
    if (!now || gone) return null;
    if (!bus) {
      const door = now.audio.createBiquadFilter();
      door.type = "lowpass";
      door.Q.value = 0.4;
      door.frequency.automationRate = "k-rate";
      door.frequency.value = through.cut;
      const pass = now.audio.createGain();
      pass.gain.value = through.gain;
      const duck = now.audio.createGain();
      door.connect(pass).connect(duck).connect(now.out);
      bus = { door, pass, duck };
    }
    return { audio: now.audio, into: bus.door, bus };
  };
  const pass = (to: { cut: number; gain: number }, slow: number) => {
    through = to;
    const now = live();
    if (!now) return;
    now.bus.door.frequency.setTargetAtTime(to.cut, now.audio.currentTime, slow);
    now.bus.pass.gain.setTargetAtTime(to.gain, now.audio.currentTime, slow);
  };
  /** Um sopro de ruído com começo, fim e cor. */
  const puff = (after: number, { from, to = from, q, loud, rise, fall }: { from: number; to?: number; q: number; loud: number; rise: number; fall: number }) => {
    const now = live();
    if (!now) return;
    const start = now.audio.currentTime + after;
    const source = now.audio.createBufferSource();
    source.buffer = hissOf(now.audio);
    const band = now.audio.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = q;
    band.frequency.automationRate = "k-rate";
    band.frequency.setValueAtTime(from, start);
    band.frequency.linearRampToValueAtTime(to, start + rise + fall);
    const gain = now.audio.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(loud, start + rise);
    gain.gain.exponentialRampToValueAtTime(0.0002, start + rise + fall);
    source.connect(band).connect(gain).connect(now.into);
    source.start(start, random() * 1.2);
    source.stop(start + rise + fall + 0.02);
  };
  /** A almofada da pata: um toque macio e grave, com um fiapo de unha às vezes. */
  const step = (after: number, loud: number) => {
    puff(after, { from: between(210, 330), to: 130, q: 0.8, loud: loud * between(0.7, 1.1), rise: 0.008, fall: between(0.07, 0.11) });
    puff(after + 0.012, { from: between(900, 1500), q: 0.7, loud: loud * 0.16, rise: 0.012, fall: 0.05 });
    if (random() < 0.4) puff(after + between(0.02, 0.04), { from: between(3800, 5200), q: 3, loud: loud * 0.12, rise: 0.002, fall: 0.018 });
  };

  const say = (word: Said, loud = 1) => {
    if (word === "steps") {
      // Quatro patas não batem em compasso.
      let at = 0;
      for (let paw = 0; paw < 7; paw++) {
        step(at, 1.5 * loud);
        at += paw % 2 ? between(0.13, 0.2) : between(0.07, 0.11);
      }
      return;
    }
    if (word === "swat") {
      puff(0, { from: 700, to: 2300, q: 0.9, loud: 0.3 * loud, rise: 0.05, fall: 0.09 });
      return step(0.12, 1.7 * loud);
    }
    if (word === "hiss") return puff(0.06, { from: 3300, to: 2500, q: 0.7, loud: 0.42 * loud, rise: 0.05, fall: between(0.5, 0.75) });
    const now = live();
    if (!now || !tape) return;
    const voice = VOICES[word];
    const take = pick(voice.takes);
    const [from, long] = TAPE[take];
    const rate = own * between(...voice.rate);
    const start = now.audio.currentTime + 0.01;
    const source = now.audio.createBufferSource();
    source.buffer = tape;
    // A mesma tomada nunca sai com a mesma curva: a altura escorrega um pouco no caminho.
    source.playbackRate.setValueAtTime(rate * between(0.985, 1.015), start);
    source.playbackRate.linearRampToValueAtTime(rate * between(0.96, 1.03), start + long / rate);
    const tilt = now.audio.createBiquadFilter();
    tilt.type = "highshelf";
    tilt.frequency.value = 2400;
    tilt.gain.value = between(-7, 1);
    const gain = now.audio.createGain();
    gain.gain.value = voice.loud * loud * between(0.85, 1.05);
    source.connect(tilt).connect(gain).connect(now.into);
    source.start(start, from, long + 0.06);
  };

  return {
    /** Baixa a gravação, uma vez só, depois da primeira ação. Sem ela, o gato fica só com passos e unhas. */
    async load() {
      const now = speaker.now ?? speaker.wake();
      if (asked) return;
      asked = true;
      try {
        const answer = await fetch("/lab/gato/gato.mp3");
        if (!answer.ok) return;
        const whole = await now.audio.decodeAudioData(await answer.arrayBuffer());
        const rate = whole.sampleRate;
        const data = whole.getChannelData(0);
        // O ronronar vira um anel: o fim se mistura ao começo.
        const [from, long] = TAPE.purr;
        const blend = Math.round(0.3 * rate);
        const length = Math.round((long - 0.2) * rate) - blend;
        const at = Math.round((from + 0.1) * rate);
        const ring = new Float32Array(length);
        for (let sample = 0; sample < length; sample++) {
          const mix = Math.min(1, sample / blend);
          ring[sample] = data[at + sample] * Math.sqrt(mix) + (mix < 1 ? data[at + length + sample] * Math.sqrt(1 - mix) : 0);
        }
        loop = now.audio.createBuffer(1, length, rate);
        loop.copyToChannel(ring, 0);
        tape = whole;
      } catch {
        // Sem rede, o cofre continua abrindo pelos cliques.
      }
    },
    say,
    /** De 0 a 1. O ronronar nunca para seco: ele vai embora com o ar. */
    purr(level: number) {
      const now = live();
      if (!now || !loop) return;
      if (level <= 0.01) {
        if (!motor) return;
        const { gain, source } = motor;
        motor = null;
        gain.gain.setTargetAtTime(0, now.audio.currentTime, 0.22);
        source.stop(now.audio.currentTime + 1.6);
        return;
      }
      if (!motor) {
        const source = now.audio.createBufferSource();
        source.buffer = loop;
        source.loop = true;
        source.playbackRate.value = own * between(0.94, 1.02);
        const gain = now.audio.createGain();
        gain.gain.value = 0;
        // Caixa pequena não toca o grave do ronco: o que ela toca sobe, o resto cede lugar.
        const thin = now.audio.createBiquadFilter();
        thin.type = "highpass";
        thin.frequency.value = 85;
        const crisp = now.audio.createBiquadFilter();
        crisp.type = "highshelf";
        crisp.frequency.value = 420;
        crisp.gain.value = 9;
        source.connect(thin).connect(crisp).connect(gain).connect(now.into);
        source.start(0, random() * loop.duration);
        motor = { gain, source };
      }
      motor.gain.gain.setTargetAtTime(level * MOTOR, now.audio.currentTime, 0.35);
    },
    /** Unhas no aço: de duas a cinco passadas, cada uma com três riscos que não andam juntos. */
    scratch(loud = 1) {
      const strokes = 2 + Math.floor(random() * 4);
      let at = 0;
      for (let stroke = 0; stroke < strokes; stroke++) {
        const long = between(0.09, 0.17);
        for (let claw = 0; claw < 3; claw++) puff(at + claw * between(0.004, 0.016), { from: between(480, 760), to: between(900, 1500), q: 2.6, loud: loud * between(0.9, 1.6), rise: 0.03, fall: long });
        puff(at, { from: 190, q: 0.9, loud: loud * 1.3, rise: 0.01, fall: 0.07 });
        at += long + between(0.05, 0.14);
      }
    },
    /** O clique é a pista: na hora dele, o gato se cala. */
    duck() {
      if (!bus || !speaker.now) return;
      const { gain } = bus.duck;
      const now = speaker.now.audio.currentTime;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(HUSH.to, now, 0.008);
      gain.setTargetAtTime(1, now + HUSH.hold, HUSH.back);
    },
    behind(pins: number) {
      pass(DOOR[Math.min(pins, DOOR.length - 1)], 0.2);
    },
    free() {
      pass(OPEN, 0.5);
    },
    stop() {
      gone = true;
      motor?.source.stop();
      motor = null;
    },
  };
}
export type Throat = ReturnType<typeof createThroat>;
