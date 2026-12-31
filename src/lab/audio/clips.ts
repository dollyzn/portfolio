import { inTime } from "./clock";

/** Amostras por segundo dos trechos prontos: sobra para o que passa pelo filtro, com um terço a menos de memória. */
export const CLIP_RATE = 32000;
/** Quantos segundos de som cada leva desenha de uma vez. */
const BATCH = 12;

/** Um trecho a preparar: `draw` cria as vozes começando em `at`. */
export type Sketch = { key: string; seconds: number; draw(out: { audio: BaseAudioContext; out: AudioNode }, at: number): void };

/**
 * Toca as vozes caras uma vez só, fora da hora, e guarda o resultado. Depois, cada
 * trecho custa uma leitura de memória, seja uma nota ou um acorde de doze osciladores.
 */
export function createClips(sketches: readonly Sketch[], rate = CLIP_RATE) {
  const ready = new Map<string, AudioBuffer>();
  let stopped = false;
  const wanted = [...sketches];
  let wake: (() => void)[] = [];

  const batch = async () => {
    const lot: { sketch: Sketch; at: number }[] = [];
    let long = 0;
    while (wanted.length && (!lot.length || long + wanted[0].seconds < BATCH)) {
      const sketch = wanted.shift()!;
      lot.push({ sketch, at: long });
      long += sketch.seconds + 0.02;
    }
    const audio = new OfflineAudioContext(1, Math.ceil(long * rate), rate);
    for (const { sketch, at } of lot) sketch.draw({ audio, out: audio.destination }, at);
    const sheet = (await audio.startRendering()).getChannelData(0);
    for (const { sketch, at } of lot) {
      const from = Math.round(at * rate);
      const data = sheet.slice(from, from + Math.floor(sketch.seconds * rate));
      soften(data, rate);
      const buffer = new AudioBuffer({ length: data.length, sampleRate: rate });
      buffer.copyToChannel(data, 0);
      ready.set(sketch.key, buffer);
    }
  };
  const work = (async () => {
    while (wanted.length && !stopped) {
      await batch();
      wake.forEach((check) => check());
      // Uma folga entre as levas: quem está na tela vem antes.
      await new Promise((done) => setTimeout(done, 8));
    }
  })();
  // Quem espera por um trecho é avisado; aqui o erro só não pode ficar solto.
  work.catch(() => {});

  return {
    get part() {
      return ready.size / Math.max(1, sketches.length);
    },
    get: (key: string) => ready.get(key),
    /** Espera estes trechos. */
    async until(keys: Iterable<string>) {
      const need = [...keys];
      const done = () => need.every((key) => ready.has(key));
      if (done()) return;
      await Promise.race([
        work,
        new Promise<void>((resolve) => {
          const check = () => {
            if (!done()) return;
            wake = wake.filter((other) => other !== check);
            resolve();
          };
          wake.push(check);
        }),
      ]);
    },
    stop() {
      stopped = true;
      ready.clear();
    },
  };
}
export type Clips = ReturnType<typeof createClips>;

/** O começo e o fim de um trecho sempre encostam no zero. */
export function soften(data: Float32Array, rate: number) {
  const [rise, fall] = [Math.min(data.length >> 2, Math.round(rate * 0.0015)), Math.min(data.length >> 2, Math.round(rate * 0.03))];
  for (let at = 0; at < rise; at++) data[at] *= at / rise;
  for (let at = 0; at < fall; at++) data[data.length - 1 - at] *= at / fall;
}

/** Toca um trecho pronto. `cut` cala sem estalo, tenha ele começado ou não. */
export function playClip(audio: BaseAudioContext, buffer: AudioBuffer, to: AudioNode, at: number, volume: number, rate = 1) {
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const gain = audio.createGain();
  gain.gain.value = volume;
  source.connect(gain).connect(to);
  source.onended = () => gain.disconnect();
  const start = inTime(audio, at);
  source.start(start);
  return {
    source,
    gain,
    start,
    cut(fade = 0.05) {
      const now = audio.currentTime;
      if (start > now) return source.stop();
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + fade);
      source.stop(now + fade + 0.01);
    },
  };
}
export type Playing = ReturnType<typeof playClip>;
