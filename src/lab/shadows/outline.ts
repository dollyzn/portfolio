import type { Spot } from "./hands.ts";

/** O contorno de uma mancha: a linha fechada mais comprida em que o desenho passa da metade. */
export function trace(alpha: (x: number, y: number) => number, width: number, height: number): Spot[] {
  const filled = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && alpha(x, y) > 127;
  const visited = new Uint8Array(width * height);
  let best: Spot[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!filled(x, y) || filled(x - 1, y) || visited[y * width + x]) continue;
      // Anda pela borda com a mancha sempre à direita, de canto em canto.
      const loop: Spot[] = [];
      let [cx, cy, dx, dy] = [x, y, 0, -1];
      const [sx, sy] = [x, y];
      for (let guard = 0; guard < 4 * (width + height) * 8; guard++) {
        // (cx, cy) é um canto da grade; as duas casas à frente decidem a curva.
        const ahead = (side: number) => {
          const px = cx + (dx - dy * side - 1) / 2;
          const py = cy + (dy + dx * side - 1) / 2;
          return filled(Math.round(px), Math.round(py));
        };
        const [left, right] = [ahead(-1), ahead(1)];
        if (dy === -1 && right && !left) visited[(cy - 1) * width + cx] = 1;
        if (!right) [dx, dy] = [-dy, dx];
        else if (left) [dx, dy] = [dy, -dx];
        else {
          loop.push({ x: cx, y: cy });
          cx += dx;
          cy += dy;
          if (cx === sx && cy === sy) break;
          continue;
        }
        loop.push({ x: cx, y: cy });
        cx += dx;
        cy += dy;
        if (cx === sx && cy === sy) break;
      }
      if (loop.length > best.length) best = loop;
    }
  return best;
}

/** A área com sinal: positiva quando a linha roda no sentido do relógio, com y para baixo. */
export const areaOf = (loop: readonly Spot[]) => loop.reduce((sum, { x, y }, at) => sum + x * loop[(at + 1) % loop.length].y - loop[(at + 1) % loop.length].x * y, 0) / 2;

/** Tira os degraus da grade. */
export function soften(loop: readonly Spot[], turns = 2): Spot[] {
  let line = [...loop];
  for (let turn = 0; turn < turns; turn++) line = line.map((spot, at) => ({ x: (line[(at - 1 + line.length) % line.length].x + spot.x * 2 + line[(at + 1) % line.length].x) / 4, y: (line[(at - 1 + line.length) % line.length].y + spot.y * 2 + line[(at + 1) % line.length].y) / 4 }));
  return line;
}

const nearest = (loop: readonly Spot[], to: Spot) => loop.reduce((best, spot, at) => (Math.hypot(spot.x - to.x, spot.y - to.y) < Math.hypot(loop[best].x - to.x, loop[best].y - to.y) ? at : best), 0);

/** Tantos pontos, igualmente espaçados, de um índice ao outro da linha fechada. */
function stretch(loop: readonly Spot[], from: number, to: number, count: number): Spot[] {
  const path = [loop[from]];
  for (let at = from; at !== to || path.length === 1; ) {
    at = (at + 1) % loop.length;
    path.push(loop[at]);
  }
  const far = [0];
  for (let at = 1; at < path.length; at++) far.push(far[at - 1] + Math.hypot(path[at].x - path[at - 1].x, path[at].y - path[at - 1].y));
  const whole = far[far.length - 1];
  let hint = 1;
  return Array.from({ length: count }, (_, step) => {
    const want = (whole * step) / count;
    while (hint < far.length - 1 && far[hint] < want) hint++;
    const part = (want - far[hint - 1]) / Math.max(1e-6, far[hint] - far[hint - 1]);
    return { x: path[hint - 1].x + (path[hint].x - path[hint - 1].x) * part, y: path[hint - 1].y + (path[hint].y - path[hint - 1].y) * part };
  });
}

const POINTS = 288;
/** Os marcos precisam estar na mesma ordem nas duas linhas; os que não estiverem, saem. */
function inOrder(pairs: { from: number; to: number }[], lengthFrom: number, lengthTo: number) {
  const [first, ...rest] = pairs;
  const sorted = rest.map(({ from, to }) => ({ from: (from - first.from + lengthFrom) % lengthFrom, to: (to - first.to + lengthTo) % lengthTo })).sort((a, b) => a.from - b.from);
  // A maior fila que cresce dos dois lados.
  let best: typeof sorted = [];
  for (let mask = 0; mask < 1 << sorted.length; mask++) {
    const some = sorted.filter((_, at) => mask & (1 << at));
    const grows = some.every((one, at) => one.from > (some[at - 1]?.from ?? 0) + 1 && one.to > (some[at - 1]?.to ?? 0) + 1);
    if (grows && some.length > best.length) best = some;
  }
  return [first, ...best.map(({ from, to }) => ({ from: (from + first.from) % lengthFrom, to: (to + first.to) % lengthTo }))];
}

export type Morph = { at(part: number): Spot[] };
/**
 * A passagem de uma sombra para a outra. Cada ponto do contorno da mão tem o seu lugar no
 * contorno do bicho, e os marcos amarram o que importa: este dedo vira esta orelha.
 * O primeiro marco é a raiz: por ali o braço é recolhido, e ele sai por último.
 */
export function createMorph(from: readonly Spot[], to: readonly Spot[], marks: readonly { from: Spot; to: Spot }[]): Morph {
  const one = areaOf(from) < 0 ? [...from].reverse() : from;
  const other = areaOf(to) < 0 ? [...to].reverse() : to;
  const pairs = inOrder(
    marks.map((mark) => ({ from: nearest(one, mark.from), to: nearest(other, mark.to) })),
    one.length,
    other.length,
  );
  const share = Math.floor(POINTS / pairs.length);
  const line: { a: Spot; b: Spot; late: number }[] = [];
  pairs.forEach((pair, at) => {
    const next = pairs[(at + 1) % pairs.length];
    const [a, b] = [stretch(one, pair.from, next.from, share), stretch(other, pair.to, next.to, share)];
    // Perto da raiz, tudo acontece um pouco depois: primeiro os dedos viram, e só então o braço solta.
    a.forEach((spot, step) => {
      const part = (at + step / share) / pairs.length;
      line.push({ a: spot, b: b[step], late: Math.abs(part - 0.5) * 2 });
    });
  });
  return {
    at(part) {
      return line.map(({ a, b, late }) => {
        const mine = Math.min(1, Math.max(0, part * 1.3 - late ** 3 * 0.3));
        const go = mine * mine * (3 - 2 * mine);
        return { x: a.x + (b.x - a.x) * go, y: a.y + (b.y - a.y) * go };
      });
    },
  };
}
