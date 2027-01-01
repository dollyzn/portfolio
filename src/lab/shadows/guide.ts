import { handsFor, type Beast, type Spot } from "./hands";
import { PLAIN, drawHand } from "./silhouette";

const BONES = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]] as const;
const GRID = 96;
const outlines = new Map<Beast, { canvas: HTMLCanvasElement; span: number }>();

/** O contorno das mãos de um bicho, riscado uma vez e guardado. Mede em palmos, em volta do meio. */
function outlineOf(beast: Beast) {
  const known = outlines.get(beast);
  if (known) return known;
  const hands = handsFor(beast);
  const span = hands.length > 1 ? 5.4 : 4.4;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = span * GRID;
  const paint = canvas.getContext("2d")!;
  const draw = (grow: number) => {
    for (const hand of hands) {
      paint.save();
      paint.translate(canvas.width / 2, canvas.height / 2);
      const spots = hand.map(({ x, y }) => ({ x: x * GRID, y: y * GRID }));
      paint.fillStyle = paint.strokeStyle = "#00f";
      // A mão cheia, e depois ela de novo por dentro, apagando: sobra a linha.
      if (grow) {
        for (let turn = 0; turn < 12; turn++) {
          paint.save();
          paint.translate(Math.cos((turn * Math.PI) / 6) * grow, Math.sin((turn * Math.PI) / 6) * grow);
          drawHand(paint, spots, GRID, PLAIN, 0.55);
          paint.restore();
        }
      } else drawHand(paint, spots, GRID, PLAIN, 0.55);
      paint.restore();
    }
  };
  draw(3.2);
  paint.globalCompositeOperation = "destination-out";
  draw(0);
  const made = { canvas, span };
  outlines.set(beast, made);
  return made;
}

/** Desenha a pose que se procura. `fits` é o quanto cada dedo já acertou, por mão: a linha se enche de sombra onde acerta. */
export function drawGuide(paint: CanvasRenderingContext2D, beast: Beast, at: Spot, palm: number, show: number, fits: readonly (readonly number[])[]) {
  if (show < 0.01) return;
  const { canvas, span } = outlineOf(beast);
  const size = span * palm;
  paint.globalAlpha = show;
  paint.drawImage(canvas, at.x - size / 2, at.y - size / 2, size, size);
  handsFor(beast).forEach((hand, which) => {
    BONES.forEach((bones, finger) => {
      const fit = Math.max(0, ((fits[which]?.[finger] ?? 0) - 0.45) / 0.55);
      if (fit < 0.02) return;
      paint.globalAlpha = show * fit * 0.62;
      paint.strokeStyle = "#00f";
      paint.lineCap = paint.lineJoin = "round";
      paint.lineWidth = palm * 0.15;
      paint.beginPath();
      for (const bone of bones) paint.lineTo(at.x + hand[bone].x * palm, at.y + hand[bone].y * palm);
      paint.stroke();
    });
  });
  paint.globalAlpha = 1;
}
