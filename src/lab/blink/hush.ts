import { breeze, hissOf, type createSpeaker } from "../audio/speaker";
import type { Beat, End } from "./path";
import type { Scene } from "./story";

type Sound = { audio: AudioContext; out: AudioNode };
/** Um passo por piscada, em uma escala que nunca chega em casa. */
const STEPS = [50, 57, 56, 53, 58, 57, 62, 61, 65, 64, 62];

/** Uma tecla de piano ao longe, abafada. */
function key({ audio, out }: Sound, pitch: number, wait: number, volume: number, long = 4) {
  const at = audio.currentTime + wait;
  const tone = audio.createBiquadFilter();
  tone.frequency.setValueAtTime(1500, at);
  tone.frequency.exponentialRampToValueAtTime(260, at + long);
  tone.connect(out);
  for (const [ratio, loud] of [[1, 1], [2.003, 0.45], [3.01, 0.2], [4.03, 0.08]]) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume * loud, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + long / ratio ** 0.6);
    gain.connect(tone);
    const string = audio.createOscillator();
    string.frequency.value = 440 * 2 ** ((pitch - 69) / 12) * ratio;
    string.connect(gain);
    string.start(at);
    string.stop(at + long);
  }
}
/** Um toque seco na madeira: o relógio, ou alguém na porta. */
function knock({ audio, out }: Sound, pitch: number, wait: number, volume: number, long: number) {
  const at = audio.currentTime + wait;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
  gain.connect(out);
  const wood = audio.createOscillator();
  wood.type = "triangle";
  wood.frequency.setValueAtTime(pitch * 1.6, at);
  wood.frequency.exponentialRampToValueAtTime(pitch, at + 0.02);
  wood.connect(gain);
  wood.start(at);
  wood.stop(at + long);
}

/** Um pio. */
function chirp({ audio, out }: Sound, pitch: number, wait: number) {
  const at = audio.currentTime + wait;
  const [voice, gain] = [audio.createOscillator(), audio.createGain()];
  voice.frequency.setValueAtTime(pitch, at);
  voice.frequency.exponentialRampToValueAtTime(pitch * 0.72, at + 0.11);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.05, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
  voice.connect(gain).connect(out);
  voice.start(at);
  voice.stop(at + 0.15);
}
/** Uma respiração perto demais: ar que entra curto e sai longo. */
function breath({ audio, out }: Sound, wait: number, volume: number) {
  const at = audio.currentTime + wait;
  const source = audio.createBufferSource();
  source.buffer = hissOf(audio);
  source.loop = true;
  const throat = audio.createBiquadFilter();
  throat.type = "bandpass";
  throat.Q.value = 2.4;
  throat.frequency.setValueAtTime(900, at);
  throat.frequency.linearRampToValueAtTime(1300, at + 0.7);
  throat.frequency.setValueAtTime(760, at + 0.95);
  throat.frequency.linearRampToValueAtTime(420, at + 2.3);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume * 0.7, at + 0.55);
  gain.gain.linearRampToValueAtTime(0, at + 0.82);
  gain.gain.linearRampToValueAtTime(volume, at + 1.15);
  gain.gain.linearRampToValueAtTime(0, at + 2.3);
  source.connect(throat).connect(gain).connect(out);
  source.start(at, Math.random());
  source.stop(at + 2.4);
}
/** O coração: dois golpes graves. */
function pulse({ audio, out }: Sound, volume: number) {
  for (const [wait, part] of [[0, 1], [0.17, 0.62]]) {
    const at = audio.currentTime + 0.02 + wait;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume * part, at + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    const skin = audio.createOscillator();
    skin.frequency.setValueAtTime(78, at);
    skin.frequency.exponentialRampToValueAtTime(48, at + 0.14);
    skin.connect(gain).connect(out);
    skin.start(at);
    skin.stop(at + 0.22);
  }
}
/** O teto do susto: metade do que o aparelho alcança. O que assusta é o contraste com o silêncio, e não o volume. */
export const LOUDEST = 0.5;
/**
 * O grito: um bolo de notas vizinhas que sobe, um golpe grave e ar. Sem agudo acima
 * de 2.600 Hz, que é onde o fone machuca, e com 15 ms de subida em vez de um estalo.
 */
function shriek({ audio, out }: Sound) {
  const at = audio.currentTime + 0.01;
  const gate = audio.createGain();
  gate.gain.setValueAtTime(0, at);
  gate.gain.linearRampToValueAtTime(1, at + 0.015);
  gate.gain.setValueAtTime(1, at + 0.62);
  gate.gain.exponentialRampToValueAtTime(0.001, at + 1.5);
  // A própria curva segura o pico: o que passa daqui já vem limitado.
  const cap = audio.createWaveShaper();
  cap.curve = Float32Array.from({ length: 513 }, (_, step) => Math.tanh((step / 256 - 1) * 2.4) * LOUDEST);
  const soft = audio.createBiquadFilter();
  soft.frequency.value = 2600;
  gate.connect(cap).connect(soft).connect(out);
  const strings = audio.createGain();
  strings.gain.value = 0.14;
  strings.connect(gate);
  for (const pitch of [52, 53, 58.5, 64, 65.3, 70.6, 71.4, 76.7]) {
    const voice = audio.createOscillator();
    voice.type = "sawtooth";
    const hertz = 440 * 2 ** ((pitch - 69) / 12);
    voice.frequency.setValueAtTime(hertz * 0.7, at);
    voice.frequency.exponentialRampToValueAtTime(hertz, at + 0.09);
    voice.frequency.linearRampToValueAtTime(hertz * (1.04 + Math.random() * 0.05), at + 1.4);
    voice.connect(strings);
    voice.start(at);
    voice.stop(at + 1.55);
  }
  const boom = audio.createOscillator();
  boom.frequency.setValueAtTime(96, at);
  boom.frequency.exponentialRampToValueAtTime(38, at + 0.5);
  const weight = audio.createGain();
  weight.gain.value = 0.7;
  boom.connect(weight).connect(gate);
  boom.start(at);
  boom.stop(at + 1.5);
  const air = audio.createBufferSource();
  air.buffer = hissOf(audio);
  const band = audio.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.setValueAtTime(700, at);
  band.frequency.linearRampToValueAtTime(1700, at + 0.3);
  const share = audio.createGain();
  share.gain.value = 0.8;
  air.connect(band).connect(share).connect(gate);
  air.start(at);
  air.stop(at + 1.5);
}

export function createHush(speaker: ReturnType<typeof createSpeaker>) {
  let wind: ReturnType<typeof breeze> | undefined;
  let clock = 0;
  let tock = false;
  let heart = 0;
  let level = 0;
  const place = (scene: Scene) => {
    const sound = speaker.now;
    if (!sound || !wind) return;
    const { currentTime } = sound.audio;
    const outside = scene.place === "field";
    wind.gain.gain.setTargetAtTime(outside ? 0.1 : 0.025, currentTime, 0.05);
    wind.filter.frequency.setTargetAtTime(outside ? 420 : 150, currentTime, 0.05);
    clearInterval(clock);
    if (outside) return;
    clock = window.setInterval(() => {
      if (speaker.now) knock(speaker.now, (tock = !tock) ? 900 : 760, 0, 0.035, 0.05);
    }, 1000);
  };
  return {
    wake(scene: Scene) {
      const sound = speaker.wake();
      if (wind) return;
      wind = breeze(sound, "bandpass", 420, 0.6);
      sound.audio.resume().then(() => place(scene), () => {});
    },
    blink(at: number, scene: Scene) {
      place(scene);
      const sound = speaker.now;
      if (!sound) return;
      key(sound, STEPS[at % STEPS.length], 0.05, 0.22);
      key(sound, STEPS[at % STEPS.length] - 12, 0.05, 0.12);
    },
    /** O fim sem susto. Cada um tem o seu som, e todos descansam no mesmo acorde. */
    end(kind: End) {
      const sound = speaker.now;
      if (!sound) return;
      level = 0;
      if (kind === "guest") for (const wait of [1.6, 2.05, 2.5]) knock(sound, 105, wait, 0.5, 0.16);
      // O ano que passou, em uma subida só.
      if (kind === "year") [50, 54, 57, 62, 66, 69, 74, 78].forEach((pitch, at) => key(sound, pitch, 0.3 + at * 0.19, 0.13, 3));
      // O dia: pássaros, que são só um apito curto caindo.
      if (kind === "dawn" || kind === "straw") for (const [wait, pitch] of [[0.5, 3100], [0.68, 2700], [1.5, 3500], [1.64, 3200], [1.78, 3500], [2.9, 2900]]) chirp(sound, pitch, wait);
      // A louça na mesa.
      if (kind === "tea" || kind === "visit") for (const [wait, pitch] of [[0.5, 2100], [0.62, 2760], [1.5, 2340]]) knock(sound, pitch, wait, 0.09, 0.3);
      for (const pitch of [38, 50, 57, 62, 66]) key(sound, pitch, kind === "guest" ? 4 : 2.2, 0.13, 7);
    },
    /** Segurou os olhos por tempo bastante: uma quinta ao longe, e o coração sossega. */
    settle() {
      const sound = speaker.now;
      if (!sound) return;
      level *= 0.4;
      key(sound, 62, 0, 0.07, 6);
      key(sound, 69, 0.3, 0.06, 6);
    },
    /**
     * A versão com susto. Cada piscada tem o seu som, e o coração aperta com a
     * história. Nas cenas de silêncio some tudo, menos a respiração de alguém.
     */
    dread(scene: Beat, at: number, tension: number) {
      const sound = speaker.now;
      if (!sound || !wind) return;
      place(scene);
      level = tension;
      if (scene.hush) {
        clearInterval(clock);
        wind.gain.gain.setTargetAtTime(0, sound.audio.currentTime, 0.12);
        level = 0;
        if (scene.other !== undefined) breath(sound, 1.4, 0.1);
      } else {
        // Notas graves e vizinhas, sem o consolo do acorde.
        key(sound, 38 - (at % 3), 0.04, 0.16 + tension * 0.1, 5);
        key(sound, 39 - (at % 3) + (at % 2) * 6, 0.05, 0.05 + tension * 0.08, 5);
        if (scene.other !== undefined) knock(sound, 92, 0.25, 0.1 + tension * 0.12, 0.3);
      }
      clearTimeout(heart);
      const beat = () => {
        if (level > 0.25 && speaker.now) pulse(speaker.now, 0.1 + level * 0.22);
        heart = window.setTimeout(beat, 1150 - level * 520);
      };
      heart = window.setTimeout(beat, 700);
    },
    fright() {
      clearInterval(clock);
      clearTimeout(heart);
      const sound = speaker.now;
      if (!sound) return;
      wind?.gain.gain.setTargetAtTime(0, sound.audio.currentTime, 0.02);
      shriek(sound);
      breath(sound, 2.6, 0.07);
    },
    /** Para o que estiver tocando, para trocar de versão. */
    calm() {
      level = 0;
      clearTimeout(heart);
    },
    stop() {
      clearInterval(clock);
      clearTimeout(heart);
    },
  };
}
