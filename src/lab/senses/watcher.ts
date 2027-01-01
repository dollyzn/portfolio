import { onStrain, vitals } from "../audio/vitals";
import type { Model } from "../vision-files";
import { openCamera } from "./media";
import { openReader, type Point, type Reader } from "./reader";
import type { Opening, Sensor } from "./sense";

export type { Point };
export type Watcher = Sensor & { video: HTMLVideoElement; reader: Reader };

/** O modelo não precisa de mais que isto para achar um rosto ou uma mão. Em celular, menos ainda: a mão fica mais perto. */
const WIDTH = { fine: 384, coarse: 256 };
/** O menor tempo entre duas leituras, em ms. O celular divide o mesmo chip entre câmera, desenho e som. */
const PAUSE = { fine: 12, coarse: 45 };
const SLOWEST = 180;

/** Câmera e modelo juntos. A imagem vai para uma linha de trabalho deste aparelho, vira pontos e é descartada. */
export async function openWatcher(model: Model, { signal, progress, lost }: Opening, onSeen: (groups: Point[][], at: number, video: HTMLVideoElement) => void, onExtra?: (part: number) => void): Promise<Watcher> {
  const camera = await openCamera({ signal, lost });
  let reader: Reader | null = null;
  let stopped = false;
  let busy = true;
  let waiting = 0;
  const kind = matchMedia("(pointer: coarse)").matches ? "coarse" : "fine";
  const width = WIDTH[kind];
  let pause = PAUSE[kind];
  let since = 0;
  // Som engasgando: a câmera passa a ler menos vezes, e quem a usa preenche o caminho entre as leituras.
  const unstrain = onStrain(() => (pause = Math.min(SLOWEST, Math.max(40, pause * 1.8))));
  const stop = () => {
    stopped = true;
    unstrain();
    clearTimeout(waiting);
    reader?.stop();
    camera.stop();
  };
  signal.addEventListener("abort", stop);

  reader = await openReader(model, { signal, progress }, (groups) => {
    if (stopped) return;
    busy = false;
    const at = performance.now();
    vitals.readings += (1000 / Math.max(1, at - since) - vitals.readings) * 0.15;
    since = at;
    onSeen(groups, at, camera.video);
  }, onExtra).catch((error) => {
    stop();
    throw error;
  });
  reader.worker.onerror = lost;
  busy = false;

  const { video } = camera;
  let seen = -1;
  const watch = async () => {
    waiting = window.setTimeout(watch, pause);
    if (busy || video.currentTime === seen || !video.videoWidth) return;
    busy = true;
    seen = video.currentTime;
    try {
      const image = await createImageBitmap(video, { resizeWidth: width, resizeHeight: Math.round((width * video.videoHeight) / video.videoWidth), resizeQuality: "low" });
      if (stopped) return image.close();
      reader?.look(image);
    } catch {
      busy = false;
    }
  };
  void watch();
  return { video, reader, stop };
}
