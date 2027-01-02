import { needSafety, SenseError, type Opening, type Sensor } from "./sense";

async function openMedia(constraints: MediaStreamConstraints, { signal, lost }: Pick<Opening, "signal" | "lost">) {
  needSafety();
  if (!navigator.mediaDevices?.getUserMedia) throw new SenseError("missing");
  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  const stop = () => stream.getTracks().forEach((track) => track.stop());
  // A pessoa pode ter saído com o pedido de permissão ainda aberto.
  if (signal.aborted) {
    stop();
    throw signal.reason;
  }
  signal.addEventListener("abort", stop);
  for (const track of stream.getTracks()) track.addEventListener("ended", lost);
  return { stream, stop };
}

export type Camera = Sensor & { video: HTMLVideoElement };

export async function openCamera(opening: Pick<Opening, "signal" | "lost">, facing: "user" | "environment" = "user", [width, height] = [640, 480]): Promise<Camera> {
  const { stream, stop } = await openMedia({ video: { facingMode: facing, width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30 } } }, opening);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
    await video.play();
  } catch (error) {
    stop();
    throw error;
  }
  return {
    video,
    stop() {
      stop();
      video.srcObject = null;
    },
  };
}

export type Microphone = Sensor & { audio: AudioContext; analyser: AnalyserNode; source: AudioNode; stream: MediaStream };
/** Os filtros de uma chamada: sem o primeiro, cada um ouviria a própria voz voltar da caixa do outro. */
export const CALL_FILTERS = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

/** O som cru: sem os filtros de chamada, que tratam sopro como ruído e apagam. */
export async function openMicrophone(opening: Pick<Opening, "signal" | "lost">, filters: MediaTrackConstraints = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }): Promise<Microphone> {
  const { stream, stop } = await openMedia({ audio: filters }, opening);
  const audio = new AudioContext();
  const analyser = audio.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.2;
  // Só analisa: não liga em nenhuma saída, então ninguém se ouve de volta.
  const source = audio.createMediaStreamSource(stream);
  source.connect(analyser);
  void audio.resume();
  return {
    audio,
    analyser,
    source,
    stream,
    stop() {
      stop();
      void audio.close();
    },
  };
}

/** O microfone entregue em pedaços, sem perder nenhum: serve para gravar. */
export async function openEar(opening: Pick<Opening, "signal" | "lost">, onBlock: (block: Float32Array, rate: number) => void, filters?: MediaTrackConstraints): Promise<Microphone> {
  const mic = await openMicrophone(opening, filters);
  try {
    await mic.audio.audioWorklet.addModule("/lab/ouvido.js");
  } catch (error) {
    mic.stop();
    throw error;
  }
  if (opening.signal.aborted) {
    mic.stop();
    throw opening.signal.reason;
  }
  const ear = new AudioWorkletNode(mic.audio, "ouvido", { numberOfOutputs: 0 });
  ear.port.onmessage = ({ data }: MessageEvent<Float32Array>) => onBlock(data, mic.audio.sampleRate);
  mic.source.connect(ear);
  return {
    ...mic,
    stop() {
      ear.port.onmessage = null;
      mic.stop();
    },
  };
}
