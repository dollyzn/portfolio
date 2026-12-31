import { flag } from "@/lib/flag";

/** O som do Lab, ligado por padrão. Nada toca antes de uma ação da pessoa. */
export const soundFlag = flag("nsantos:lab-som");

export type Speaker = ReturnType<typeof createSpeaker>;

/**
 * A saída de som de um experimento. Fica muda com a aba escondida e some com a página.
 * O limite segura os picos; mais alto, ele deixa passar a diferença entre fraco e forte.
 */
export function createSpeaker(volume = 0.8, limitAt = -24) {
  let audio: AudioContext | undefined;
  let master: GainNode | undefined;
  const level = () => master && audio && master.gain.setTargetAtTime(soundFlag.read() ? volume : 0, audio.currentTime, 0.04);
  const onHide = () => void (document.hidden ? audio?.suspend() : audio?.resume());
  const unsubscribe = soundFlag.subscribe(level);
  document.addEventListener("visibilitychange", onHide);
  return {
    /** Chamar dentro de um clique, toque ou tecla: antes disso, o navegador não deixa. */
    wake() {
      if (!audio) {
        audio = new AudioContext({ latencyHint: "interactive" });
        const limit = audio.createDynamicsCompressor();
        limit.threshold.value = limitAt;
        limit.connect(audio.destination);
        master = audio.createGain();
        master.gain.value = soundFlag.read() ? volume : 0;
        master.connect(limit);
      }
      if (audio.state === "suspended" && !document.hidden) void audio.resume();
      return { audio, out: master! };
    },
    /** Vazio até a primeira ação. */
    get now() {
      return audio && master && audio.state === "running" ? { audio, out: master } : null;
    },
    stop() {
      unsubscribe();
      document.removeEventListener("visibilitychange", onHide);
      void audio?.close();
      audio = master = undefined;
    },
  };
}

let hiss: AudioBuffer | undefined;
/** Dois segundos de chiado, matéria-prima de vento, água e papel. */
export function hissOf(audio: BaseAudioContext) {
  if (hiss?.sampleRate === audio.sampleRate) return hiss;
  hiss = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = hiss.getChannelData(0);
  for (let at = 0; at < data.length; at++) data[at] = Math.random() * 2 - 1;
  return hiss;
}

/** Um chiado contínuo com filtro, no volume zero: quem chama mexe em `gain` e `filter`. */
export function breeze({ audio, out }: { audio: AudioContext; out: AudioNode }, type: BiquadFilterType, frequency: number, q = 1) {
  const source = audio.createBufferSource();
  source.buffer = hissOf(audio);
  source.loop = true;
  const filter = audio.createBiquadFilter();
  Object.assign(filter, { type });
  filter.frequency.value = frequency;
  filter.Q.value = q;
  const gain = audio.createGain();
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(out);
  source.start();
  return { gain, filter };
}
