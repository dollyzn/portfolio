/** A mesa vista de cima da tela: onde cada caco cabe sem cobrir texto, botão, vaso nem outro caco. */
export type Box = { left: number; top: number; right: number; bottom: number };
export type Spot = { x: number; y: number };
/** Meia largura e meia altura de um caco, em pixels, se ele estivesse ali. */
type Reach = (at: number, spot: Spot) => readonly [number, number];

const GAP = 6;
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(low, high), Math.max(low, value));

/** Quanto falta para o caco sair de cima da caixa, e para que lado é mais perto. */
function outOf(box: Box, { x, y }: Spot, wide: number, high: number) {
  const ways = [box.left - wide - x, box.right + wide - x, box.top - high - y, box.bottom + high - y] as const;
  if (ways[0] >= 0 || ways[1] <= 0 || ways[2] >= 0 || ways[3] <= 0) return null;
  return ways;
}

/**
 * Empurra até ninguém encostar em nada. Devolve também se coube: quando a tela
 * é pequena demais para os cacos deste tamanho, quem chama afasta a câmera.
 */
export function spread(from: readonly Spot[], reach: Reach, walls: readonly Box[], area: Box) {
  const spots = from.map((spot) => ({ ...spot }));
  const keep = (spot: Spot, at: number) => {
    for (let turns = 0; turns < 3; turns++)
      for (const wall of walls) {
        const [wide, high] = reach(at, spot);
        const ways = outOf(wall, spot, wide + GAP, high + GAP);
        if (!ways) continue;
        // A saída mais curta que ainda cai dentro da tela.
        const [best] = ways
          .map((by, way) => ({ by, way, out: way < 2 ? spot.x + by < area.left + wide || spot.x + by > area.right - wide : spot.y + by < area.top + high || spot.y + by > area.bottom - high }))
          .sort((a, b) => Number(a.out) - Number(b.out) || Math.abs(a.by) - Math.abs(b.by));
        if (best.way < 2) spot.x += best.by;
        else spot.y += best.by;
      }
    const [wide, high] = reach(at, spot);
    spot.x = clamp(spot.x, area.left + wide, area.right - wide);
    spot.y = clamp(spot.y, area.top + high, area.bottom - high);
  };
  for (let turns = 0; turns < 260; turns++) {
    let moved = 0;
    spots.forEach((one, at) => {
      const [w1, h1] = reach(at, one);
      spots.slice(at + 1).forEach((two, more) => {
        const [w2, h2] = reach(at + 1 + more, two);
        const [x, y] = [(two.x - one.x) / (w1 + w2 + GAP), (two.y - one.y) / (h1 + h2 + GAP)];
        const away = Math.hypot(x, y) || 0.01;
        if (away >= 1) return;
        const by = ((1 - away) / away) * 0.5;
        const [dx, dy] = [(x || 0.01) * by * (w1 + w2 + GAP), (y || 0.01) * by * (h1 + h2 + GAP)];
        one.x -= dx;
        one.y -= dy;
        two.x += dx;
        two.y += dy;
        moved = Math.max(moved, Math.abs(dx), Math.abs(dy));
      });
    });
    spots.forEach(keep);
    if (moved < 0.5) break;
  }
  return { spots, fits: clear(spots, reach, walls, area) };
}

/** Ninguém por cima de nada? A folga pedida ao espalhar já foi descontada aqui. */
export function clear(spots: readonly Spot[], reach: Reach, walls: readonly Box[], area: Box) {
  return spots.every((one, at) => {
    const [wide, high] = reach(at, one);
    const inside = one.x - wide >= area.left - 1 && one.x + wide <= area.right + 1 && one.y - high >= area.top - 1 && one.y + high <= area.bottom + 1;
    const alone = spots.slice(at + 1).every((two, more) => {
      const [w2, h2] = reach(at + 1 + more, two);
      return Math.hypot((two.x - one.x) / (wide + w2), (two.y - one.y) / (high + h2)) > 0.9;
    });
    return inside && alone && walls.every((wall) => !outOf(wall, one, wide, high));
  });
}
