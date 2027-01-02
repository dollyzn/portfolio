/**
 * Um toque em cima de um objeto, e o objeto inteiro: sem modelo pronto e sem marcador. Duas paletas
 * disputam cada ponto, a do que foi tocado e a da mesa em volta, e os contornos da foto decidem os empates.
 */
export type Picture = { data: Uint8ClampedArray; width: number; height: number };
/** Claro e cor separados, de 0 a 255 cada: a sombra mexe no primeiro e quase não mexe nos outros. */
export type Tones = { width: number; height: number; light: Float32Array; warm: Float32Array; green: Float32Array };
export type Shape = { /** O canto do recorte na foto. */ left: number; top: number; width: number; height: number; mask: Uint8Array; area: number; x: number; y: number; /** De 0 a 1: o quanto a borda achada separa duas coisas diferentes. */ sure: number };

export function tonesOf({ data, width, height }: Picture): Tones {
  const [light, warm, green] = [new Float32Array(width * height), new Float32Array(width * height), new Float32Array(width * height)];
  for (let at = 0, from = 0; at < light.length; at++, from += 4) {
    const [r, g, b] = [data[from], data[from + 1], data[from + 2]];
    const y = 0.3 * r + 0.59 * g + 0.11 * b;
    light[at] = y;
    // A cor dividida pelo claro: a mesma mesa na sombra continua a mesma mesa.
    const k = 110 / (y + 34);
    warm[at] = 128 + (r - b) * k * 0.5;
    green[at] = 128 + (g - (r + b) / 2) * k;
  }
  return { width, height, light, warm, green };
}

const BINS = [12, 16, 16] as const;
const SIZE = BINS[0] * BINS[1] * BINS[2];
/** Espalha um pouco cada cor contada: poucos pontos já formam uma paleta. */
function blurBins(bins: Float32Array) {
  const [a, b, c] = BINS;
  let from = bins;
  for (const [step, count] of [[1, c], [c, b], [b * c, a]] as const) {
    const to = new Float32Array(SIZE);
    for (let at = 0; at < SIZE; at++) {
      const place = Math.floor(at / step) % count;
      to[at] = from[at] * 0.5 + (place ? from[at - step] : from[at]) * 0.25 + (place < count - 1 ? from[at + step] : from[at]) * 0.25;
    }
    from = to;
  }
  return from;
}

/** Os tamanhos de objeto que ele tenta, em relação ao lado menor da foto. */
const REACHES = [0.035, 0.06, 0.095, 0.14, 0.2, 0.28];

/** Metade do tamanho: objeto grande não precisa de tanto ponto. */
function halve({ width, height, light, warm, green }: Tones): Tones {
  const [w, h] = [width >> 1, height >> 1];
  const small = (from: Float32Array) => {
    const to = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const at = y * 2 * width + x * 2;
        to[y * w + x] = (from[at] + from[at + 1] + from[at + width] + from[at + width + 1]) / 4;
      }
    return to;
  };
  return { width: w, height: h, light: small(light), warm: small(warm), green: small(green) };
}

/** Do menor ao maior, fica o recorte com a melhor borda. Os grandes são procurados em uma foto com metade do tamanho. */
export function cutOut(tones: Tones, px: number, py: number): Shape | null {
  const side = Math.min(tones.width, tones.height);
  const few = (reach: number) => reach * side > 24;
  const fine = search(tones, px, py, REACHES.filter((reach) => !few(reach)));
  const rough = search(halve(tones), px / 2, py / 2, REACHES.filter(few));
  if (!rough || (fine && !beats(rough, fine, 2))) return fine;
  const [width, height] = [rough.width * 2, rough.height * 2];
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) mask[y * width + x] = rough.mask[(y >> 1) * rough.width + (x >> 1)];
  return { left: rough.left * 2, top: rough.top * 2, width, height, mask, area: rough.area * 4, x: rough.x * 2 + 0.5, y: rough.y * 2 + 0.5, sure: rough.sure };
}

type Found = Shape & { /** A nota do recorte. */ worth: number; /** Quanto da borda separa duas partes da mesma cor: ele parou no meio do objeto. */ leak: number };
/** O maior ganha quando é melhor, ou quando o menor cabe inteiro nele e a borda do menor vaza. `k`: quantas vezes a foto do maior é menor. */
function beats(large: Found, small: Found, k = 1) {
  if (large.worth > small.worth) return true;
  if (small.leak < 0.025 || large.area * k * k > small.area * 3.2 || large.worth < small.worth * (1 - Math.min(0.4, small.leak * 4))) return false;
  let [inside, all] = [0, 0];
  for (let at = 0; at < small.mask.length; at += 3) {
    if (!small.mask[at]) continue;
    const [x, y] = [Math.floor((small.left + (at % small.width)) / k) - large.left, Math.floor((small.top + Math.floor(at / small.width)) / k) - large.top];
    all++;
    if (x >= 0 && y >= 0 && x < large.width && y < large.height && large.mask[y * large.width + x]) inside++;
  }
  return inside > all * 0.9;
}

function search(tones: Tones, px: number, py: number, reaches: readonly number[]): Found | null {
  const { width, height, light, warm, green } = tones;
  const side = Math.min(width, height);
  let best: Found | null = null;
  for (const part of reaches) {
    const reach = part * side;
    const far = Math.ceil(reach * 2.4 + 6);
    const [x0, y0, x1, y1] = [Math.max(0, Math.round(px) - far), Math.max(0, Math.round(py) - far), Math.min(width, Math.round(px) + far + 1), Math.min(height, Math.round(py) + far + 1)];
    const [w, h] = [x1 - x0, y1 - y0];
    if (w < 8 || h < 8) continue;
    const count = w * h;
    const bin = new Uint16Array(count);
    const [L, A, B] = [new Float32Array(count), new Float32Array(count), new Float32Array(count)];
    const near = new Float32Array(count);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const [at, from] = [y * w + x, (y + y0) * width + x + x0];
        [L[at], A[at], B[at]] = [light[from], warm[from], green[from]];
        const [i, j, k] = [Math.min(BINS[0] - 1, (L[at] / 256) * BINS[0]) | 0, Math.max(0, Math.min(BINS[1] - 1, ((A[at] - 64) / 160) * BINS[1])) | 0, Math.max(0, Math.min(BINS[2] - 1, ((B[at] - 88) / 80) * BINS[2])) | 0];
        bin[at] = (i * BINS[1] + j) * BINS[2] + k;
        near[at] = Math.hypot(x + x0 - px, y + y0 - py) / reach;
      }
    // Quanto cada ponto se parece com o vizinho da direita e o de baixo.
    let rough = 0;
    const step = (at: number, to: number) => ((L[at] - L[to]) ** 2) * 0.55 + (A[at] - A[to]) ** 2 * 1.5 + (B[at] - B[to]) ** 2 * 2.2;
    for (let at = 0; at < count - w; at += 3) rough += step(at, at + w);
    const beta = 1 / Math.max(18, (rough / (count / 3)) * 2);
    const [right, down] = [new Float32Array(count), new Float32Array(count)];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const at = y * w + x;
        if (x < w - 1) right[at] = Math.exp(-step(at, at + 1) * beta);
        if (y < h - 1) down[at] = Math.exp(-step(at, at + w) * beta);
      }
    let odds = new Float32Array(count);
    for (let at = 0; at < count; at++) odds[at] = Math.max(0.02, Math.min(0.98, 1.25 - near[at] * 0.75));
    for (let round = 0; round < 7; round++) {
      let [mine, rest]: Float32Array[] = [new Float32Array(SIZE), new Float32Array(SIZE)];
      let [mines, rests] = [0, 0];
      for (let at = 0; at < count; at++) {
        mine[bin[at]] += odds[at];
        rest[bin[at]] += 1 - odds[at];
        mines += odds[at];
        rests += 1 - odds[at];
      }
      [mine, rest] = [blurBins(mine), blurBins(rest)];
      const said = new Float32Array(count);
      for (let at = 0; at < count; at++) {
        const [m, r] = [mine[bin[at]] / mines + 1e-5, rest[bin[at]] / rests + 1e-5];
        let lean = Math.log(m / r) * 0.9;
        lean += near[at] < 0.35 ? 2.5 : near[at] > 2.1 ? -5 : 0.5 - near[at] * 0.55;
        said[at] = Math.max(-5, Math.min(5, lean));
      }
      // Os vizinhos parecidos se convencem; onde há contorno, cada lado fica com a sua opinião.
      let now = said.map((value) => 1 / (1 + Math.exp(-value)));
      for (let pass = 0; pass < 14; pass++) {
        const next = new Float32Array(count);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const at = y * w + x;
            let pull = 0;
            if (x) pull += right[at - 1] * (now[at - 1] - 0.5);
            if (x < w - 1) pull += right[at] * (now[at + 1] - 0.5);
            if (y) pull += down[at - w] * (now[at - w] - 0.5);
            if (y < h - 1) pull += down[at] * (now[at + w] - 0.5);
            next[at] = 1 / (1 + Math.exp(-(said[at] + pull * 5)));
          }
        now = next;
      }
      odds = now;
    }
    const shape = settle(odds, w, h, Math.round(px) - x0, Math.round(py) - y0);
    if (!shape) continue;
    // A nota: a borda corta contornos de verdade, as paletas são diferentes e o pedaço não saiu do alcance.
    let [edge, walls, edgeOut, weak] = [0, 0, 0, 0];
    const wall = (at: number, to: number, same: number) => {
      if (shape.mask[at] === shape.mask[to]) return;
      edge += 1 - same;
      weak += same > 0.8 ? 1 : 0;
      walls++;
    };
    for (let y = 0; y < h - 1; y++)
      for (let x = 0; x < w - 1; x++) {
        const at = y * w + x;
        wall(at, at + 1, right[at]);
        wall(at, at + w, down[at]);
        if (shape.mask[at] && near[at] > 2) edgeOut++;
      }
    const [inner, outer] = [new Float32Array(SIZE), new Float32Array(SIZE)];
    let others = 0;
    for (let at = 0; at < count; at++) {
      if (shape.mask[at]) inner[bin[at]]++;
      else {
        outer[bin[at]]++;
        others++;
      }
    }
    const [one, two] = [blurBins(inner), blurBins(outer)];
    let common = 0;
    for (let at = 0; at < SIZE; at++) common += Math.sqrt((one[at] / shape.area) * (two[at] / Math.max(1, others)));
    const touches = (x0 === 0 && shape.x0 === 0) || (y0 === 0 && shape.y0 === 0) || (x1 === width && shape.x1 === w - 1) || (y1 === height && shape.y1 === h - 1);
    const fills = shape.area / (Math.PI * reach * reach);
    const sure = Math.max(0, (edge / Math.max(1, walls)) * (1 - common * common) * (1 - Math.min(1, (edgeOut / shape.area) * 6)) * (touches ? 0.5 : 1));
    const worth = sure * Math.min(1, 0.55 + fills * 0.6);
    const [cw, ch] = [shape.x1 - shape.x0 + 1, shape.y1 - shape.y0 + 1];
    const mask = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) mask[y * cw + x] = shape.mask[(y + shape.y0) * w + x + shape.x0];
    const found = { left: x0 + shape.x0, top: y0 + shape.y0, width: cw, height: ch, mask, area: shape.area, x: x0 + shape.mx, y: y0 + shape.my, sure, worth, leak: weak / Math.max(1, walls) };
    if (!best || beats(found, best)) best = found;
  }
  return best;
}

/** O pedaço que contém o toque, com os buracos tapados e sem os fiapos. */
function settle(odds: Float32Array, w: number, h: number, px: number, py: number) {
  const solid = Uint8Array.from(odds, (value) => (value > 0.5 ? 1 : 0));
  const flood = (from: number[], open: (at: number) => boolean) => {
    const seen = new Uint8Array(w * h);
    const line = from.filter(open);
    for (const at of line) seen[at] = 1;
    while (line.length) {
      const at = line.pop()!;
      const x = at % w;
      for (const to of [x ? at - 1 : -1, x < w - 1 ? at + 1 : -1, at - w, at + w])
        if (to >= 0 && to < w * h && !seen[to] && open(to)) {
          seen[to] = 1;
          line.push(to);
        }
    }
    return seen;
  };
  const start: number[] = [];
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (px + x >= 0 && px + x < w && py + y >= 0 && py + y < h) start.push((py + y) * w + px + x);
  const piece = flood(start, (at) => solid[at] === 1);
  const rim: number[] = [];
  for (let x = 0; x < w; x++) rim.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) rim.push(y * w, y * w + w - 1);
  const outside = flood(rim, (at) => !piece[at]);
  const mask = new Uint8Array(w * h);
  let [area, mx, my, x0, y0, x1, y1] = [0, 0, 0, w, h, 0, 0];
  for (let at = 0; at < mask.length; at++) {
    if (outside[at]) continue;
    const [x, y] = [at % w, (at / w) | 0];
    mask[at] = 1;
    area++;
    mx += x;
    my += y;
    [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  }
  return area < 24 ? null : { mask, area, mx: mx / area, my: my / area, x0, y0, x1, y1 };
}
