import { SIZE, type Spot, type Tile } from "./path.ts";

/**
 * Onde o desenho se cruza, a fila nova passa por cima: as peças sobem em degraus de madeira
 * até um tabuleiro alto o bastante para a fila de baixo cair sem encostar nele.
 */
/** A altura livre embaixo, já com a madeira: a peça de pé, a quina dela no meio da queda e uma folga. */
export const CLEAR = SIZE.tall + 0.16;
/** A madeira do tabuleiro. */
export const PLANK = 0.09;
/** Quanto a escada sobe por unidade de caminho. Mais do que isto, a peça de baixo não alcança a de cima. */
const SLOPE = 0.62;
/** Um andar sobre o outro, até três. */
const TOP = CLEAR * 3;
/** A largura do degrau, com uma borda além da peça. */
export const STEP_WIDE = SIZE.wide + 0.14;

type Box = Spot & { turn: number; long: number; wide: number };
/** Dois retângulos no chão se encostam? Basta achar um lado que os separe. */
function touches(a: Box, b: Box) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  for (const { turn } of [a, b])
    for (const angle of [turn, turn + Math.PI / 2]) {
      const [ux, uz] = [Math.cos(angle), Math.sin(angle)];
      const reach = (box: Box) => (box.long / 2) * Math.abs(Math.cos(box.turn - angle)) + (box.wide / 2) * Math.abs(Math.sin(box.turn - angle));
      if (Math.abs(dx * ux + dz * uz) > reach(a) + reach(b)) return false;
    }
  return true;
}
/** Onde dois trechos se cruzam, de 0 a 1 em cada um. */
function crossing(a: Spot, b: Spot, c: Spot, d: Spot) {
  const [rx, rz, sx, sz] = [b.x - a.x, b.z - a.z, d.x - c.x, d.z - c.z];
  const cross = rx * sz - rz * sx;
  if (Math.abs(cross) < 1e-6) return null;
  const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / cross;
  const u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / cross;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u, sine: Math.abs(cross) / (Math.hypot(rx, rz) * Math.hypot(sx, sz)) } : null;
}

export type Lift = { /** A que altura a peça está. */ high: number; /** Passa alguém por baixo: aqui é tabuleiro, e não degrau até a mesa. */ open: boolean; /** Não coube: o lugar já tem três andares. */ out: boolean };

/** A altura de cada peça, na ordem em que foram postas: quem chega depois passa por cima. */
export function lift(tiles: readonly Tile[]): Lift[] {
  const along: number[] = [];
  tiles.forEach((tile, at) => along.push(at && tiles[at - 1].chain === tile.chain ? along[at - 1] + Math.hypot(tile.x - tiles[at - 1].x, tile.z - tiles[at - 1].z) : 0));
  const apart = (i: number, j: number) => tiles[i].chain !== tiles[j].chain || i - j >= 4;
  const piece = (at: number): Box => ({ ...tiles[at], long: SIZE.thick + 0.08, wide: SIZE.wide + 0.04 });
  const step = (at: number): Box => ({ ...tiles[at], long: 0.36, wide: STEP_WIDE + 0.02 });
  /** Quem não pode dividir a mesma altura. `always` vale até no chão; os outros, só se houver degrau. */
  const pairs: { up: number; low: number; always: boolean }[] = [];
  for (let up = 1; up < tiles.length; up++)
    for (let low = 0; low < up; low++) {
      const far = Math.hypot(tiles[up].x - tiles[low].x, tiles[up].z - tiles[low].z);
      if (far > 1.7 || !apart(up, low)) continue;
      if (far < 0.95 && touches(step(up), step(low))) pairs.push({ up, low, always: touches(piece(up), piece(low)) });
      if (tiles[up - 1].chain !== tiles[up].chain || !low || tiles[low - 1].chain !== tiles[low].chain || !apart(up - 1, low)) continue;
      const cut = crossing(tiles[up - 1], tiles[up], tiles[low - 1], tiles[low]);
      if (!cut) continue;
      // Em volta do cruzamento, tudo que passa por cima precisa da altura inteira. De raspão, o trecho é mais comprido.
      const half = Math.min(1.3, (STEP_WIDE / 2 + 0.1) / Math.max(0.3, cut.sine));
      const [here, there] = [along[up - 1] + (along[up] - along[up - 1]) * cut.t, along[low - 1] + (along[low] - along[low - 1]) * cut.u];
      const close = (at: number, center: number) => {
        const list = [at - 1, at];
        for (let one = at - 2; tiles[one]?.chain === tiles[at].chain && center - along[one] <= half; one--) list.push(one);
        for (let one = at + 1; tiles[one]?.chain === tiles[at].chain && along[one] - center <= half; one++) list.push(one);
        return list;
      };
      for (const a of close(up, here)) for (const b of close(low, there)) if (apart(Math.max(a, b), Math.min(a, b))) pairs.push({ up: a, low: b, always: true });
    }
  const need = tiles.map(() => 0);
  let high = [...need];
  const out = tiles.map(() => false);
  if (!pairs.length) return tiles.map(() => ({ high: 0, open: false, out: false }));
  for (let round = 0; round < 40; round++) {
    high = [...need];
    // A escada: ninguém fica muito acima do vizinho.
    for (let at = 1; at < high.length; at++) if (tiles[at - 1].chain === tiles[at].chain) high[at] = Math.max(high[at], high[at - 1] - SLOPE * (along[at] - along[at - 1]));
    for (let at = high.length - 2; at >= 0; at--) if (tiles[at + 1].chain === tiles[at].chain) high[at] = Math.max(high[at], high[at + 1] - SLOPE * (along[at + 1] - along[at]));
    let calm = true;
    for (const { up, low, always } of pairs) {
      if (out[up] || out[low] || Math.abs(high[up] - high[low]) >= CLEAR - 1e-6 || (!always && high[up] < 0.01 && high[low] < 0.01)) continue;
      calm = false;
      const next = high[low] + CLEAR;
      // Sem lugar para subir: esta peça fica de fora, e a fila pula o buraco.
      if (next > TOP || round > 30) [out[up], need[up]] = [true, 0];
      else need[up] = Math.max(need[up], next);
    }
    if (calm) break;
  }
  return tiles.map((_, at) => ({ high: high[at] < 0.02 ? 0 : high[at], open: pairs.some(({ up, low }) => (up === at && high[low] < high[at] && !out[low]) || (low === at && high[up] < high[at] && !out[up])), out: out[at] }));
}
