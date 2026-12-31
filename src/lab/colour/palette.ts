/** Cor em OKLab: distâncias aqui combinam com o que o olho acha parecido. */
export type Lab = [light: number, a: number, b: number];
export type Swatch = { lab: Lab; /** Parte da imagem, de 0 a 1. O centro vale mais. */ share: number };
export type Pixels = { data: ArrayLike<number>; width: number; height: number };

const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const gamma = (value: number) => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

export function labOf(red: number, green: number, blue: number): Lab {
  const [r, g, b] = [linear(red / 255), linear(green / 255), linear(blue / 255)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

export function rgbOf([light, a, b]: Lab): [number, number, number] {
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((value) => Math.round(gamma(Math.min(1, Math.max(0, value))) * 255)) as [number, number, number];
}

export const hexOf = (lab: Lab) => `#${rgbOf(lab).map((value) => value.toString(16).padStart(2, "0")).join("")}`.toUpperCase();

const chroma = ([, a, b]: Lab) => Math.hypot(a, b);
const hue = ([, a, b]: Lab) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
const gap = (one: Lab, other: Lab) => Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2]);
const mix = (one: Lab, other: Lab, part: number) => one.map((value, at) => value + (other[at] - value) * part) as Lab;

export const COUNT = 5;
const TURNS = 7;
/** Mais perto que isto, duas cores parecem a mesma. */
const SAME = 0.055;

/**
 * As cores de uma imagem, da que mais conta para a que menos conta. `before` é a
 * paleta anterior: partir dela mantém cada cor no seu lugar enquanto a câmera
 * se mexe.
 */
export function paletteOf({ data, width, height }: Pixels, before?: readonly Swatch[]): Swatch[] {
  const points: { lab: Lab; weight: number }[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      const away = Math.hypot((x + 0.5) / width - 0.5, (y + 0.5) / height - 0.5);
      const lab = labOf(data[at], data[at + 1], data[at + 2]);
      // Quem aponta quer a cor do objeto, e não a do fundo: o centro pesa mais, e o cinza, menos.
      points.push({ lab, weight: Math.exp(-((away / 0.3) ** 2)) * (0.4 + Math.min(1, chroma(lab) * 7)) + 0.02 });
    }

  let centres: Lab[] = before?.map(({ lab }) => lab) ?? [];
  if (centres.length < COUNT) {
    centres = [points.reduce((best, one) => (one.weight > best.weight ? one : best)).lab];
    while (centres.length < COUNT) {
      let far = points[0];
      let most = -1;
      for (const point of points) {
        const score = Math.min(...centres.map((centre) => gap(centre, point.lab))) * Math.sqrt(point.weight);
        if (score > most) [far, most] = [point, score];
      }
      centres.push(far.lab);
    }
  }

  let shares: number[] = [];
  for (let turn = 0; turn < TURNS; turn++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    for (const { lab, weight } of points) {
      let nearest = 0;
      for (let at = 1; at < centres.length; at++) if (gap(centres[at], lab) < gap(centres[nearest], lab)) nearest = at;
      const sum = sums[nearest];
      for (let part = 0; part < 3; part++) sum[part] += lab[part] * weight;
      sum[3] += weight;
    }
    centres = centres.map((centre, at) => (sums[at][3] ? (sums[at].slice(0, 3).map((value) => value / sums[at][3]) as Lab) : centre));
    shares = sums.map((sum) => sum[3]);
  }

  const total = shares.reduce((sum, share) => sum + share, 0);
  const found: Swatch[] = [];
  for (const swatch of centres.map((lab, at) => ({ lab, share: shares[at] / total })).toSorted((one, other) => other.share - one.share)) {
    const twin = found.find(({ lab }) => gap(lab, swatch.lab) < SAME);
    if (twin) twin.share += swatch.share;
    else found.push(swatch);
  }
  // Uma parede lisa tem uma cor só: as outras saem dela, mais claras e mais escuras.
  const [main] = found;
  for (let step = 1; found.length < COUNT; step++) {
    const light = main.lab[0] + (step % 2 ? 1 : -1) * 0.13 * Math.ceil(step / 2) * (main.lab[0] > 0.6 ? -1 : 1);
    found.push({ lab: [Math.min(0.97, Math.max(0.12, light)), main.lab[1] * 0.8, main.lab[2] * 0.8], share: 0.02 });
  }
  return found;
}

/** Leva uma paleta até a outra, para a cor não saltar. */
export const blendPalettes = (from: readonly Swatch[], to: readonly Swatch[], part: number): Swatch[] => to.map((swatch, at) => ({ lab: mix(from[at].lab, swatch.lab, part), share: from[at].share + (swatch.share - from[at].share) * part }));

const HUES = [
  [12, "pink"],
  [42, "red"],
  [74, "orange"],
  [112, "yellow"],
  [160, "green"],
  [212, "teal"],
  [278, "blue"],
  [322, "purple"],
  [360, "pink"],
] as const;
export const COLOUR_NAMES = ["pink", "red", "orange", "yellow", "green", "teal", "blue", "purple", "brown", "beige", "grey", "black", "white"] as const;
export type ColourName = (typeof COLOUR_NAMES)[number];

/** O nome comum da cor, e se é clara ou escura. */
export function nameOf(lab: Lab): { name: ColourName; tone: "light" | "dark" | "plain" } {
  const [light] = lab;
  const vivid = chroma(lab);
  const turn = hue(lab);
  if (light < 0.2) return { name: "black", tone: "plain" };
  if (vivid < 0.03) return light > 0.94 ? { name: "white", tone: "plain" } : { name: "grey", tone: light > 0.75 ? "light" : light < 0.42 ? "dark" : "plain" };
  if (turn > 28 && turn < 100 && light < 0.56 && vivid < 0.15) return { name: "brown", tone: light < 0.36 ? "dark" : "plain" };
  if (turn > 45 && turn < 110 && light > 0.7 && vivid < 0.085) return { name: "beige", tone: light < 0.8 ? "dark" : "plain" };
  return { name: HUES.find(([limit]) => turn < limit)![1], tone: light > 0.8 && turn > 112 ? "light" : light < 0.42 ? "dark" : "plain" };
}

const luminance = (lab: Lab) => {
  const [r, g, b] = rgbOf(lab).map((value) => linear(value / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrastOf(one: Lab, other: Lab) {
  const [low, high] = [luminance(one), luminance(other)].toSorted((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

/** A mesma cor, clareada ou escurecida até dar leitura sobre o fundo. */
export function legible(lab: Lab, ground: Lab, least = 4.6): Lab {
  const way = ground[0] > 0.55 ? -0.02 : 0.02;
  let [light, a, b] = lab;
  light = Math.min(0.97, Math.max(0.03, light));
  while (contrastOf([light, a, b], ground) < least && light > 0.02 && light < 0.98) {
    light += way;
    a *= 0.985;
    b *= 0.985;
  }
  return [light, a, b];
}

/** As cores da tela, tiradas da paleta: o fundo, os cartões, o texto e o destaque. */
export function themeOf(palette: readonly Swatch[], dark: boolean) {
  const [main] = palette;
  const tint = (light: number, most: number): Lab => {
    const part = Math.min(1, most / Math.max(0.001, chroma(main.lab)));
    return [light, main.lab[1] * part, main.lab[2] * part];
  };
  const brightest = palette.toSorted((one, other) => chroma(other.lab) - chroma(one.lab))[0];
  const raised = tint(dark ? 0.21 : 0.975, dark ? 0.03 : 0.016);
  const surface = tint(dark ? 0.29 : 0.93, dark ? 0.04 : 0.03);
  return {
    page: raised,
    raised,
    surface,
    ink: tint(dark ? 0.96 : 0.19, 0.03),
    soft: legible(tint(dark ? 0.8 : 0.42, 0.045), surface),
    quiet: legible(tint(dark ? 0.7 : 0.5, 0.045), surface),
    line: tint(dark ? 0.36 : 0.87, 0.04),
    accent: legible(brightest.lab, raised),
  };
}
