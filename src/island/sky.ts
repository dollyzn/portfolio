import type { Air } from "./weather";

/** O céu em uma hora do dia. As cores são 0xrrggbb; o resto vai de 0 a 1 ou é a força da luz. */
export type Sky = {
  /** Alto do céu, meio e linha do horizonte. */
  top: number;
  middle: number;
  low: number;
  /** O horizonte do lado do sol. */
  warm: number;
  sea: number;
  cloud: number;
  /** Luz que vem de cima, luz que volta do chão, e a força delas. */
  above: number;
  below: number;
  fill: number;
  /** A luz do sol, ou da lua. */
  light: number;
  power: number;
  stars: number;
  /** Janelas e lanternas. */
  lamps: number;
};

/** Do fim de uma noite ao começo da outra. Entre dois momentos, o céu mistura os dois. */
const MOMENTS: [hour: number, sky: Sky][] = [
  [0, { top: 0x050a1e, middle: 0x0d1a3c, low: 0x1c3158, warm: 0x24406c, sea: 0x4a6aa8, cloud: 0x2a3a60, above: 0x7d97e0, below: 0x2a3350, fill: 1.7, light: 0xb4c8ff, power: 1.9, stars: 1, lamps: 1 }],
  [4.5, { top: 0x070d25, middle: 0x122048, low: 0x283d68, warm: 0x3a4a78, sea: 0x4c6aa6, cloud: 0x2e3e66, above: 0x7d97e0, below: 0x2a3350, fill: 1.7, light: 0xb4c8ff, power: 1.5, stars: 1, lamps: 1 }],
  [5.4, { top: 0x1a2a5c, middle: 0x4a5490, low: 0xb98a9c, warm: 0xf09a78, sea: 0x7484b8, cloud: 0x8a7ea6, above: 0xa9aee6, below: 0x3a3a50, fill: 1.8, light: 0xffb48a, power: 0, stars: 0.4, lamps: 0.9 }],
  [6.2, { top: 0x3a62a8, middle: 0x8fa3cc, low: 0xf6c3a0, warm: 0xffa45e, sea: 0xa6aed0, cloud: 0xffc3a4, above: 0xd4c8e8, below: 0x5c5048, fill: 1.7, light: 0xffa868, power: 2.1, stars: 0, lamps: 0.45 }],
  [7.6, { top: 0x3d84d0, middle: 0x86bfe8, low: 0xe4e6da, warm: 0xffe2b0, sea: 0xe4e8ee, cloud: 0xfff4e6, above: 0xdcecff, below: 0x86805f, fill: 1.9, light: 0xffe0ac, power: 2.6, stars: 0, lamps: 0 }],
  [10, { top: 0x3a8ae0, middle: 0x7ec1f2, low: 0xd4ecf8, warm: 0xe6f4fa, sea: 0xffffff, cloud: 0xffffff, above: 0xdaf0ff, below: 0x9d9a78, fill: 2.05, light: 0xfff3d8, power: 2.8, stars: 0, lamps: 0 }],
  [15.2, { top: 0x3a8ae0, middle: 0x7ec1f2, low: 0xd4ecf8, warm: 0xeaf2ee, sea: 0xffffff, cloud: 0xffffff, above: 0xdaf0ff, below: 0x9d9a78, fill: 2.05, light: 0xfff3d8, power: 2.8, stars: 0, lamps: 0 }],
  [16.8, { top: 0x3f7cc4, middle: 0x94b8d8, low: 0xf6ddb0, warm: 0xffd488, sea: 0xf0dcc8, cloud: 0xfff0d6, above: 0xe8e2ea, below: 0x8a7458, fill: 1.85, light: 0xffd08a, power: 2.9, stars: 0, lamps: 0.05 }],
  [17.9, { top: 0x2f4688, middle: 0xb0708c, low: 0xff9d5c, warm: 0xffc054, sea: 0xc09cb4, cloud: 0xff9e7c, above: 0xc8a8d8, below: 0x5c4248, fill: 1.6, light: 0xff9250, power: 2.7, stars: 0, lamps: 0.6 }],
  [18.6, { top: 0x1c2658, middle: 0x5c4a86, low: 0xd0788a, warm: 0xf88c68, sea: 0x7c78b0, cloud: 0x8c6494, above: 0x9a90d8, below: 0x383048, fill: 1.8, light: 0xff9a78, power: 0, stars: 0.35, lamps: 1 }],
  [19.8, { top: 0x090f2a, middle: 0x182554, low: 0x344a7c, warm: 0x46507e, sea: 0x5470ae, cloud: 0x36446e, above: 0x7d97e0, below: 0x2a3350, fill: 1.7, light: 0xb4c8ff, power: 1.5, stars: 1, lamps: 1 }],
  [24, { top: 0x050a1e, middle: 0x0d1a3c, low: 0x1c3158, warm: 0x24406c, sea: 0x4a6aa8, cloud: 0x2a3a60, above: 0x7d97e0, below: 0x2a3350, fill: 1.7, light: 0xb4c8ff, power: 1.9, stars: 1, lamps: 1 }],
];
const PLAIN = new Set<keyof Sky>(["fill", "power", "stars", "lamps"]);

/** Fora destas horas quem ilumina é a lua. As duas são o ponto em que a luz passa pelo zero: a sombra troca de lado sem salto. */
const [SUNUP, SUNDOWN] = [5.4, 18.6];
export const isMoonlit = (hour: number) => hour < SUNUP || hour >= SUNDOWN;

const channels = (color: number) => [color >> 16, (color >> 8) & 255, color & 255];
export const blend = (a: number, b: number, part: number) => channels(a).reduce((mixed, from, at) => mixed * 256 + Math.round(from + (channels(b)[at] - from) * part), 0);

export const hourOf = (date: Date) => date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;

export function skyAt(hour: number): Sky {
  const next = Math.max(1, MOMENTS.findIndex(([at]) => at > hour));
  const [from, a] = MOMENTS[next - 1];
  const [to, b] = MOMENTS[next];
  const part = (hour - from) / (to - from);
  return Object.fromEntries((Object.keys(a) as (keyof Sky)[]).map((key) => [key, PLAIN.has(key) ? a[key] + (b[key] - a[key]) * part : blend(a[key], b[key], part)])) as Sky;
}

export const smooth = (value: number, from: number, to: number) => {
  const part = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return part * part * (3 - 2 * part);
};
/** Quanto o céu está fechado: poucas nuvens não apagam o sol. */
export const gloomOf = ({ cover, rain, snow, storm, fog }: Air) => Math.min(1, smooth(cover, 0.5, 1) * 0.86 + rain * 0.12 + snow * 0.08 + storm * 0.2 + fog * 0.14);

/** O mesmo céu, com o tempo de agora: nuvem tira a cor, segura o sol e esconde as estrelas. */
export function under(sky: Sky, air: Air): Sky {
  const gloom = gloomOf(air);
  const grey = (color: number, amount: number, dim: number) => {
    const [r, g, b] = channels(color);
    const tone = (r * 0.3 + g * 0.55 + b * 0.15) * dim;
    return blend(color, [tone * 0.95, tone, tone * 1.07].reduce((mixed, value) => mixed * 256 + Math.min(255, Math.round(value)), 0), gloom * amount);
  };
  const dim = 1 - air.storm * 0.42 - air.rain * 0.12 + air.snow * 0.06;
  const low = grey(sky.low, 0.88, dim * 0.94);
  return {
    top: grey(sky.top, 0.9, dim * (1 + air.fog * 0.2)),
    // Na neblina, o horizonte sobe e toma conta.
    middle: blend(grey(sky.middle, 0.88, dim), low, air.fog * 0.75),
    low,
    warm: blend(sky.warm, low, gloom * 0.85),
    sea: grey(sky.sea, 0.6, dim),
    cloud: grey(sky.cloud, 0.8, dim * 0.9),
    above: grey(sky.above, 0.6, 1),
    below: grey(sky.below, 0.5, 1),
    fill: sky.fill * (1 - gloom * 0.1 - air.storm * 0.22),
    light: grey(sky.light, 0.6, 1),
    power: sky.power * (1 - gloom * 0.82),
    stars: sky.stars * (1 - smooth(gloom, 0.05, 0.6)),
    // Tempo feio, luz acesa.
    lamps: Math.max(sky.lamps, air.storm * 0.75, gloom * 0.3),
  };
}

/** Para onde fica o sol: nasce às 6 de um lado e se põe às 18 do outro. A lua faz o caminho oposto. */
export function sunAt(hour: number): [number, number, number] {
  const turn = ((hour - 6) / 12) * Math.PI;
  const height = 0.52 * Math.sin(turn);
  const flat = Math.cos(height);
  return [Math.cos(turn) * flat, Math.sin(height), -Math.sin(turn) * flat * 0.9 - 0.1];
}

/** Quem colore o céu nesta hora, e com quanta força. */
export function glowOf(hour: number) {
  const day = sunAt(hour);
  const night = sunAt((hour + 12) % 24);
  // No crepúsculo quem colore o céu ainda é o sol, já abaixo da linha.
  const sunny = hour > 4.4 && hour < 19.8;
  return { day, night, moonlit: isMoonlit(hour), from: sunny ? day : night, halo: sunny ? smooth(day[1], -0.3, 0.05) * (1 - smooth(day[1], 0.2, 0.6) * 0.45) : smooth(night[1], 0.1, 0.4) * 0.9 };
}

/** Quanto do ciclo da lua já passou: 0 é nova, 0,5 é cheia. */
export function moonPhase(date: Date) {
  const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
  const CYCLE = 29.530588853 * 86_400_000;
  return (((date.getTime() - NEW_MOON) % CYCLE) + CYCLE) % CYCLE / CYCLE;
}

const luminance = (color: number) => {
  const [r, g, b] = channels(color).map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: number, b: number) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

export const INKS = { light: 0xffffff, dark: 0x0b1626 } as const;
/** O véu atrás do texto, na cor contrária à dele. A mesma medida está em `island.css`. */
export const VEIL = 0.22;
/** O texto fica por cima do alto do céu: claro de noite, escuro de dia. */
export const inkOn = ({ top, middle }: Sky): keyof typeof INKS => {
  const back = blend(top, middle, 0.5);
  return contrast(INKS.light, back) >= contrast(INKS.dark, back) ? "light" : "dark";
};
