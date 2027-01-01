import { FaceDetector, FaceLandmarker, HandLandmarker, ImageSegmenter, PoseLandmarker } from "@mediapipe/tasks-vision";
import { girthIn } from "../shadows/silhouette";
import { palmOf } from "../shadows/hands";
import { unpackHalf } from "./half";
import { MODELS, VISION_FILES, VISION_PATH, VISION_SIZES, type Model } from "../vision-files";

export type Point = { x: number; y: number; /** Só no retrato: a profundidade, na mesma medida de x. Negativa é mais perto. */ z?: number; /** Só no corpo: de 0 a 1, o quanto este ponto está mesmo na imagem. */ seen?: number };
/** Rosto: um grupo com olhos, nariz, boca e orelhas. Mãos: um grupo de 21 pontos para cada. De 0 a 1 na imagem. Olhos: um ponto só, com o quanto cada pálpebra fechou. Careta: seis pares de medidas, na ordem de `rawOf`. Corpo: um grupo de 33 pontos. Sombra: para cada mão, os 21 pontos, os mesmos 21 em metros e a largura dos seis pedaços dela, com 0 onde não deu para medir. */
/** O que o recorte separa, nesta ordem. De 0 a 1 em cada ponto. */
export const PARTS = ["back", "hair", "skin", "face", "cloth", "other"] as const;
export type Mask = { width: number; height: number } & Record<(typeof PARTS)[number], Float32Array>;
export type Told = { type: "progress"; part: number } | { type: "extra"; part: number } | { type: "ready" } | { type: "failed" } | { type: "seen"; groups: Point[][] } | { type: "cut"; groups: Point[][]; mask: Mask | null };
export type Asked = { type: "load"; model: Model } | { type: "look" | "cut"; image: ImageBitmap; at: number };

type Scope = { postMessage(message: Told): void; onmessage: ((event: MessageEvent<Asked>) => void) | null; fetch: typeof fetch };
const scope = self as unknown as Scope;
const tell = (message: Told) => scope.postMessage(message);

// O modelo anuncia que abriu pelo canal de erro. Erro de verdade continua aparecendo.
const report = console.error;
console.error = (...words: unknown[]) => void (String(words[0]).startsWith("INFO:") || report(...words));

let cut: ((image: ImageBitmap) => Promise<Mask | null>) | undefined;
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
  const [first, second] = MODELS[model] as readonly string[];
  let loaded = 0;
  const count = (bytes: number) => {
    loaded += bytes;
    tell({ type: "progress", part: Math.min(1, loaded / total) });
  };
  const [loader, binary] = VISION_FILES.map((file) => `${location.origin}${VISION_PATH}/${file}`);
  const [program, weights] = await Promise.all([download(binary, count), download(first, count)]);
  // O pacote pediria o programa outra vez: recebe o que já desceu.
  const real = scope.fetch;
  scope.fetch = (input, init) => (String(input) === binary ? Promise.resolve(new Response(program, { headers: { "Content-Type": "application/wasm" } })) : real(input, init));
  const files = { wasmLoaderPath: loader, wasmBinaryPath: binary };
  if (model === "face") {
    const detector = await FaceDetector.createFromOptions(files, { baseOptions: { modelAssetBuffer: weights, delegate: "CPU" }, runningMode: "VIDEO", minDetectionConfidence: 0.5 });
    look = (image, at) => {
      const faces = detector.detectForVideo(image, at).detections;
      const size = (face: (typeof faces)[number]) => face.boundingBox?.width ?? 0;
      const nearest = faces.toSorted((a, b) => size(b) - size(a))[0];
      return nearest ? [nearest.keypoints.map(({ x, y }) => ({ x, y }))] : [];
    };
  } else if (model === "eyes") {
    const landmarker = await FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: weights, delegate: "CPU" }, runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true });
    look = (image, at) => {
      const face = landmarker.detectForVideo(image, at).faceBlendshapes[0]?.categories;
      const shut = (name: string) => face?.find(({ categoryName }) => categoryName === name)?.score ?? 0;
      return face ? [[{ x: shut("eyeBlinkLeft"), y: shut("eyeBlinkRight") }]] : [];
    };
  } else if (model === "grimace") {
    const landmarker = await FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: weights, delegate: "CPU" }, runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true });
    look = (image, at) => {
      const { faceBlendshapes, faceLandmarks } = landmarker.detectForVideo(image, at);
      const [face, points] = [faceBlendshapes[0]?.categories, faceLandmarks[0]];
      if (!face || !points) return [];
      const of = (...names: string[]) => face.reduce((sum, { categoryName, score }) => sum + (names.includes(categoryName) ? score : 0), 0) / names.length;
      const [one, other] = [points[33], points[263]];
      return [
        [
          { x: of("jawOpen"), y: of("mouthSmileLeft", "mouthSmileRight", "mouthStretchLeft", "mouthStretchRight") * 2 },
          { x: of("mouthPucker"), y: of("browInnerUp", "browOuterUpLeft", "browOuterUpRight") },
          { x: of("browDownLeft", "browDownRight"), y: 0 },
          { x: of("eyeBlinkLeft"), y: of("eyeBlinkRight") },
          // A imagem vem sem espelhar: no espelho, a cabeça cai para o outro lado.
          { x: -Math.atan2((other.y - one.y) * image.height, (other.x - one.x) * image.width), y: 0 },
          { x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 },
        ],
      ];
    };
  } else if (model === "portrait") {
    const landmarker = await FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: weights, delegate: "CPU" }, runningMode: "VIDEO", numFaces: 1 });
    // O recorte só é usado na hora do retrato: desce depois, sem segurar a câmera.
    const segmenter = (async () => {
      let got = 0;
      const packed = await download(second, (bytes) => tell({ type: "extra", part: Math.min(0.99, (got += bytes) / VISION_SIZES.parts) }));
      // O pacote busca o programa de novo para cada modelo: recebe o que já desceu.
      const answer = scope.fetch;
      scope.fetch = (input, init) => (String(input) === binary ? Promise.resolve(new Response(program, { headers: { "Content-Type": "application/wasm" } })) : answer(input, init));
      const opened = await ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetBuffer: unpackHalf(packed), delegate: "CPU" }, runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false });
      scope.fetch = answer;
      tell({ type: "extra", part: 1 });
      return opened;
    })();
    // Sem ele o rosto ainda sai; quem espera pelo recorte recebe vazio.
    segmenter.catch(() => tell({ type: "extra", part: 1 }));
    look = (image, at) => landmarker.detectForVideo(image, at).faceLandmarks.map((face) => face.map(({ x, y, z }) => ({ x, y, z })));
    cut = async (image) => {
      const result = (await segmenter).segment(image);
      const masks = result.confidenceMasks;
      const told = masks?.length === PARTS.length ? ({ width: masks[0].width, height: masks[0].height, ...Object.fromEntries(PARTS.map((part, at) => [part, masks[at].getAsFloat32Array().slice()])) } as Mask) : null;
      result.close();
      return told;
    };
  } else if (model === "body") {
    const open = (delegate: "GPU" | "CPU") => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: weights.slice(), delegate }, runningMode: "VIDEO", numPoses: 1, minTrackingConfidence: 0.4 });
    const landmarker = await open("GPU").catch(() => open("CPU"));
    look = (image, at) => landmarker.detectForVideo(image, at).landmarks.map((body) => body.map(({ x, y, visibility }) => ({ x, y, seen: visibility })));
  } else {
    const open = (delegate: "GPU" | "CPU") => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: weights.slice(), delegate }, runningMode: "VIDEO", numHands: 2, minHandPresenceConfidence: 0.3, minTrackingConfidence: 0.3 });
    // Mão que rege é rápida: na placa de vídeo a leitura sai três vezes mais vezes por segundo. Sem ela, o processador dá conta.
    const landmarker = await open("GPU").catch(() => open("CPU"));
    look = (image, at) => landmarker.detectForVideo(image, at).landmarks.map((hand) => hand.map(({ x, y }) => ({ x, y })));
    if (model === "shade") {
      const sheet = new OffscreenCanvas(1, 1);
      const paint = sheet.getContext("2d", { willReadFrequently: true })!;
      let turn = 0;
      look = (image, at) => {
        const { landmarks, worldLandmarks } = landmarker.detectForVideo(image, at);
        // A largura dos dedos não muda: medir de vez em quando basta.
        const measure = landmarks.length > 0 && turn++ % 4 === 0;
        if (measure) {
          Object.assign(sheet, { width: image.width, height: image.height });
          paint.drawImage(image, 0, 0);
        }
        const picture = measure ? paint.getImageData(0, 0, image.width, image.height) : null;
        return landmarks.map((hand, which) => {
          const spots = hand.map(({ x, y }) => ({ x: x * image.width, y: y * image.height }));
          const girth = picture ? girthIn(picture, spots, palmOf(spots)) : Array<null>(6).fill(null);
          return [...hand.map(({ x, y }) => ({ x, y })), ...worldLandmarks[which].map(({ x, y, z }) => ({ x, y, z })), ...girth.map((wide) => ({ x: wide ?? 0, y: 0 }))];
        });
      };
    }
  }
  scope.fetch = real;
  // A primeira leitura prepara a placa de vídeo e leva segundos: melhor agora, com o aviso de carregando na tela.
  const blank = new OffscreenCanvas(64, 48);
  blank.getContext("2d")!.fillRect(0, 0, 64, 48);
  const image = blank.transferToImageBitmap();
  look(image, 0);
  image.close();
  tell({ type: "ready" });
}

scope.onmessage = async ({ data }) => {
  if (data.type === "load") return load(data.model).catch(() => tell({ type: "failed" }));
  let groups: Point[][] = [];
  let mask: Mask | null = null;
  try {
    groups = look?.(data.image, data.at) ?? [];
    if (data.type === "cut") mask = (await cut?.(data.image).catch(() => null)) ?? null;
  } finally {
    data.image.close();
    tell(data.type === "cut" ? { type: "cut", groups, mask } : { type: "seen", groups });
  }
};
