import { inTime } from "./clock";
import type { Out } from "./speaker";
import { FREE, HIGHEST, LOWEST, REEL, strokeOf } from "./strings";

/** O crédito que a licença pede (CC BY 3.0), igual em qualquer língua. */
export const PIANO_CREDIT = "Salamander Grand Piano, Alexander Holm, CC BY 3.0";
const RATE = 32000;

let reel: Promise<Map<string, AudioBuffer>> | null = null;
let heard = 0;
const watchers = new Set<(part: number) => void>();
const tell = (part: number) => {
  heard = part;
  watchers.forEach((watch) => watch(part));
};

async function fetchReel() {
  const answer = await fetch("/lab/piano/piano.mp3");
  if (!answer.ok || !answer.body) throw new Error("piano");
  const size = Number(answer.headers.get("content-length")) || 1_224_864;
  const reader = answer.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    tell(Math.min(0.96, ((got += value.length) / size) * 0.96));
  }
  const whole = new Uint8Array(got);
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  const tape = (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(whole.buffer)).getChannelData(0);
  const ready = new Map<string, AudioBuffer>();
  for (const [note, layer, from, long] of REEL) {
    // Cada navegador corta o MP3 em um ponto um pouco diferente: o ataque é achado na escuta.
    const start = Math.round((from - 0.03) * RATE);
    let peak = 0;
    for (let index = start; index < start + RATE * 0.4; index++) peak = Math.max(peak, Math.abs(tape[index]));
    let hit = start;
    while (Math.abs(tape[hit]) < peak * 0.02 && hit < start + RATE * 0.12) hit++;
    const data = tape.slice(Math.max(0, hit - 24), Math.min(tape.length, hit + Math.round((long - 0.05) * RATE)));
    for (let index = 0; index < 16; index++) data[index] *= index / 16;
    const buffer = new AudioBuffer({ length: data.length, sampleRate: RATE });
    buffer.copyToChannel(data, 0);
    ready.set(`${note}-${layer}`, buffer);
  }
  tell(1);
  return ready;
}
/** Baixa o piano uma vez por visita. Chamar ao abrir o experimento: baixar não faz som. */
export function loadPiano(onPart?: (part: number) => void) {
  if (onPart) {
    watchers.add(onPart);
    onPart(heard);
  }
  reel ??= fetchReel().catch((error) => {
    reel = null;
    throw error;
  });
  return reel.finally(() => onPart && watchers.delete(onPart));
}

type Voice = { note: number; source: AudioBufferSourceNode; gain: GainNode; start: number; level: number; let: boolean; ghost: boolean };

/** Um piano tocável: responde à força, tem pedal e deixa as outras cordas soarem junto. */
export function createPiano({ audio, out }: Out, buffers: Map<string, AudioBuffer>, { most = matchMedia("(pointer: coarse)").matches ? 26 : 44 } = {}) {
  let voices: Voice[] = [];
  let pressed = false;
  const desk = audio.createGain();
  desk.connect(out);

  const fade = (voice: Voice, at: number, long: number) => {
    voice.let = true;
    voice.gain.gain.cancelScheduledValues(at);
    voice.gain.gain.setTargetAtTime(0, at, long / 4);
    try {
      voice.source.stop(at + long * 1.6);
    } catch {}
  };
  const sound = (note: number, force: number, at: number, ghost: boolean) => {
    const { key, rate, volume, bright } = strokeOf(note, force);
    const buffer = buffers.get(key);
    if (!buffer) return;
    // Sem vaga, sai a corda que simpatizou ou a mais velha: a que menos se nota.
    if (voices.length >= most) {
      const oldest = voices.find((voice) => voice.ghost) ?? voices.find((voice) => voice.let) ?? voices[0];
      voices = voices.filter((voice) => voice !== oldest);
      fade(oldest, audio.currentTime, 0.04);
    }
    const start = inTime(audio, at);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const tone = audio.createBiquadFilter();
    tone.type = "lowpass";
    tone.Q.value = 0.3;
    tone.frequency.value = bright;
    const gain = audio.createGain();
    if (ghost) {
      // A corda que ninguém tocou acorda devagar.
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume * 0.35, start + 0.18);
    } else gain.gain.value = volume;
    // Graves à esquerda, agudos à direita, como quem está sentado ao piano.
    const seat = audio.createStereoPanner();
    seat.pan.value = Math.max(-0.55, Math.min(0.55, (note - 64) / 48));
    source.connect(tone).connect(gain).connect(seat).connect(desk);
    const voice: Voice = { note, source, gain, start, level: volume, let: false, ghost };
    source.onended = () => {
      seat.disconnect();
      voices = voices.filter((one) => one !== voice);
    };
    source.start(start);
    voices.push(voice);
  };
  const api = {
    out: desk,
    get held() {
      return pressed;
    },
    get busy() {
      return voices.length;
    },
    strike(note: number, force: number, at = audio.currentTime) {
      if (note < LOWEST || note > HIGHEST) return;
      for (const voice of voices) if (voice.note === note && !voice.ghost) fade(voice, Math.max(at, audio.currentTime), 0.09);
      sound(note, force, at, false);
      // Com o pedal embaixo, as cordas livres da oitava e da quinta de cima soam junto.
      if (pressed && note < 76 && force > 0.25) for (const above of [12, 19]) sound(note + above, force * 0.3, at + 0.01, true);
    },
    release(note: number, at = audio.currentTime) {
      for (const voice of voices) {
        if (voice.note !== note || voice.let || voice.start > at + 0.001) continue;
        voice.let = true;
        if (!pressed && note < FREE) fade(voice, Math.max(at, audio.currentTime), note < 48 ? 0.34 : 0.2);
      }
    },
    /** Uma nota com hora para acabar, para quem toca sozinho. */
    play(note: number, force: number, at: number, long: number) {
      api.strike(note, force, at);
      const voice = voices[voices.length - 1];
      if (!voice || voice.note !== note || note >= FREE) return;
      voice.let = true;
      const end = Math.max(at, audio.currentTime) + long;
      voice.gain.gain.setTargetAtTime(0, end, 0.07);
      voice.source.stop(end + 0.6);
    },
    pedal(down: boolean) {
      if (down === pressed) return;
      pressed = down;
      if (down) return;
      for (const voice of voices) if ((voice.let || voice.ghost) && voice.note < FREE) fade(voice, audio.currentTime, 0.3);
    },
    hush(long = 0.25) {
      for (const voice of voices) fade(voice, audio.currentTime, long);
    },
  };
  return api;
}
export type Piano = ReturnType<typeof createPiano>;
