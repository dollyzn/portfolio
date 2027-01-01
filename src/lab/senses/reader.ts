import type { Model } from "../vision-files";
import { SenseError, type Opening } from "./sense";
import type { Asked, Mask, Point, Told } from "./vision.worker";

export type { Mask, Point };

/** O modelo em uma linha de trabalho deste aparelho: entra imagem, saem pontos. Serve à câmera e à foto. */
export async function openReader(model: Model, { signal, progress }: Pick<Opening, "signal" | "progress">, onSeen: (groups: Point[][]) => void = () => {}, onExtra: (part: number) => void = () => {}) {
  progress(0);
  const worker = new Worker(new URL("./vision.worker.ts", import.meta.url), { type: "module" });
  const ask = (message: Asked, move: Transferable[] = []) => worker.postMessage(message, move);
  let answer: ((told: { groups: Point[][]; mask: Mask | null }) => void) | null = null;
  const stop = () => worker.terminate();
  signal.addEventListener("abort", stop);
  await new Promise<void>((done, fail) => {
    signal.addEventListener("abort", () => fail(signal.reason));
    worker.onerror = () => fail(new SenseError("failed"));
    worker.onmessage = ({ data }: MessageEvent<Told>) => {
      if (data.type === "progress") progress(data.part);
      else if (data.type === "extra") onExtra(data.part);
      else if (data.type === "ready") done();
      else if (data.type === "failed") fail(new SenseError("failed"));
      else if (data.type === "cut") answer?.(data);
      else onSeen(data.groups);
    };
    ask({ type: "load", model });
  }).catch((error) => {
    stop();
    throw error;
  });
  return {
    worker,
    look: (image: ImageBitmap) => ask({ type: "look", image, at: performance.now() }, [image]),
    /** Uma imagem só, com calma: os pontos e o recorte de quem está nela. */
    cut: (image: ImageBitmap) =>
      new Promise<{ groups: Point[][]; mask: Mask | null }>((done) => {
        answer = done;
        ask({ type: "cut", image, at: performance.now() }, [image]);
      }),
    stop,
  };
}
export type Reader = Awaited<ReturnType<typeof openReader>>;
