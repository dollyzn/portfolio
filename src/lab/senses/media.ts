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

export async function openCamera(opening: Pick<Opening, "signal" | "lost">, facing: "user" | "environment" = "user"): Promise<Camera> {
  const { stream, stop } = await openMedia({ video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } }, opening);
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

export type Microphone = Sensor & { audio: AudioContext; analyser: AnalyserNode };

/** O som cru: sem os filtros de chamada, que tratam sopro como ruído e apagam. */
export async function openMicrophone(opening: Pick<Opening, "signal" | "lost">): Promise<Microphone> {
  const { stream, stop } = await openMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }, opening);
  const audio = new AudioContext();
  const analyser = audio.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.2;
  // Só analisa: não liga em nenhuma saída, então ninguém se ouve de volta.
  audio.createMediaStreamSource(stream).connect(analyser);
  void audio.resume();
  return {
    audio,
    analyser,
    stop() {
      stop();
      void audio.close();
    },
  };
}
