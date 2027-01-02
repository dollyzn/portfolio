import { createTable, type Sight, type Thing } from "./track";

export type Ask = { type: "look"; image: ImageBitmap; at: number } | { type: "add"; x: number; y: number } | { type: "drop"; id: number } | { type: "clear" };
/** O claro médio vem junto: no escuro não adianta procurar. */
export type Told = { type: "sight"; sight: Sight; width: number; height: number; light: number; took: number } | { type: "added"; thing: Thing | null };
type Scope = { postMessage(message: Told): void; onmessage: ((event: MessageEvent<Ask>) => void) | null };
const scope = self as unknown as Scope;

let table = createTable();
const sheet = new OffscreenCanvas(1, 1);
const paint = sheet.getContext("2d", { willReadFrequently: true })!;

scope.onmessage = ({ data }) => {
  if (data.type === "add") return scope.postMessage({ type: "added", thing: table.add(data.x, data.y) });
  if (data.type === "drop") return table.drop(data.id);
  if (data.type === "clear") return void (table = createTable());
  const began = performance.now();
  const { image, at } = data;
  const { width, height } = image;
  if (sheet.width !== width || sheet.height !== height) Object.assign(sheet, { width, height });
  paint.drawImage(image, 0, 0);
  image.close();
  // A imagem vive só aqui dentro: dela saem posições, e a próxima toma o lugar.
  const picture = paint.getImageData(0, 0, width, height);
  let light = 0;
  for (let from = 0; from < picture.data.length; from += 404) light += picture.data[from + 1];
  const sight = table.look(picture, at);
  scope.postMessage({ type: "sight", sight, width, height, light: light / (picture.data.length / 404), took: performance.now() - began });
};
