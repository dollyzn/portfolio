import { flag } from "@/lib/flag";
import { ceiling } from "./ceiling";
import { countVoices, createSlip, diagnosing, resetVitals, strain, trouble, vitals } from "./vitals";

/** O som do Lab, ligado por padrão. Nada toca antes de uma ação da pessoa. */
export const soundFlag = flag("nsantos:lab-som");

export type Speaker = ReturnType<typeof createSpeaker>;
export type Out = { audio: AudioContext; out: AudioNode };

/** A curva cobre picos de até quatro vezes o limite. */
const REACH = 4;
const curve = Float32Array.from({ length: 4097 }, (_, at) => ceiling((at / 2048 - 1) * REACH));

type Options = {
  /** Música que toca sozinha aceita uns centésimos de atraso em troca de uma fila de som maior, que não falha em celular. */
  roomy?: boolean;
};

/**
 * A saída de som de um experimento. Fica muda com a aba escondida e some com a página.
 * O limite segura os picos; mais alto, ele deixa passar a diferença entre fraco e forte.
 */
export function createSpeaker(volume = 0.8, limitAt = -24, { roomy = false }: Options = {}) {
  let audio: AudioContext | undefined;
  let master: GainNode | undefined;
  let end: AudioNode | undefined;
  let beat = 0;
  const slip = createSlip();
  let strained = -Infinity;
  let missed = 0;
  resetVitals();
  const level = () => master && audio && master.gain.setTargetAtTime(soundFlag.read() ? volume : 0, audio.currentTime, 0.04);
  const onHide = () => void (document.hidden ? audio?.suspend() : audio?.resume());
  const unsubscribe = soundFlag.subscribe(level);
  document.addEventListener("visibilitychange", onHide);
  const listen = () => {
    if (!audio || audio.state !== "running") return slip.reset();
    // Onde o navegador já conta as falhas, vale a conta dele.
    const told = (audio as { playbackStats?: { underrunDuration: number } }).playbackStats?.underrunDuration;
    const lost = told === undefined ? slip.feed(performance.now() / 1000, audio.currentTime, audio.baseLatency) : told - missed;
    if (told !== undefined) missed = told;
    // Os primeiros instantes são a placa abrindo.
    if (!lost || audio.currentTime < 1) return;
    trouble("slip", lost * 1000);
    if (performance.now() - strained < 1500) return;
    strained = performance.now();
    strain();
  };
  return {
    /** Chamar dentro de um clique, toque ou tecla: antes disso, o navegador não deixa. */
    wake(): Out {
      if (!audio) {
        const touch = matchMedia("(pointer: coarse)").matches;
        audio = new AudioContext({ latencyHint: roomy ? (touch ? 0.08 : "balanced") : touch ? 0.03 : "interactive" });
        const limit = audio.createDynamicsCompressor();
        limit.threshold.value = limitAt;
        // O limitador do navegador devolve volume por conta própria e deixa passar o começo de cada pico: a curva segura o resto.
        const shrink = audio.createGain();
        shrink.gain.value = 1 / REACH;
        const cap = audio.createWaveShaper();
        cap.curve = curve;
        limit.connect(shrink).connect(cap).connect(audio.destination);
        end = cap;
        master = audio.createGain();
        master.gain.value = soundFlag.read() ? volume : 0;
        master.connect(limit);
        vitals.audio = audio;
        if (diagnosing()) {
          countVoices(audio);
          vitals.taps = { before: audio.createAnalyser(), after: audio.createAnalyser() };
          limit.connect(vitals.taps.before);
          cap.connect(vitals.taps.after);
        }
        beat = window.setInterval(listen, 60);
      }
      if (audio.state === "suspended" && !document.hidden) void audio.resume();
      return { audio, out: master! };
    },
    /** Vazio até a primeira ação. */
    get now() {
      return audio && master && audio.state === "running" ? { audio, out: master } : null;
    },
    /** O último ponto antes da caixa, já com o limite: é dali que se grava. */
    get end() {
      return end;
    },
    stop() {
      unsubscribe();
      clearInterval(beat);
      document.removeEventListener("visibilitychange", onHide);
      void audio?.close();
      audio = master = end = undefined;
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
export function breeze({ audio, out }: Out, type: BiquadFilterType, frequency: number, q = 1) {
  const source = audio.createBufferSource();
  source.buffer = hissOf(audio);
  source.loop = true;
  const filter = audio.createBiquadFilter();
  Object.assign(filter, { type });
  filter.frequency.value = frequency;
  // Um valor por bloco basta: recalcular o filtro a cada amostra custa caro e não se ouve.
  filter.frequency.automationRate = "k-rate";
  filter.Q.value = q;
  const gain = audio.createGain();
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(out);
  source.start();
  return { gain, filter };
}
