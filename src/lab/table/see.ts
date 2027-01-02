import { onStrain, vitals } from "../audio/vitals";
import { openCamera } from "../senses/media";
import type { Opening, Sensor } from "../senses/sense";
import type { Ask, Told } from "./see.worker";
import type { Sight, Thing } from "./track";

/** Quantos pontos a leitura usa, no total. Um objeto do tamanho de uma tampinha ainda tem uns cem. */
const POINTS = 416 * 312;
const PAUSE = { fine: 30, coarse: 55 };

export type Seen = Sight & { width: number; height: number; light: number };
export type Lookout = Sensor & { video: HTMLVideoElement; /** De 0 a 1 na imagem da câmera. */ add(x: number, y: number): Promise<Thing | null>; drop(id: number): void };

/** A câmera parada, olhando a mesa. Cada imagem vira posições em uma linha de trabalho daqui mesmo e é descartada. */
export async function openLookout(opening: Opening, onSeen: (seen: Seen, at: number) => void): Promise<Lookout> {
  const camera = await openCamera(opening, "environment", [1280, 960]);
  const worker = new Worker(new URL("./see.worker.ts", import.meta.url), { type: "module" });
  const ask = (message: Ask, move: Transferable[] = []) => worker.postMessage(message, move);
  let [busy, stopped, timer, seen, since] = [false, false, 0, -1, 0];
  let size = { width: 1, height: 1 };
  let pause = PAUSE[matchMedia("(pointer: coarse)").matches ? "coarse" : "fine"];
  const waiting: ((thing: Thing | null) => void)[] = [];
  const unstrain = onStrain(() => (pause = Math.min(160, pause * 1.6)));
  const stop = () => {
    stopped = true;
    unstrain();
    clearTimeout(timer);
    worker.terminate();
    camera.stop();
    waiting.splice(0).forEach((done) => done(null));
  };
  opening.signal.addEventListener("abort", stop);
  worker.onerror = (why) => (why.preventDefault(), opening.lost());
  worker.onmessage = ({ data }: MessageEvent<Told>) => {
    if (stopped) return;
    if (data.type === "added") return waiting.shift()?.(data.thing);
    busy = false;
    const at = performance.now();
    vitals.readings += (1000 / Math.max(1, at - since) - vitals.readings) * 0.15;
    since = at;
    size = data;
    onSeen({ ...data.sight, width: data.width, height: data.height, light: data.light }, at);
  };
  const { video } = camera;
  const watch = async () => {
    timer = window.setTimeout(watch, pause);
    if (busy || video.currentTime === seen || !video.videoWidth) return;
    busy = true;
    seen = video.currentTime;
    const k = Math.min(1, Math.sqrt(POINTS / (video.videoWidth * video.videoHeight)));
    try {
      const image = await createImageBitmap(video, { resizeWidth: Math.round(video.videoWidth * k), resizeHeight: Math.round(video.videoHeight * k), resizeQuality: "medium" });
      if (stopped) return image.close();
      ask({ type: "look", image, at: performance.now() }, [image]);
    } catch {
      busy = false;
    }
  };
  void watch();
  return {
    video,
    add: (x, y) =>
      new Promise((done) => {
        waiting.push(done);
        ask({ type: "add", x: x * size.width, y: y * size.height });
      }),
    drop: (id) => ask({ type: "drop", id }),
    stop,
  };
}
