export type Place = { lat: number; lon: number };
export type Vector = [x: number, y: number, z: number];
/** Nome em português, nome em inglês, latitude e longitude. */
export type City = [pt: string, en: string, lat: number, lon: number];

const RAD = Math.PI / 180;
const EARTH = 6371;
const DAY = 86_400_000;

const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** O ponto que sairia do outro lado se a gente cavasse reto para baixo. */
export const antipodeOf = ({ lat, lon }: Place): Place => ({ lat: lat === 0 ? 0 : -lat, lon: wrap(lon + 180) });

/** Do centro da Terra para o lugar: `y` aponta para o polo norte. */
export const vectorOf = ({ lat, lon }: Place): Vector => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.sin(lat * RAD), -Math.cos(lat * RAD) * Math.sin(lon * RAD)];
export const placeOf = ([x, y, z]: Vector): Place => ({ lat: Math.asin(Math.min(1, Math.max(-1, y))) / RAD, lon: Math.atan2(-z, x) / RAD });

const dot = (one: Vector, other: Vector) => one[0] * other[0] + one[1] * other[1] + one[2] * other[2];

export const kmBetween = (one: Place, other: Place) => Math.acos(Math.min(1, Math.max(-1, dot(vectorOf(one), vectorOf(other))))) * EARTH;

export function nearestTo(place: Place, cities: readonly City[]) {
  let best = cities[0];
  let km = Infinity;
  for (const city of cities) {
    const away = kmBetween(place, { lat: city[2], lon: city[3] });
    if (away < km) [best, km] = [city, away];
  }
  return { city: best, km };
}

/** Onde o Sol está a pino neste instante. Erra menos de um grau, o que dá uns 4 minutos no nascer do sol. */
export function sunAt(time: number): Place {
  const date = new Date(time);
  const day = (time - Date.UTC(date.getUTCFullYear(), 0, 1)) / DAY;
  const turn = (2 * Math.PI * (day - 0.5)) / 365.25;
  const lat = (0.006918 - 0.399912 * Math.cos(turn) + 0.070257 * Math.sin(turn) - 0.006758 * Math.cos(2 * turn) + 0.000907 * Math.sin(2 * turn)) / RAD;
  // O Sol do relógio e o do céu se desencontram em até 16 minutos ao longo do ano.
  const late = 229.18 * (0.000075 + 0.001868 * Math.cos(turn) - 0.032077 * Math.sin(turn) - 0.014615 * Math.cos(2 * turn) - 0.040849 * Math.sin(2 * turn));
  const minutes = (time % DAY) / 60_000;
  return { lat, lon: wrap((720 - minutes - late) / 4) };
}

/** Altura do Sol sobre o horizonte, em graus. */
export const sunHeight = (place: Place, time: number) => Math.asin(Math.min(1, Math.max(-1, dot(vectorOf(place), vectorOf(sunAt(time)))))) / RAD;

export const LIGHTS = ["day", "low", "twilight", "night"] as const;
export const lightOf = (height: number): (typeof LIGHTS)[number] => (height > 8 ? "day" : height > -0.8 ? "low" : height > -14 ? "twilight" : "night");

/** O fuso do alto-mar, em segundos: uma hora a cada 15 graus. Em terra, só o serviço de clima sabe o fuso certo. */
export const seaOffset = (lon: number) => Math.round(lon / 15) * 3600 || 0;
