import { DIM, GOLD, type Pen } from "../xray";

type Spot = { x: number; y: number };
/** Uma mão como a leitura a vê: os 21 pontos já na parede, e o quanto cada dedo está aberto, do polegar ao mínimo. */
export type Bones = { spots: readonly Spot[]; open: readonly number[]; /** O que a parede acha que ela é, e com que certeza. */ guess: string | null; sure: number };
const CHAINS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]] as const;
const TIPS = [4, 8, 12, 16, 20] as const;

/** Os ossos que a câmera entrega, os raios que saem da vela e o que a parede entendeu. */
export function drawBones({ c, line, dot, ring, tag, width }: Pen, { light, hands, beasts }: { light: Spot; hands: readonly Bones[]; /** Os bichos soltos, com o que cada um sente agora. */ beasts: readonly { x: number; y: number; wide: number; tall: number; label: string }[] }) {
  for (const { x, y, wide, tall, label } of beasts) {
    const [left, right, top] = [x - wide, x + wide, y - tall];
    const arm = Math.min(12, wide * 0.5);
    // Só os cantos da moldura: o bicho continua à vista.
    for (const [cx, cy, sx, sy] of [[left, top, 1, 1], [right, top, -1, 1], [left, y, 1, -1], [right, y, -1, -1]]) line([{ x: cx + arm * sx, y: cy }, { x: cx, y: cy }, { x: cx, y: cy + arm * sy }], DIM.replace("0.34", "0.7"), 1.5);
    tag(label, x, top - 16, undefined, "center");
  }
  for (const { spots, open, guess, sure } of hands) {
    c.save();
    c.globalAlpha *= 0.5;
    for (const tip of TIPS) line([light, spots[tip]], "rgb(255 210 122 / 0.4)", 1);
    c.restore();
    for (const chain of CHAINS) line(chain.map((at) => spots[at]), undefined, 2);
    spots.forEach(({ x, y }, at) => dot(x, y, at ? 2.6 : 4));
    // Em cada ponta, um anel que se fecha conforme o dedo se estica.
    TIPS.forEach((tip, at) => ring(spots[tip].x, spots[tip].y, 10, Math.max(0.02, open[at]), open[at] > 0.5 ? GOLD : DIM, 2));
    if (guess) {
      const top = spots.reduce((best, one) => (one.y < best.y ? one : best));
      tag(`${guess} ${Math.round(sure * 100)}%`, Math.min(width - 60, Math.max(60, top.x)), top.y - 32, GOLD, "center");
    }
  }
  dot(light.x, light.y, 5, GOLD);
}
