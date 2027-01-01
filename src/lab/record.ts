/** O formato que este navegador grava. Vazio, ele não grava vídeo e a imagem continua valendo. */
const KINDS = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"] as const;
export const videoKind = () => (typeof MediaRecorder === "undefined" || !("captureStream" in HTMLCanvasElement.prototype) ? null : (KINDS.find((kind) => MediaRecorder.isTypeSupported(kind)) ?? null));
/** O vídeo mais longo, em segundos. */
export const LONGEST = 10;

/**
 * Filma um quadro, aqui mesmo, com o som do experimento junto. Entra no vídeo só o que foi
 * desenhado nele: no Teatro de sombras, por exemplo, a imagem da câmera nunca passa por ali.
 */
export function film(canvas: HTMLCanvasElement, sound: { audio: AudioContext; end: AudioNode } | null, done: (blob: Blob | null) => void) {
  const kind = videoKind();
  if (!kind) return null;
  const stream = canvas.captureStream(30);
  const tap = sound?.audio.createMediaStreamDestination();
  if (sound && tap) {
    sound.end.connect(tap);
    for (const track of tap.stream.getAudioTracks()) stream.addTrack(track);
  }
  const recorder = new MediaRecorder(stream, { mimeType: kind, videoBitsPerSecond: 6_000_000 });
  const parts: Blob[] = [];
  let thrown = false;
  const clean = () => {
    clearTimeout(limit);
    if (sound && tap) sound.end.disconnect(tap);
    for (const track of stream.getTracks()) track.stop();
  };
  recorder.ondataavailable = ({ data }) => void (data.size && parts.push(data));
  recorder.onstop = () => {
    clean();
    if (!thrown) done(parts.length ? new Blob(parts, { type: kind.split(";")[0] }) : null);
  };
  recorder.onerror = () => void (clean(), done(null));
  recorder.start(500);
  const limit = setTimeout(() => recorder.state !== "inactive" && recorder.stop(), LONGEST * 1000);
  return {
    stop: () => void (recorder.state !== "inactive" && recorder.stop()),
    /** Saiu da página: joga fora. */
    cancel() {
      thrown = true;
      if (recorder.state !== "inactive") recorder.stop();
    },
  };
}
export type Film = NonNullable<ReturnType<typeof film>>;
