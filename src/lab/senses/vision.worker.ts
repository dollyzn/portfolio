import { FaceDetector, HandLandmarker } from "@mediapipe/tasks-vision";
import { MODELS, VISION_FILES, VISION_PATH, VISION_SIZES, type Model } from "../vision-files";

export type Point = { x: number; y: number };
/** Rosto: um grupo com olhos, nariz, boca e orelhas. Mãos: um grupo de 21 pontos para cada. De 0 a 1 na imagem. */
export type Told = { type: "progress"; part: number } | { type: "ready" } | { type: "failed" } | { type: "seen"; groups: Point[][] };
export type Asked = { type: "load"; model: Model } | { type: "look"; image: ImageBitmap; at: number };

type Scope = { postMessage(message: Told): void; onmessage: ((event: MessageEvent<Asked>) => void) | null; fetch: typeof fetch };
const scope = self as unknown as Scope;
const tell = (message: Told) => scope.postMessage(message);

// O modelo anuncia que abriu pelo canal de erro. Erro de verdade continua aparecendo.
const report = console.error;
console.error = (...words: unknown[]) => void (String(words[0]).startsWith("INFO:") || report(...words));

let look: ((image: ImageBitmap, at: number) => Point[][]) | undefined;

/** Baixa contando os bytes. O tamanho vem anotado: com compressão, o servidor não informa. */
async function download(url: string, count: (bytes: number) => void) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(url);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const reader = response.body.getReader();
  for (let turn = await reader.read(); !turn.done; turn = await reader.read()) {
    parts.push(turn.value);
    count(turn.value.length);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

async function load(model: Model) {
  const total = VISION_SIZES.program + VISION_SIZES[model];
  let loaded = 0;
  const count = (bytes: number) => {
    loaded += bytes;
    tell({ type: "progress", part: Math.min(1, loaded / total) });
  };
  const [loader, binary] = VISION_FILES.map((file) => `${location.origin}${VISION_PATH}/${file}`);
  const [program, weights] = await Promise.all([download(binary, count), download(MODELS[model], count)]);
  // O pacote pediria o programa outra vez: recebe o que já desceu.
  const real = scope.fetch;
  scope.fetch = (input, init) => (String(input) === binary ? Promise.resolve(new Response(program, { headers: { "Content-Type": "application/wasm" } })) : real(input, init));
  const files = { wasmLoaderPath: loader, wasmBinaryPath: binary };
  // No processador: a placa de vídeo fica para o desenho, e estes modelos são pequenos.
  const baseOptions = { modelAssetBuffer: weights, delegate: "CPU" as const };
  if (model === "face") {
    const detector = await FaceDetector.createFromOptions(files, { baseOptions, runningMode: "VIDEO", minDetectionConfidence: 0.5 });
    look = (image, at) => {
      const faces = detector.detectForVideo(image, at).detections;
      const size = (face: (typeof faces)[number]) => face.boundingBox?.width ?? 0;
      const nearest = faces.toSorted((a, b) => size(b) - size(a))[0];
      return nearest ? [nearest.keypoints.map(({ x, y }) => ({ x, y }))] : [];
    };
  } else {
    const landmarker = await HandLandmarker.createFromOptions(files, { baseOptions, runningMode: "VIDEO", numHands: 2 });
    look = (image, at) => landmarker.detectForVideo(image, at).landmarks.map((hand) => hand.map(({ x, y }) => ({ x, y })));
  }
  scope.fetch = real;
  tell({ type: "ready" });
}

scope.onmessage = async ({ data }) => {
  if (data.type === "load") return load(data.model).catch(() => tell({ type: "failed" }));
  let groups: Point[][] = [];
  try {
    groups = look?.(data.image, data.at) ?? [];
  } finally {
    data.image.close();
    tell({ type: "seen", groups });
  }
};
