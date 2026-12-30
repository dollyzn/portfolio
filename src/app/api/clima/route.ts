import * as z from "zod";
import { BRASILIA, coarse, readReport, type Report } from "@/island/weather";

const Place = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
const FRESH = 10 * 60_000;
const ROOM = 400;
/** Depois de uma falha, espera um pouco: serviço fora do ar não recebe uma tentativa por visita. */
const AGAIN = 60_000;
/** Consultas novas por hora, somando todo mundo. Dá 7.200 por dia, e a cota grátis do Open-Meteo é de 10 mil. */
const PER_HOUR = 300;
const HOUR = 3_600_000;

const kept = new Map<
  string,
  { until: number; report: Promise<Report | null> }
>();
let hour = 0;
let asked = 0;

async function ask({ lat, lon }: z.infer<typeof Place>) {
  try {
    const query = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      current: "temperature_2m,weather_code,cloud_cover,wind_speed_10m",
      daily: "sunrise,sunset",
      timezone: "auto",
      forecast_days: "1",
    });

    console.log(
      `Clima: ${lat},${lon} → https://api.open-meteo.com/v1/forecast?${query}`,
    );
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?${query}`,
      { cache: "no-store", signal: AbortSignal.timeout(5_000) },
    );
    return response.ok ? readReport(await response.json()) : null;
  } catch {
    return null;
  }
}

/**
 * O clima de um lugar, ou de Brasília quando ninguém diz onde está. A posição
 * chega no corpo, e não no endereço, para não parar no registro de acessos.
 * Sem resposta do serviço devolve null, com 200: a ilha segue com o céu limpo.
 */
export async function POST(request: Request) {
  const body = Place.safeParse(await request.json().catch(() => null));
  const place = body.success
    ? { lat: coarse(body.data.lat), lon: coarse(body.data.lon) }
    : BRASILIA;
  const key = `${place.lat},${place.lon}`;
  const now = Date.now();
  let entry = kept.get(key);
  if (!entry || entry.until < now) {
    if (Math.floor(now / HOUR) !== hour)
      [hour, asked] = [Math.floor(now / HOUR), 0];
    // Brasília passa sempre: é uma consulta só, dividida por todos.
    if (place !== BRASILIA && ++asked > PER_HOUR) return Response.json(null);
    entry = { until: now + FRESH, report: ask(place) };
    kept.delete(key);
    kept.set(key, entry);
    if (kept.size > ROOM) kept.delete(kept.keys().next().value!);
  }
  const report = await entry.report;
  if (!report) entry.until = Math.min(entry.until, now + AGAIN);
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
