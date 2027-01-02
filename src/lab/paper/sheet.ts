/** Uma imagem pequena, em RGBA, como sai de um canvas. */
export type Picture = { data: Uint8ClampedArray | Uint8Array; width: number; height: number };
export type Box = { x: number; y: number; w: number; h: number };
/** Um desenho achado na folha: a tinta e a silhueta dele, do tamanho da caixa. */
export type Found = { box: Box; /** De 0 a 255, o quanto de tinta há em cada ponto. */ ink: Uint8Array; /** 1 dentro do contorno. */ body: Uint8Array };
export type Sheet = { found: Found[]; /** A cor do papel. */ paper: [number, number, number]; /** As cores da tinta, da mais usada para a menos. */ inks: [number, number, number][]; /** De 0 a 1, a força do traço: lápis é fraco, canetinha é forte. */ strong: number; /** A cor que o papel tem em cada ponto, com a luz e a sombra que caem nele. */ light(x: number, y: number): number[] };
/** Por que não deu, para a tela orientar quem aponta. */
export type Trouble = "dark" | "nosheet" | "blank";

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Soma por janela, em tempo que não depende do tamanho dela. */
function blurred(from: Float32Array, width: number, height: number, reach: number) {
  const out = new Float32Array(from.length);
  const row = new Float32Array(from.length);
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = -reach; x < width; x++) {
      if (x + reach < width) sum += from[y * width + x + reach];
      if (x - reach - 1 >= 0) sum -= from[y * width + x - reach - 1];
      if (x >= 0) row[y * width + x] = sum;
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -reach; y < height; y++) {
      if (y + reach < height) sum += row[(y + reach) * width + x];
      if (y - reach - 1 >= 0) sum -= row[(y - reach - 1) * width + x];
      if (y >= 0) out[y * width + x] = sum;
    }
  }
  return out;
}

/** A distância de cada ponto até a máscara, em pontos, com diagonais: redonda o bastante para engordar sem fazer quina. */
export function farFrom(mask: Uint8Array, width: number, height: number, value = 1) {
  const far = new Float32Array(mask.length);
  for (let at = 0; at < far.length; at++) far[at] = mask[at] === value ? 0 : 1e6;
  const [side, slant] = [0.955, 1.37];
  for (let y = 0, at = 0; y < height; y++)
    for (let x = 0; x < width; x++, at++) {
      let least = far[at];
      if (!least) continue;
      if (x && far[at - 1] + side < least) least = far[at - 1] + side;
      if (y) {
        if (far[at - width] + side < least) least = far[at - width] + side;
        if (x && far[at - width - 1] + slant < least) least = far[at - width - 1] + slant;
        if (x < width - 1 && far[at - width + 1] + slant < least) least = far[at - width + 1] + slant;
      }
      far[at] = least;
    }
  for (let y = height - 1, at = far.length - 1; y >= 0; y--)
    for (let x = width - 1; x >= 0; x--, at--) {
      let least = far[at];
      if (!least) continue;
      if (x < width - 1 && far[at + 1] + side < least) least = far[at + 1] + side;
      if (y < height - 1) {
        if (far[at + width] + side < least) least = far[at + width] + side;
        if (x < width - 1 && far[at + width + 1] + slant < least) least = far[at + width + 1] + slant;
        if (x && far[at + width - 1] + slant < least) least = far[at + width - 1] + slant;
      }
      far[at] = least;
    }
  return far;
}

/** Engorda, ou emagrece com `off`, uma máscara de zeros e uns. */
export function grown(mask: Uint8Array, width: number, height: number, reach: number, off = false) {
  if (reach < 1) return mask.slice();
  const far = farFrom(mask, width, height, off ? 0 : 1);
  return off ? Uint8Array.from(far, (gap) => Number(gap > reach)) : Uint8Array.from(far, (gap) => Number(gap <= reach));
}

/** As ilhas de uma máscara: o número de cada ponto, a partir de 1, e a caixa e o tamanho de cada uma. */
export function islands(mask: Uint8Array, width: number, height: number) {
  const names = new Int32Array(mask.length);
  const all: { box: Box; size: number }[] = [];
  const queue = new Int32Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || names[start]) continue;
    const name = all.length + 1;
    let [head, tail, left, right, top, bottom] = [0, 0, width, 0, height, 0];
    queue[tail++] = start;
    names[start] = name;
    while (head < tail) {
      const at = queue[head++];
      const [x, y] = [at % width, (at / width) | 0];
      [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, ny] = [x + dx, y + dy];
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const next = ny * width + nx;
          if (mask[next] && !names[next]) [names[next], queue[tail++]] = [name, next];
        }
    }
    all.push({ box: { x: left, y: top, w: right - left + 1, h: bottom - top + 1 }, size: tail });
  }
  return { names, all };
}

/** Preenche os buracos: tudo que o lado de fora não alcança é dentro. */
export function filled(mask: Uint8Array, width: number, height: number) {
  const outside = new Uint8Array(mask.length);
  const queue: number[] = [];
  const reach = (at: number) => {
    if (mask[at] || outside[at]) return;
    outside[at] = 1;
    queue.push(at);
  };
  for (let x = 0; x < width; x++) [x, (height - 1) * width + x].forEach(reach);
  for (let y = 0; y < height; y++) [y * width, y * width + width - 1].forEach(reach);
  while (queue.length) {
    const at = queue.pop()!;
    const x = at % width;
    if (x) reach(at - 1);
    if (x < width - 1) reach(at + 1);
    if (at >= width) reach(at - width);
    if (at + width < mask.length) reach(at + width);
  }
  return Uint8Array.from(outside, (out) => 1 - out);
}

const quantile = (values: ArrayLike<number>, part: number, step = 1) => {
  const some: number[] = [];
  for (let at = 0; at < values.length; at += step) some.push(values[at]);
  return some.sort((a, b) => a - b)[Math.floor(part * (some.length - 1))] ?? 0;
};

/**
 * Onde está a folha, em uma versão pequena da imagem: a maior região clara e lisa. Uma folha
 * branca em mesa branca não tem borda: aí o quadro todo vale.
 */
function sheetOf(light: Float32Array, width: number, height: number) {
  const step = Math.max(1, Math.round(Math.max(width, height) / 96));
  const [w, h] = [Math.floor(width / step), Math.floor(height / step)];
  const small = new Float32Array(w * h);
  // O mais claro de cada quadradinho: o traço fino some e sobra o papel.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let most = 0;
      for (let dy = 0; dy < step; dy++) for (let dx = 0; dx < step; dx++) most = Math.max(most, light[(y * step + dy) * width + x * step + dx]);
      small[y * w + x] = most;
    }
  // O corte que melhor separa claro de escuro.
  const counts = new Float32Array(64);
  for (const value of small) counts[Math.min(63, (value * 64) | 0)]++;
  let [sum, best, cut] = [0, 0, 0];
  counts.forEach((count, at) => (sum += count * at));
  let [below, belowSum] = [0, 0];
  counts.forEach((count, at) => {
    below += count;
    belowSum += count * at;
    const above = small.length - below;
    if (!below || !above) return;
    const gap = below * above * (belowSum / below - (sum - belowSum) / above) ** 2;
    if (gap > best) [best, cut] = [gap, (at + 1) / 64];
  });
  const mean = (bright: boolean) => {
    let [total, count] = [0, 0];
    for (const value of small) if (value >= cut === bright) [total, count] = [total + value, count + 1];
    return count ? total / count : 0;
  };
  const whole = new Uint8Array(w * h).fill(1);
  const all = { mask: whole, w, h, step, edge: false };
  if (mean(true) - mean(false) < 0.13) return all;
  const bright = grown(grown(Uint8Array.from(small, (value) => Number(value >= cut)), w, h, 2), w, h, 2, true);
  const { names, all: parts } = islands(bright, w, h);
  const score = ({ size, box }: (typeof parts)[number]) => size * (1 - 0.5 * Math.hypot((box.x + box.w / 2) / w - 0.5, (box.y + box.h / 2) / h - 0.5));
  const top = parts.reduce((old, one, at) => (score(one) > score(parts[old]) ? at : old), 0);
  if (!parts.length || parts[top].size < w * h * 0.08) return all;
  const mask = filled(Uint8Array.from(names, (name) => Number(name === top + 1)), w, h);
  const size = mask.reduce((total, one) => total + one, 0);
  // Encosta em quase toda a beirada: é a folha de perto, com sombra, e não uma folha na mesa.
  let rim = 0;
  for (let x = 0; x < w; x++) rim += mask[x] + mask[(h - 1) * w + x];
  for (let y = 0; y < h; y++) rim += mask[y * w] + mask[y * w + w - 1];
  if (rim > (w + h) * 2 * 0.8 || size > w * h * 0.94) return all;
  return { mask, w, h, step, edge: true };
}

type Spot = [x: number, y: number];
const area = (spots: readonly Spot[]) => Math.abs(spots.reduce((sum, [x, y], at) => sum + x * spots[(at + 1) % spots.length][1] - spots[(at + 1) % spots.length][0] * y, 0)) / 2;

/**
 * Os quatro cantos da folha. Começa no contorno esticado em volta dela e vai trocando dois
 * cantos por um, onde isso muda menos a área: canto dobrado ou arredondado não atrapalha.
 */
function cornersOf(mask: Uint8Array, w: number, h: number, step: number): Spot[] | null {
  const rim: Spot[] = [];
  let size = 0;
  for (let y = 0; y < h; y++) {
    let [from, to] = [-1, -1];
    for (let x = 0; x < w; x++) if (mask[y * w + x]) [from, to, size] = [from < 0 ? x : from, x, size + 1];
    if (from >= 0) rim.push([from, y], [from, y + 1], [to + 1, y], [to + 1, y + 1]);
  }
  rim.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const side = (spots: Spot[]) => {
    const out: Spot[] = [];
    for (const spot of spots) {
      while (out.length > 1 && (out.at(-1)![0] - out.at(-2)![0]) * (spot[1] - out.at(-2)![1]) - (out.at(-1)![1] - out.at(-2)![1]) * (spot[0] - out.at(-2)![0]) <= 0) out.pop();
      out.push(spot);
    }
    return out.slice(0, -1);
  };
  let hull = [...side(rim), ...side(rim.toReversed())];
  while (hull.length > 4) {
    let best: { more: number; next: Spot[] } | null = null;
    for (let at = 0; at < hull.length; at++) {
      const [a, b, c, d] = [0, 1, 2, 3].map((by) => hull[(at + by) % hull.length]);
      const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], c[0] - d[0], c[1] - d[1]];
      const cross = ux * vy - uy * vx;
      if (Math.abs(cross) < 1e-6) continue;
      const along = ((d[0] - a[0]) * vy - (d[1] - a[1]) * vx) / cross;
      const meet: Spot = [a[0] + ux * along, a[1] + uy * along];
      if (along < 1 || ((meet[0] - d[0]) * vx + (meet[1] - d[1]) * vy) < 0) continue;
      const more = area([b, meet, c]);
      if (best && more >= best.more) continue;
      const next = hull.filter((_, one) => one !== (at + 2) % hull.length);
      next[next.indexOf(b)] = meet;
      best = { more, next };
    }
    if (!best) return null;
    hull = best.next;
  }
  if (hull.length < 4 || size / area(hull) < 0.84) return null;
  // A partir do de cima à esquerda, no sentido do relógio.
  const middle = hull.reduce(([x, y], spot) => [x + spot[0] / 4, y + spot[1] / 4], [0, 0]);
  hull.sort((a, b) => Math.atan2(a[1] - middle[1], a[0] - middle[0]) - Math.atan2(b[1] - middle[1], b[0] - middle[0]));
  const first = hull.reduce((old, [x, y], at) => (x + y < hull[old][0] + hull[old][1] ? at : old), 0);
  const long = hull.map(([x, y], at) => Math.hypot(x - hull[(at + 1) % 4][0], y - hull[(at + 1) % 4][1]));
  if (Math.min(...long) < Math.max(...long) * 0.22) return null;
  return [0, 1, 2, 3].map((by) => hull[(first + by) % 4].map((value) => value * step) as Spot);
}

/** A luz do papel em cada lugar, para cada cor: uma superfície lisa ajustada só no que parece papel. */
function paperOf({ data, width, height }: Picture, inside: (x: number, y: number) => boolean) {
  const spots: [x: number, y: number, r: number, g: number, b: number][] = [];
  const cell = Math.max(4, Math.round(Math.max(width, height) / 80));
  for (let y = 0; y + cell <= height; y += cell)
    for (let x = 0; x + cell <= width; x += cell) {
      if (!inside(x + cell / 2, y + cell / 2)) continue;
      // O papel de um quadradinho é o lado claro dele.
      const some: [number, number][] = [];
      for (let dy = 0; dy < cell; dy += 2) for (let dx = 0; dx < cell; dx += 2) {
        const at = ((y + dy) * width + x + dx) * 4;
        some.push([data[at] + data[at + 1] + data[at + 2], at]);
      }
      some.sort((a, b) => b[0] - a[0]);
      const at = some[Math.floor(some.length * 0.3)][1];
      spots.push([x + cell / 2, y + cell / 2, data[at], data[at + 1], data[at + 2]]);
    }
  const terms = (x: number, y: number) => {
    const [u, v] = [(x / width) * 2 - 1, (y / height) * 2 - 1];
    return [1, u, v, u * u, u * v, v * v, u * u * u, u * u * v, u * v * v, v * v * v];
  };
  const rows = spots.map(([x, y]) => terms(x, y));
  const weigh = new Float32Array(spots.length).fill(1);
  let fits: number[][] = [];
  const at = (fit: number[], row: number[]) => row.reduce((sum, term, one) => sum + term * fit[one], 0);
  for (let round = 0; round < 6; round++) {
    fits = [2, 3, 4].map((side) => solve(rows, spots.map((spot) => spot[side]), weigh));
    // O que é bem mais escuro ou mais colorido que a superfície é tinta, e sai da conta.
    spots.forEach((spot, one) => {
      const gaps = [0, 1, 2].map((side) => spot[side + 2] / Math.max(8, at(fits[side], rows[one])) - 1);
      const [low, high] = [Math.min(...gaps), Math.max(...gaps)];
      weigh[one] = low < -0.06 * (4 - Math.min(3, round)) || high - low > 0.1 ? 0.02 : 1;
    });
  }
  return { light: (x: number, y: number) => { const row = terms(x, y); return fits.map((fit) => clamp(at(fit, row), 12, 255)); }, spots: spots.length };
}

/** Mínimos quadrados com pesos, com um empurrãozinho para zero nos termos que os dados não prendem. */
function solve(rows: number[][], values: number[], weigh: Float32Array) {
  const size = rows[0]?.length ?? 0;
  const table = Array.from({ length: size }, () => new Float64Array(size + 1));
  rows.forEach((row, one) => {
    for (let a = 0; a < size; a++) {
      const scaled = row[a] * weigh[one];
      for (let b = 0; b < size; b++) table[a][b] += scaled * row[b];
      table[a][size] += scaled * values[one];
    }
  });
  for (let a = 1; a < size; a++) table[a][a] += 0.004 * rows.length + 0.01;
  for (let a = 0; a < size; a++) {
    let pivot = a;
    for (let b = a + 1; b < size; b++) if (Math.abs(table[b][a]) > Math.abs(table[pivot][a])) pivot = b;
    [table[a], table[pivot]] = [table[pivot], table[a]];
    for (let b = 0; b < size; b++) {
      if (b === a || !table[a][a]) continue;
      const by = table[b][a] / table[a][a];
      for (let c = a; c <= size; c++) table[b][c] -= by * table[a][c];
    }
  }
  return table.map((row, a) => (row[a] ? row[size] / row[a] : 0));
}

/**
 * A pauta do caderno: muitas linhas finas, paralelas e com a mesma distância. Só some o
 * que é fino como ela: onde o desenho cruza, o traço fica.
 */
export function unruled(mask: Uint8Array, width: number, height: number) {
  const big = Math.max(width, height);
  const thin = Math.max(3, Math.round(big / 130));
  const out = mask.slice();
  for (const across of [false, true]) {
    const [long, tall] = across ? [height, width] : [width, height];
    const at = (u: number, v: number) => (across ? u * width + v : v * width + u);
    // Só conta ponto de traço fino nesta direção.
    const spots: number[] = [];
    for (let u = 0; u < long; u += 2)
      for (let v = 0; v < tall; ) {
        if (!mask[at(u, v)]) {
          v++;
          continue;
        }
        let end = v;
        while (end < tall && mask[at(u, end)]) end++;
        if (end - v <= thin) spots.push(u, (v + end - 1) / 2);
        v = end;
      }
    if (spots.length < long * 0.6) continue;
    let best = { score: 0, slope: 0, lines: [] as number[] };
    for (let turn = -24; turn <= 24; turn++) {
      const slope = Math.tan((turn * 0.5 * Math.PI) / 180);
      const votes = new Float32Array(Math.ceil(tall + long * 0.5) + 4);
      const base = long * 0.25;
      for (let one = 0; one < spots.length; one += 2) votes[Math.round(spots[one + 1] - (spots[one] - long / 2) * slope + base)]++;
      const lines: number[] = [];
      let score = 0;
      for (let row = 1; row < votes.length - 1; row++) {
        const sum = votes[row - 1] + votes[row] + votes[row + 1];
        // Cada linha precisa aparecer em boa parte da largura, e ser um pico.
        if (sum < long * 0.5 * 0.34 || votes[row] < votes[row - 1] || votes[row] <= votes[row + 1]) continue;
        if (lines.length && row - base - lines.at(-1)! < 5) continue;
        lines.push(row - base);
        score += sum;
      }
      if (lines.length >= 4 && score > best.score) best = { score, slope, lines };
    }
    if (best.lines.length < 4) continue;
    const gaps = best.lines.slice(1).map((line, one) => line - best.lines[one]).sort((a, b) => a - b);
    const gap = gaps[gaps.length >> 1];
    // A mesma distância em quase todas, ou um múltiplo, quando uma linha falhou.
    if (gaps.filter((one) => Math.abs(one / gap - Math.round(one / gap)) < 0.22).length < gaps.length * 0.6) continue;
    for (let u = 0; u < long; u++)
      for (const line of best.lines) {
        const middle = Math.round(line + (u - long / 2) * best.slope);
        for (let v = Math.max(0, middle - thin); v <= Math.min(tall - 1, middle + thin); v++) {
          if (!mask[at(u, v)]) continue;
          let [from, to] = [v, v];
          while (from > 0 && mask[at(u, from - 1)] && v - from <= thin) from--;
          while (to < tall - 1 && mask[at(u, to + 1)] && to - v <= thin) to++;
          if (to - from < thin) out[at(u, v)] = 0;
        }
      }
  }
  return out;
}

export type Look = { /** Até quantos desenhos tirar da folha. */ most?: number; /** O quanto da beirada não conta, em partes do lado maior. */ edge?: number; /** A pessoa garante que é um desenho: vale mesmo que a tinta cubra a folha toda. */ trust?: boolean };

const lightOf = ({ data, width, height }: Picture) => Float32Array.from({ length: width * height }, (_, at) => (0.3 * data[at * 4] + 0.55 * data[at * 4 + 1] + 0.15 * data[at * 4 + 2]) / 255);

/** O primeiro olhar, leve, para rodar com a câmera ligada: há luz, há folha, e onde ela está. */
export function findSheet(picture: Picture): { corners: [number, number][] | null; lit: number } | "dark" {
  const light = lightOf(picture);
  const lit = quantile(light, 0.9, 7);
  if (lit < 0.13) return "dark";
  const region = sheetOf(light, picture.width, picture.height);
  return { corners: region.edge ? cornersOf(region.mask, region.w, region.h, region.step) : null, lit };
}

/** Os desenhos de uma folha vista de frente. Funciona com papel amassado, sombra, pauta, lápis e canetinha. */
export function readSheet(picture: Picture, { most = 4, edge = 0, trust }: Look = {}): Sheet | Trouble {
  const { data, width, height } = picture;
  const count = width * height;
  const light = lightOf(picture);
  // A beirada da folha não é desenho.
  const rim = edge * Math.max(width, height);
  const inside = (x: number, y: number) => x >= rim && y >= rim && x < width - rim && y < height - rim;
  const paper = paperOf(picture, inside);
  if (paper.spots < 30) return "nosheet";

  // A tinta é o quanto a cor mais apagada caiu em relação ao papel daquele lugar.
  const dark = new Float32Array(count);
  const grey = new Float32Array(count);
  for (let y = 0; y < height; y++) {
    let lit = paper.light(0, y);
    for (let x = 0; x < width; x++) {
      if (x % 4 === 0) lit = paper.light(x, y);
      const at = y * width + x;
      if (!inside(x, y)) continue;
      const parts = [0, 1, 2].map((side) => 1 - data[at * 4 + side] / lit[side]);
      dark[at] = Math.max(0, ...parts);
      grey[at] = Math.max(0, Math.min(...parts));
    }
  }
  // Sombra e dobra são cinza e largas: a média em volta mostra quanto do escuro é só isso.
  const reach = Math.max(4, Math.round(Math.max(width, height) / 42));
  const room = blurred(Float32Array.from(light, (_, at) => Number(inside(at % width, (at / width) | 0))), width, height, reach);
  const near = blurred(grey, width, height, reach);
  const sharp = new Float32Array(count);
  for (let at = 0; at < count; at++) {
    const around = room[at] ? near[at] / room[at] : 0;
    const tinted = dark[at] - grey[at];
    sharp[at] = Math.max(0, dark[at] - Math.min(around, 0.34) * (1 - clamp((tinted - 0.1) * 5, 0, 1)) * (grey[at] > 0.55 ? 0 : 1));
  }
  const noise = quantile(sharp, 0.5, 5);
  const strong = quantile(Float32Array.from(sharp).filter((value) => value > 0.1 + noise), 0.9, 3);
  if (!strong) return "blank";
  const cut = clamp(Math.max(strong * 0.36, noise * 3 + 0.05), 0.085, 0.3);
  // Dois cortes: o traço firme manda, e o fraco encostado nele vem junto.
  const weak = unruled(Uint8Array.from(sharp, (value) => Number(value > cut * 0.62)), width, height);
  const { names, all } = islands(weak, width, height);
  const firm = new Uint32Array(all.length + 1);
  sharp.forEach((value, at) => void (value > cut && firm[names[at]]++));
  const big = Math.max(width, height);
  const kept = all.map(({ size, box }, at) => {
    const long = Math.max(box.w, box.h);
    if (firm[at + 1] < 4 || size < (big / 640) * 6) return false;
    // Linha de caderno e beirada de folha: compridas, finas e retas.
    if (long > big * 0.3 && Math.min(box.w, box.h) < big * 0.014) return false;
    return true;
  });
  const drawn = Uint8Array.from(names, (name) => Number(name > 0 && kept[name - 1]));
  // Pedaços perto um do outro são o mesmo desenho: olho, boca e bigode não ficam para trás.
  const join = Math.max(2, Math.round(big / 90));
  const close = islands(grown(drawn, width, height, join), width, height);
  // Alguns pontos de cada ilha bastam para medir a distância entre duas.
  const some: Spot[][] = close.all.map(() => []);
  for (let y = 0; y < height; y += 3) for (let x = 0; x < width; x += 3) if (drawn[y * width + x]) some[close.names[y * width + x] - 1].push([x, y]);
  const groups = close.all.map((one, at) => ({ ...one, names: new Set([at + 1]), spots: some[at] }));
  const gapOf = (a: Spot[], b: Spot[], enough: number) => {
    const by = Math.max(1, Math.floor(b.length / 120));
    for (let one = 0; one < b.length; one += by) for (const [x, y] of a) if (Math.abs(x - b[one][0]) < enough && Math.hypot(x - b[one][0], y - b[one][1]) < enough) return true;
    return false;
  };
  const biggest = Math.max(1, ...groups.map(({ box }) => Math.hypot(box.w, box.h)));
  const enclosed = (a: Box, b: Box) => b.x > a.x + a.w * 0.15 && b.y > a.y + a.h * 0.1 && b.x + b.w < a.x + a.w * 0.85 && b.y + b.h < a.y + a.h * 0.9;
  const touch = (a: Box, b: Box, room: number) => a.x - room < b.x + b.w && b.x - room < a.x + a.w && a.y - room < b.y + b.h && b.y - room < a.y + a.h;
  for (let merged = true; merged; ) {
    merged = false;
    for (let a = 0; a < groups.length && !merged; a++)
      for (let b = 0; b < groups.length; b++) {
        if (a === b) continue;
        const [one, two] = [groups[a], groups[b]];
        const [far, small] = [Math.hypot(one.box.w, one.box.h), Math.hypot(two.box.w, two.box.h)];
        const reach = small < far * 0.35 ? Math.min(biggest * 0.035, small * 0.8) : 0;
        if (small > far || !touch(one.box, two.box, reach)) continue;
        // Um pequeno perto do grande é parte dele: olho, bigode, pé. Longe, é outro desenho.
        if (reach && !gapOf(one.spots, two.spots, reach) && !(small < far * 0.2 && small > 0 && enclosed(one.box, two.box))) continue;
        // Dois desenhos grandes só se juntam se um estiver quase todo dentro do outro.
        const over = Math.max(0, Math.min(one.box.x + one.box.w, two.box.x + two.box.w) - Math.max(one.box.x, two.box.x)) * Math.max(0, Math.min(one.box.y + one.box.h, two.box.y + two.box.h) - Math.max(one.box.y, two.box.y));
        if (small > far * 0.5 && over < two.box.w * two.box.h * 0.6) continue;
        const [x, y] = [Math.min(one.box.x, two.box.x), Math.min(one.box.y, two.box.y)];
        one.box = { x, y, w: Math.max(one.box.x + one.box.w, two.box.x + two.box.w) - x, h: Math.max(one.box.y + one.box.h, two.box.y + two.box.h) - y };
        one.size += two.size;
        two.names.forEach((name) => one.names.add(name));
        one.spots = one.spots.concat(two.spots);
        groups.splice(b, 1);
        merged = true;
        break;
      }
  }
  const found = groups
    .map((group) => ({ ...group, span: Math.hypot(group.box.w, group.box.h) }))
    .filter(({ span, box }) => span > big * 0.07 && span > biggest * 0.3 && Math.min(box.w, box.h) > big * 0.02)
    .sort((a, b) => b.span - a.span)
    .slice(0, most)
    .map(({ box, names: mine }): Found => {
      const pad = Math.round(big / 60) + 2;
      const wide: Box = { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), w: 0, h: 0 };
      wide.w = Math.min(width, box.x + box.w + pad) - wide.x;
      wide.h = Math.min(height, box.y + box.h + pad) - wide.y;
      const ink = new Uint8Array(wide.w * wide.h);
      const line = new Uint8Array(wide.w * wide.h);
      for (let y = 0; y < wide.h; y++)
        for (let x = 0; x < wide.w; x++) {
          const from = (wide.y + y) * width + wide.x + x;
          if (!drawn[from] || !mine.has(close.names[from])) continue;
          line[y * wide.w + x] = 1;
          ink[y * wide.w + x] = clamp((sharp[from] / strong) * 230, 40, 255);
        }
      return { box: wide, ink, body: bodyOf(line, wide.w, wide.h) };
    });
  if (!found.length) return "blank";
  // Um risco solto dentro de outro desenho é parte dele: guelra, listra, botão.
  for (let small = found.length - 1; small > 0; small--) {
    const inner = found[small];
    const home = found.slice(0, small).find(({ box, body }) => {
      let [inside, all] = [0, 0];
      inner.ink.forEach((one, at) => {
        if (!one) return;
        const [x, y] = [inner.box.x + (at % inner.box.w) - box.x, inner.box.y + ((at / inner.box.w) | 0) - box.y];
        all++;
        if (x >= 0 && y >= 0 && x < box.w && y < box.h && body[y * box.w + x]) inside++;
      });
      return inside > all * 0.75;
    });
    if (!home) continue;
    inner.ink.forEach((one, at) => {
      const [x, y] = [inner.box.x + (at % inner.box.w) - home.box.x, inner.box.y + ((at / inner.box.w) | 0) - home.box.y];
      if (one && x >= 0 && y >= 0 && x < home.box.w && y < home.box.h) home.ink[y * home.box.w + x] = one;
    });
    found.splice(small, 1);
  }
  // Tinta por todo lado e até a beirada: não é um desenho em uma folha, é o resto do mundo.
  const covered = found.reduce((sum, { body }) => sum + body.reduce((all, one) => all + one, 0), 0) / count;
  const { box } = found[0];
  const walls = Number(box.x < 4) + Number(box.y < 4) + Number(box.x + box.w > width - 4) + Number(box.y + box.h > height - 4);
  if (!trust && covered > 0.5 && walls > 2) return "nosheet";
  const mean = [0, 1, 2].map((side) => quantile(Array.from({ length: 200 }, (_, at) => data[(Math.floor(((at + 0.5) / 200) * count) * 4) + side]), 0.7)) as [number, number, number];
  return { found, paper: mean, inks: inksOf(picture, drawn), light: paper.light, strong };
}

/**
 * A silhueta: fecha as frestas do contorno, da menor folga para a maior, até o desenho ter
 * um dentro. Boneco de palito não tem: aí a silhueta é o próprio traço, mais gordo.
 */
export function bodyOf(line: Uint8Array, width: number, height: number) {
  const span = Math.hypot(width, height);
  const drawn = line.reduce((sum, one) => sum + one, 0);
  const pad = Math.round(span * 0.04) + 3;
  const [w, h] = [width + pad * 2, height + pad * 2];
  const room = new Uint8Array(w * h);
  for (let y = 0; y < height; y++) room.set(line.subarray(y * width, (y + 1) * width), (y + pad) * w + pad);
  const far = farFrom(room, w, h);
  let best = line;
  let size = drawn;
  for (const part of [0, 0.006, 0.013, 0.022, 0.032]) {
    const reach = span * part;
    const thick = Uint8Array.from(far, (gap) => Number(gap <= reach));
    // Só o que ficou fechado por dentro conta. Uma curva aberta do desenho continua aberta.
    const hollow = filled(thick, w, h);
    for (let at = 0; at < hollow.length; at++) if (thick[at]) hollow[at] = 0;
    const back = farFrom(hollow, w, h);
    const body = new Uint8Array(line.length);
    let area = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) area += body[y * width + x] = Number(back[(y + pad) * w + x + pad] <= reach + 1 || line[y * width + x]);
    // Uma folga maior só vale se ela descobre um dentro bem maior: senão, ela só borra a forma.
    if (area > size * (part ? 1.5 : 1)) [best, size] = [body, area];
  }
  return size < drawn * 1.25 ? grown(best, width, height, Math.max(1, span * 0.012)) : best;
}

/** As cores mais usadas no desenho, sem repetir as parecidas. */
function inksOf({ data }: Picture, drawn: Uint8Array) {
  const bins = new Map<number, { count: number; sum: [number, number, number] }>();
  drawn.forEach((one, at) => {
    if (!one) return;
    const [r, g, b] = [data[at * 4], data[at * 4 + 1], data[at * 4 + 2]];
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bin = bins.get(key) ?? { count: 0, sum: [0, 0, 0] };
    bin.count++;
    bin.sum = [bin.sum[0] + r, bin.sum[1] + g, bin.sum[2] + b];
    bins.set(key, bin);
  });
  const out: [number, number, number][] = [];
  for (const { count, sum } of [...bins.values()].sort((a, b) => b.count - a.count)) {
    const one = sum.map((value) => Math.round(value / count)) as [number, number, number];
    if (out.every((other) => Math.hypot(other[0] - one[0], other[1] - one[1], other[2] - one[2]) > 70)) out.push(one);
    if (out.length === 5) break;
  }
  return out;
}
