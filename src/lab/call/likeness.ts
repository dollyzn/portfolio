import { sit } from "../oneline/portrait";
import { steady, unlens } from "../oneline/steady";
import type { Point } from "../senses/reader";
import type { Watcher } from "../senses/watcher";
import type { Portrait } from "./points";

/** Um retrato de quem está na câmera, feito inteiro neste aparelho. `frames` são os últimos rostos vistos: deles sai um sem tremor e de olho aberto. */
export async function likenessOf({ video, reader }: Watcher, frames: readonly Point[][], signal: AbortSignal): Promise<Portrait | null> {
  const image = await createImageBitmap(video);
  const { groups, mask } = await reader.cut(await createImageBitmap(image));
  const face = groups[0] ?? frames.at(-1);
  const who = face && sit(image, unlens(steady(frames, face), image.width, image.height), mask, true);
  image.close();
  if (!who || who.kind !== "face" || signal.aborted) return null;
  return new Promise((done) => {
    const worker = new Worker(new URL("./sketcher.worker.ts", import.meta.url), { type: "module" });
    const end = (made: Portrait | null) => {
      worker.terminate();
      done(made);
    };
    signal.addEventListener("abort", () => end(null));
    worker.onerror = () => end(null);
    worker.onmessage = ({ data }: MessageEvent<Portrait>) => end(data.force.length > 40 ? data : null);
    worker.postMessage(who.scene);
  });
}
