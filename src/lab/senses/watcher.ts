import type { Model } from "../vision-files";
import { openCamera } from "./media";
import { SenseError, type Opening, type Sensor } from "./sense";
import type { Asked, Point, Told } from "./vision.worker";

export type { Point };
export type Watcher = Sensor & { video: HTMLVideoElement };

/** O modelo não precisa de mais que isto para achar um rosto ou uma mão. */
const WIDTH = 384;

/** Câmera e modelo juntos. A imagem vai para uma linha de trabalho deste aparelho, vira pontos e é descartada. */
export async function openWatcher(model: Model, { signal, progress, lost }: Opening, onSeen: (groups: Point[][], at: number, video: HTMLVideoElement) => void): Promise<Watcher> {
  const camera = await openCamera({ signal, lost });
  progress(0);
  const worker = new Worker(new URL("./vision.worker.ts", import.meta.url), { type: "module" });
  const ask = (message: Asked, move: Transferable[] = []) => worker.postMessage(message, move);
  let stopped = false;
  let busy = true;
  let waiting = 0;
  const stop = () => {
    stopped = true;
    clearTimeout(waiting);
    worker.terminate();
    camera.stop();
  };
  signal.addEventListener("abort", stop);

  await new Promise<void>((done, fail) => {
    signal.addEventListener("abort", () => fail(signal.reason));
    worker.onerror = () => fail(new SenseError("failed"));
    worker.onmessage = ({ data }: MessageEvent<Told>) => {
      if (data.type === "progress") progress(data.part);
      else if (data.type === "ready") done();
      else if (data.type === "failed") fail(new SenseError("failed"));
      else if (!stopped) {
        busy = false;
        onSeen(data.groups, performance.now(), camera.video);
      }
    };
    ask({ type: "load", model });
  }).catch((error) => {
    stop();
    throw error;
  });
  worker.onerror = lost;
  busy = false;

  const { video } = camera;
  let seen = -1;
  const watch = async () => {
    waiting = window.setTimeout(watch, 12);
    if (busy || video.currentTime === seen || !video.videoWidth) return;
    busy = true;
    seen = video.currentTime;
    try {
      const image = await createImageBitmap(video, { resizeWidth: WIDTH, resizeHeight: Math.round((WIDTH * video.videoHeight) / video.videoWidth), resizeQuality: "low" });
      if (stopped) return image.close();
      ask({ type: "look", image, at: performance.now() }, [image]);
    } catch {
      busy = false;
    }
  };
  void watch();
  return { video, stop };
}
