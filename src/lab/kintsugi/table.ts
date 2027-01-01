/** A mesa vista de cima da tela: onde cada caco cabe sem cobrir texto, botão, vaso nem outro caco. */
export type Box = { left: number; top: number; right: number; bottom: number };
export type Spot = { x: number; y: number };
/** Meia largura e meia altura de um caco, em pixels, se ele estivesse ali. */
type Reach = (at: number, spot: Spot) => readonly [number, number];

const GAP = 6;
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(low, high), Math.max(low, value));

/** A distância entre dois cacos, contada no tamanho deles: abaixo de 1, um encosta no outro. */
const apart = (one: Spot, [w1, h1]: readonly number[], two: Spot, [w2, h2]: readonly number[]) => Math.hypot((two.x - one.x) / (w1 + w2), (two.y - one.y) / (h1 + h2));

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
        // A saída mais curta que cai dentro da tela e fora das outras caixas: senão ele fica pulando de uma para a outra.
        const [best] = ways
          .map((by, way) => {
            const to = way < 2 ? { x: spot.x + by, y: spot.y } : { x: spot.x, y: spot.y + by };
            const out = to.x < area.left + wide || to.x > area.right - wide || to.y < area.top + high || to.y > area.bottom - high;
            return { by, way, bad: Number(out) * 2 + Number(walls.some((other) => other !== wall && outOf(other, to, wide + GAP, high + GAP))) };
          })
          .sort((a, b) => a.bad - b.bad || Math.abs(a.by) - Math.abs(b.by));
        if (best.way < 2) spot.x += best.by;
        else spot.y += best.by;
      }
    const [wide, high] = reach(at, spot);
    spot.x = clamp(spot.x, area.left + wide, area.right - wide);
    spot.y = clamp(spot.y, area.top + high, area.bottom - high);
  };
  const relax = () => {
    for (let turns = 0; turns < 160; turns++) {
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
  };
  relax();
  // Espremido em um canto, ninguém sai empurrando: quem sobrou muda para o lugar mais vazio da mesa.
  for (let turns = 0; turns < 3 && !clear(spots, reach, walls, area); turns++) {
    spots.forEach((one, at) => {
      if (clear([one], () => reach(at, one), walls, area) && spots.every((two, other) => other === at || apart(one, reach(at, one), two, reach(other, two)) > 0.9)) return;
      let most = -Infinity;
      for (let row = 0; row < 14; row++)
        for (let column = 0; column < 14; column++) {
          const to = { x: area.left + ((column + 0.5) / 14) * (area.right - area.left), y: area.top + ((row + 0.5) / 14) * (area.bottom - area.top) };
          const size = reach(at, to);
          if (!clear([to], () => size, walls, area)) continue;
          const room = Math.min(...spots.map((two, other) => (other === at ? Infinity : apart(to, size, two, reach(other, two)))));
          if (room > most) [most, one.x, one.y] = [room, to.x, to.y];
        }
    });
    relax();
  }
  return { spots, fits: clear(spots, reach, walls, area) };
}

/** Ninguém por cima de nada? A folga pedida ao espalhar já foi descontada aqui. */
export function clear(spots: readonly Spot[], reach: Reach, walls: readonly Box[], area: Box) {
  return spots.every((one, at) => {
    const [wide, high] = reach(at, one);
    const inside = one.x - wide >= area.left - 1 && one.x + wide <= area.right + 1 && one.y - high >= area.top - 1 && one.y + high <= area.bottom + 1;
    const alone = spots.slice(at + 1).every((two, more) => apart(one, [wide, high], two, reach(at + 1 + more, two)) > 0.9);
    return inside && alone && walls.every((wall) => !outOf(wall, one, wide, high));
  });
}
