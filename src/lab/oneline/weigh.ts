/** Da imagem para um mapa de quanto lápis cada ponto pede. Tudo entre 0 e 1. */
export type Plate = { width: number; height: number; /** O claro e o escuro. */ light: Float32Array; /** De 0, fundo, a 1, pessoa. Sem ela, tudo conta. */ mask?: Float32Array | null };
export type Mark = { x: number; y: number; /** O raio, em pontos da imagem. */ far: number; /** Quanto este lugar importa. */ loud: number };

/** Borra com três passadas de caixa: fica igual a um borrão de verdade, e o custo não depende do raio. */
export function blur(from: Float32Array, width: number, height: number, far: number) {
  let [read, write] = [Float32Array.from(from), new Float32Array(from.length)];
  const sweep = (long: number, lines: number, step: number, jump: number) => {
    const size = far * 2 + 1;
    for (let line = 0; line < lines; line++) {
      const start = line * jump;
      let sum = 0;
      for (let at = -far; at <= far; at++) sum += read[start + Math.min(long - 1, Math.max(0, at)) * step];
      for (let at = 0; at < long; at++) {
        write[start + at * step] = sum / size;
        sum += read[start + Math.min(long - 1, at + far + 1) * step] - read[start + Math.max(0, at - far) * step];
      }
    }
    [read, write] = [write, read];
  };
  for (let pass = 0; pass < 3; pass++) {
    sweep(width, height, 1, width);
    sweep(height, width, width, 1);
  }
  return read;
}

const smooth = (from: number, to: number, value: number) => {
  const part = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return part * part * (3 - 2 * part);
};

/** O claro e o escuro que valem são os da pessoa: um fundo preto não pode apagar o cabelo. */
function ends(light: Float32Array, mask: Float32Array | null) {
  const bins = new Uint32Array(256);
  let count = 0;
  for (let at = 0; at < light.length; at++) {
    if (mask && mask[at] < 0.5) continue;
    bins[Math.min(255, Math.max(0, Math.round(light[at] * 255)))]++;
    count++;
  }
  const find = (part: number) => {
    let sum = 0;
    for (let bin = 0; bin < 256; bin++) if ((sum += bins[bin]) >= count * part) return bin / 255;
    return 1;
  };
  const [low, high] = [find(0.03), find(0.94)];
  return high - low < 0.08 ? [low - 0.04, high + 0.04] : [low, high];
}

export function weigh({ width, height, light, mask = null }: Plate, marks: readonly Mark[] = []) {
  const size = Math.max(width, height);
  const near = blur(light, width, height, 1);
  const wide = blur(light, width, height, Math.max(2, Math.round(size * 0.012)));
  const room = blur(light, width, height, Math.max(6, Math.round(size * 0.09)));
  const [low, high] = ends(light, mask);
  const out = new Float32Array(light.length);
  // Só a máscara lisa: a borda dela também vira traço, e um serrilhado viraria tremido.
  const cut = mask && blur(mask, width, height, 2);
  for (let at = 0; at < out.length; at++) {
    const inside = cut ? smooth(0.35, 0.75, cut[at]) : 1;
    if (inside < 0.01) continue;
    // O tom, comparado em parte com a vizinhança: uma sombra no rosto não vira uma mancha.
    const value = near[at] * 0.72 + (near[at] - room[at] + (low + high) / 2) * 0.28;
    const dark = Math.min(1, Math.max(0, (high - value) / (high - low)));
    // A linha: onde é mais escuro que logo ao lado.
    const line = Math.min(1, Math.max(0, (wide[at] - near[at]) / (high - low)) * 5.5);
    out[at] = (Math.min(0.62, dark ** 2.1 * 0.8) + line * 0.75) * inside;
  }
  if (cut) {
    // O contorno da pessoa, mesmo de roupa clara em parede clara.
    for (let y = 1; y < height - 1; y++)
      for (let x = 1; x < width - 1; x++) {
        const at = y * width + x;
        out[at] = Math.max(out[at], Math.min(0.5, Math.hypot(cut[at + 1] - cut[at - 1], cut[at + width] - cut[at - width]) * 1.3));
      }
  }
  for (const { x, y, far, loud } of marks) {
    const reach = Math.ceil(far * 1.6);
    for (let row = Math.max(0, Math.floor(y - reach)); row <= Math.min(height - 1, y + reach); row++)
      for (let column = Math.max(0, Math.floor(x - reach)); column <= Math.min(width - 1, x + reach); column++) {
        const part = 1 - Math.hypot(column - x, row - y) / reach;
        const at = row * width + column;
        if (part > 0) out[at] = Math.min(1, Math.max(out[at], out[at] * (1 + (loud - 1) * part) + 0.02 * part * loud));
      }
  }
  // Os lados da folha se desfazem em pontas soltas, e não em um corte reto.
  for (let y = 0; y < height; y++) {
    const ragged = width * (0.035 + 0.03 * Math.sin(y * 0.21) + 0.025 * Math.sin(y * 0.083 + 1));
    for (let x = 0; x < width; x++) {
      const near = Math.min(x, width - 1 - x);
      if (near < ragged) out[y * width + x] = 0;
    }
  }
  return out;
}
