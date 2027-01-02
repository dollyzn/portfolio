export type Rgb = [number, number, number];
/** As cores do mundo, de 0 a 1. */
export type Palette = Record<"sky" | "far" | "near" | "field" | "sea" | "foam" | "sun" | "stroke" | "leaf", Rgb>;

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

/** Matiz em voltas, vivacidade e claridade. */
export function hueOf([r, g, b]: Rgb): [number, number, number] {
  const [top, low] = [Math.max(r, g, b), Math.min(r, g, b)];
  const [gap, light] = [top - low, (top + low) / 2];
  if (!gap) return [0, 0, light];
  const turn = top === r ? ((g - b) / gap + 6) % 6 : top === g ? (b - r) / gap + 2 : (r - g) / gap + 4;
  return [turn / 6, gap / (1 - Math.abs(2 * light - 1) || 1), light];
}
export function toned(hue: number, much: number, light: number): Rgb {
  const gap = much * Math.min(light, 1 - light);
  return [0, 8, 4].map((step) => {
    const at = (step + hue * 12) % 12;
    return light - gap * Math.max(-1, Math.min(at - 3, 9 - at, 1));
  }) as Rgb;
}

/**
 * Um mundo pintado com as canetas da pessoa. Cada morro, o mar e o sol puxam uma das cores do
 * desenho; com um lápis só, tudo é papel e grafite, e o sol é a única cor.
 */
export function paletteOf(inks: readonly Rgb[], night: boolean): Palette {
  const all = inks.map((ink) => hueOf(ink.map((part) => part / 255) as Rgb));
  const bright = all.filter(([, much, light]) => much > 0.24 && light > 0.1 && light < 0.93);
  const dark = inks.length ? [...inks].sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2])[0] : ([40, 38, 44] as Rgb);
  const pick = (at: number, fallback: number) => bright[at % bright.length]?.[0] ?? fallback;
  // O mar fica com a mais azul das canetas. Sem nenhuma, com a que sobrou.
  const blue = bright.length ? [...bright].sort((a, b) => Math.abs(a[0] - 0.56) - Math.abs(b[0] - 0.56))[0][0] : 0.58;
  const [hill, field, sky] = bright.length ? [pick(0, 0), pick(1, 0), pick(2, 0)] : [0.11, 0.11, 0.11];
  const much = bright.length ? clamp(0.3 + bright.length * 0.12, 0.3, 0.66) : 0.14;
  const warm = bright.find(([hue]) => hue < 0.17 || hue > 0.94)?.[0] ?? 0.035;
  const ink = hueOf(dark.map((part) => part / 255) as Rgb);
  return night
    ? { sky: toned(bright.length ? sky : 0.64, much * 0.8, 0.11), far: toned(bright.length ? hill : 0.64, much * 0.85, 0.2), near: toned(bright.length ? field : 0.64, much * 0.9, 0.27), field: toned(bright.length ? hill : 0.64, much * 0.9, 0.36), sea: toned(bright.length ? blue : 0.6, much + 0.1, 0.25), foam: toned(bright.length ? blue : 0.6, much * 0.8, 0.46), sun: toned(0.13, 0.75, 0.88), stroke: toned(ink[0], ink[1] * 0.5, 0.9), leaf: toned(bright.length ? field : 0.64, much, 0.5) }
    : { sky: toned(sky, much * 0.9, 0.9), far: toned(hill, much, 0.78), near: toned(field, much, 0.7), field: toned(hill, much * 1.05, 0.86), sea: toned(blue, much + 0.14, 0.66), foam: toned(blue, much, 0.84), sun: toned(warm, 0.86, 0.6), stroke: toned(ink[0], ink[1], clamp(ink[2], 0.1, 0.29)), leaf: toned(field, much + 0.1, 0.52) };
}
