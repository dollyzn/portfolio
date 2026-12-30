/** O ar de agora, em partes de 0 a 1. A cena mistura um no outro quando o tempo muda. */
export type Air = { cover: number; rain: number; snow: number; fog: number; storm: number; wind: number };
export const KINDS = ["clear", "partly", "cloudy", "rain", "storm", "snow", "fog"] as const;
export type Kind = (typeof KINDS)[number];

/** Para espiar cada tempo, e o ponto de partida do tempo de verdade. */
export const AIRS: Record<Kind, Air> = {
  clear: { cover: 0.08, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.15 },
  partly: { cover: 0.45, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.2 },
  cloudy: { cover: 0.95, rain: 0, snow: 0, fog: 0.05, storm: 0, wind: 0.25 },
  rain: { cover: 0.95, rain: 0.7, snow: 0, fog: 0.1, storm: 0, wind: 0.35 },
  storm: { cover: 1, rain: 1, snow: 0, fog: 0.12, storm: 1, wind: 0.8 },
  snow: { cover: 0.9, rain: 0, snow: 0.8, fog: 0.15, storm: 0, wind: 0.2 },
  fog: { cover: 0.7, rain: 0, snow: 0, fog: 1, storm: 0, wind: 0.05 },
};

/** O que a página precisa saber de um lugar. As horas são do relógio de lá. */
export type Report = { temperature: number; kind: Kind; air: Air; /** Distância do UTC, em segundos. */ offset: number; sunrise: number; sunset: number };

export const BRASILIA = { lat: -15.8, lon: -47.9 };
/** Uma casa decimal dá uns 10 km: basta para o clima e não diz onde a pessoa mora. */
export const coarse = (degrees: number) => Math.round(degrees * 10) / 10;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Os códigos da OMM que o Open-Meteo usa. */
export function kindOf(code: number): Kind {
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 51) return "rain";
  if (code === 45 || code === 48) return "fog";
  return code >= 3 ? "cloudy" : code === 2 ? "partly" : "clear";
}
/** Do chuvisco ao temporal, e do floco solto à nevasca. */
const DOWNPOUR: Record<number, number> = { 51: 0.2, 53: 0.3, 55: 0.4, 56: 0.25, 57: 0.4, 61: 0.45, 63: 0.7, 65: 1, 66: 0.45, 67: 0.9, 80: 0.5, 81: 0.75, 82: 1, 71: 0.35, 73: 0.65, 75: 1, 77: 0.4, 85: 0.5, 86: 1 };

const hourIn = (time: unknown) => {
  const [, hours, minutes] = String(time).match(/T(\d\d):(\d\d)/) ?? [];
  return hours ? Number(hours) + Number(minutes) / 60 : NaN;
};

/** Lê a resposta do Open-Meteo. Se o formato mudar, devolve null, e a ilha fica com o céu limpo. */
export function readReport(answer: unknown): Report | null {
  const { current, daily, utc_offset_seconds: offset } = (answer ?? {}) as { current?: Record<string, unknown>; daily?: Record<string, unknown[]>; utc_offset_seconds?: unknown };
  const [temperature, code, cover, wind] = ["temperature_2m", "weather_code", "cloud_cover", "wind_speed_10m"].map((key) => current?.[key]);
  if (![temperature, code, cover, wind, offset].every((value) => typeof value === "number" && Number.isFinite(value))) return null;
  const kind = kindOf(code as number);
  const base = AIRS[kind];
  const pour = DOWNPOUR[code as number];
  const [sunrise, sunset] = [hourIn(daily?.sunrise?.[0]), hourIn(daily?.sunset?.[0])];
  // Perto dos polos o sol pode não nascer: aí vale um dia comum.
  const usual = sunset - sunrise > 3 && sunset - sunrise < 21;
  return {
    temperature: Math.round(temperature as number),
    kind,
    air: {
      ...base,
      cover: clamp(kind === "rain" || kind === "storm" || kind === "snow" ? Math.max(0.7, (cover as number) / 100) : (cover as number) / 100),
      rain: base.rain && kind === "rain" ? (pour ?? base.rain) : base.rain,
      snow: base.snow && (pour ?? base.snow),
      wind: clamp((wind as number) / 55),
    },
    offset: offset as number,
    sunrise: usual ? sunrise : 6,
    sunset: usual ? sunset : 18,
  };
}

/** As horas do céu são de um dia que nasce às 6 e se põe às 18. Aqui elas viram as do lugar, e o contrário. */
type Day = Pick<Report, "sunrise" | "sunset">;
const bend = (hour: number, [from, to]: [number, number], [start, end]: [number, number]) => {
  const light = hour >= from && hour < to;
  const since = light ? hour - from : (hour - to + 24) % 24;
  const part = since / (light ? to - from : 24 - (to - from));
  return ((light ? start + part * (end - start) : end + part * (24 - (end - start))) + 24) % 24;
};
export const toSky = (clock: number, { sunrise, sunset }: Day) => bend(clock, [sunrise, sunset], [6, 18]);
export const toClock = (hour: number, { sunrise, sunset }: Day) => bend(hour, [6, 18], [sunrise, sunset]);

/** Que horas são em um lugar, pela distância dele do UTC. */
export const clockAt = (now: number, offset: number) => ((now / 1000 + offset) % 86_400) / 3600;
