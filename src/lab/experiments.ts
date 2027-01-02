import type { AppPath } from "@/i18n/routing";

export const SENSES = ["camera", "motion", "microphone", "location", "none"] as const;
export type SenseId = (typeof SENSES)[number];

type Experiment = {
  id: string;
  path: AppPath & `/lab/${string}`;
  sense: SenseId;
  /** Um segundo sensor, que soma mas não é o principal. */
  also?: SenseId;
  sound?: boolean;
  /** Precisa de gráficos 3D para abrir. */
  deep?: boolean;
  /** Para duas pessoas ou dois aparelhos: `best` é onde ele foi feito para isso, e `can`, onde é um extra. */
  pair?: "best" | "can";
  /** Duas pessoas conversando de um jeito estranho. */
  talk?: boolean;
  /** Tem o raio X: mostra, ao vivo, o que acontece por baixo. */
  xray?: boolean;
};

/**
 * Na ordem da galeria, que também é a do botão de próximo: os mais fortes primeiro, e
 * vizinhos com cor, sentido e ritmo diferentes. O endereço em português é o nome do arquivo interno.
 */
export const EXPERIMENTS = [
  { id: "paper", path: "/lab/papel-vivo", sense: "camera", sound: true, deep: true, xray: true },
  { id: "fire", path: "/lab/fogueira", sense: "none", sound: true, deep: true, talk: true },
  { id: "table", path: "/lab/mesa-de-som", sense: "camera", sound: true, deep: true, xray: true },
  { id: "fireflies", path: "/lab/vaga-lumes", sense: "none", sound: true, pair: "best", xray: true },
  { id: "call", path: "/lab/chamada-desenhada", sense: "camera", also: "microphone", sound: true, pair: "best", talk: true, xray: true },
  { id: "beacon", path: "/lab/farol", sense: "none", also: "microphone", sound: true, deep: true, pair: "best", talk: true },
  { id: "shadows", path: "/lab/teatro-de-sombras", sense: "camera", also: "motion", sound: true, deep: true, pair: "can", xray: true },
  { id: "pane", path: "/lab/mesmo-vidro", sense: "none", sound: true, deep: true, pair: "best", talk: true },
  { id: "crickets", path: "/lab/grilos", sense: "microphone", sound: true, pair: "best", talk: true, xray: true },
  { id: "vinyl", path: "/lab/disco-desenhado", sense: "none", sound: true },
  { id: "living", path: "/lab/coisas-com-vida", sense: "camera", also: "microphone", sound: true, xray: true },
  { id: "quiet", path: "/lab/nao-faca-nada", sense: "none", sound: true },
  { id: "oneline", path: "/lab/retrato-de-uma-linha", sense: "camera", sound: true },
  { id: "pong", path: "/lab/pingue-pongue-no-escuro", sense: "motion", sound: true, pair: "best" },
  { id: "train", path: "/lab/trem-da-madrugada", sense: "none", sound: true, deep: true, xray: true },
  { id: "cans", path: "/lab/telefone-de-lata", sense: "microphone", sound: true, pair: "best", talk: true },
  { id: "domino", path: "/lab/domino", sense: "none", sound: true, deep: true },
  { id: "faces", path: "/lab/caretas", sense: "camera", sound: true, deep: true },
  { id: "kintsugi", path: "/lab/kintsugi", sense: "none", sound: true, deep: true },
  { id: "blink", path: "/lab/nao-pisque", sense: "camera", sound: true },
  { id: "torch", path: "/lab/lanterna", sense: "none", also: "motion", sound: true, deep: true, pair: "best" },
  { id: "window", path: "/lab/janela", sense: "camera", sound: true, deep: true },
  { id: "pond", path: "/lab/duas-janelas", sense: "none", sound: true, deep: true, pair: "can", xray: true },
  { id: "whistle", path: "/lab/assobio", sense: "microphone", sound: true },
  { id: "floor", path: "/lab/da-sala-a-pista", sense: "none", sound: true, deep: true },
  { id: "body", path: "/lab/corpo-na-pista", sense: "camera", also: "motion", sound: true },
  { id: "duet", path: "/lab/piano-a-dois", sense: "none", sound: true, pair: "best" },
  { id: "slit", path: "/lab/camera-do-tempo", sense: "camera", sound: true, deep: true },
  { id: "fold", path: "/lab/origami", sense: "none", sound: true },
  { id: "sky", path: "/lab/ceu-de-agora", sense: "location", also: "motion", sound: true },
  { id: "booth", path: "/lab/cabine", sense: "none", sound: true },
  { id: "band", path: "/lab/banda-de-uma-voz", sense: "microphone", sound: true },
  { id: "glass", path: "/lab/bilhete-no-vidro", sense: "none", also: "microphone", sound: true, deep: true, pair: "can" },
  { id: "liquid", path: "/lab/liquido", sense: "motion", sound: true, deep: true },
  { id: "letters", path: "/lab/letras-com-peso", sense: "none", sound: true },
  { id: "conductor", path: "/lab/maestro", sense: "camera", sound: true },
  { id: "reply", path: "/lab/piano-que-responde", sense: "none", sound: true },
  { id: "breath", path: "/lab/sopro", sense: "microphone", sound: true },
  { id: "typing", path: "/lab/digital-do-teclado", sense: "none", sound: true, deep: true },
  { id: "antipode", path: "/lab/outro-lado-do-mundo", sense: "location", sound: true, deep: true },
  { id: "colour", path: "/lab/cor-do-mundo", sense: "camera", sound: true },
  { id: "safe", path: "/lab/cofre", sense: "motion", sound: true },
] as const satisfies readonly Experiment[];

export type ExperimentId = (typeof EXPERIMENTS)[number]["id"];

/** Os sentidos que um experimento usa, o principal primeiro. */
export const sensesOf = (one: Experiment) => [one.sense, ...(one.also ? [one.also] : [])];

export const slugOf = (path: string) => path.slice("/lab/".length);
export const experimentAt = (slug: string) => EXPERIMENTS.find(({ path }) => slugOf(path) === slug);

/** Depois do último vem o primeiro. */
export const nextOf = (id: ExperimentId) => EXPERIMENTS[(EXPERIMENTS.findIndex((one) => one.id === id) + 1) % EXPERIMENTS.length];
