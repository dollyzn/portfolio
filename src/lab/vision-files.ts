/** A versão do pacote faz parte do endereço: os arquivos podem ficar guardados no navegador para sempre. */
export const VISION_VERSION = "1.5.0";
export const VISION_PATH = `/lab/visao/${VISION_VERSION}`;
/** O programa que roda os modelos. O pacote traz outros, que o site não usa. */
export const VISION_FILES = ["vision_wasm_internal.js", "vision_wasm_internal.wasm"] as const;
/** Em bytes, já descompactados: é o que dá a porcentagem do download. */
export const VISION_SIZES = { program: 13_793_926, face: 229_746, hand: 7_819_105, shade: 7_819_105, eyes: 3_758_596, grimace: 3_758_596, body: 5_777_746, portrait: 3_758_596, parts: 8_251_634 } as const;
/** Quase todos usam um arquivo só. O retrato abre com os pontos do rosto, e o que separa cabelo, pele e roupa desce enquanto a pessoa se ajeita. */
export const MODELS = { face: ["/lab/modelos/rosto.tflite"], hand: ["/lab/modelos/mao.task"], shade: ["/lab/modelos/mao.task"], eyes: ["/lab/modelos/olhos.task"], grimace: ["/lab/modelos/olhos.task"], body: ["/lab/modelos/corpo.task"], portrait: ["/lab/modelos/olhos.task", "/lab/modelos/partes.bin"] } as const;
export type Model = keyof typeof MODELS;
