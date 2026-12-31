/** Nome em português, em inglês, latitude, longitude e fuso. */
export const CITIES = [
  ["Brasília", "Brasília", -15.79, -47.88, "America/Sao_Paulo"],
  ["São Paulo", "São Paulo", -23.55, -46.63, "America/Sao_Paulo"],
  ["Rio de Janeiro", "Rio de Janeiro", -22.91, -43.17, "America/Sao_Paulo"],
  ["Porto Alegre", "Porto Alegre", -30.03, -51.23, "America/Sao_Paulo"],
  ["Salvador", "Salvador", -12.97, -38.5, "America/Bahia"],
  ["Recife", "Recife", -8.05, -34.88, "America/Recife"],
  ["Belém", "Belém", -1.46, -48.5, "America/Belem"],
  ["Manaus", "Manaus", -3.12, -60.02, "America/Manaus"],
  ["Buenos Aires", "Buenos Aires", -34.6, -58.38, "America/Argentina/Buenos_Aires"],
  ["Santiago", "Santiago", -33.45, -70.67, "America/Santiago"],
  ["Cidade do México", "Mexico City", 19.43, -99.13, "America/Mexico_City"],
  ["Los Angeles", "Los Angeles", 34.05, -118.24, "America/Los_Angeles"],
  ["Chicago", "Chicago", 41.88, -87.63, "America/Chicago"],
  ["Nova York", "New York", 40.71, -74.01, "America/New_York"],
  ["Lisboa", "Lisbon", 38.72, -9.14, "Europe/Lisbon"],
  ["Londres", "London", 51.51, -0.13, "Europe/London"],
  ["Paris", "Paris", 48.86, 2.35, "Europe/Paris"],
  ["Berlim", "Berlin", 52.52, 13.4, "Europe/Berlin"],
  ["Tromsø", "Tromsø", 69.65, 18.96, "Europe/Oslo"],
  ["Cairo", "Cairo", 30.04, 31.24, "Africa/Cairo"],
  ["Luanda", "Luanda", -8.84, 13.23, "Africa/Luanda"],
  ["Cidade do Cabo", "Cape Town", -33.92, 18.42, "Africa/Johannesburg"],
  ["Nairóbi", "Nairobi", -1.29, 36.82, "Africa/Nairobi"],
  ["Mumbai", "Mumbai", 19.08, 72.88, "Asia/Kolkata"],
  ["Tóquio", "Tokyo", 35.68, 139.69, "Asia/Tokyo"],
  ["Sydney", "Sydney", -33.87, 151.21, "Australia/Sydney"],
  ["Polo Sul", "South Pole", -89.99, 0, "Antarctica/McMurdo"],
] as const;

/** Quantos minutos um fuso está à frente do horário universal. */
export function offsetOf(zone: string, time: number) {
  const told = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" }).format(time);
  const [, sign, hours, minutes] = told.match(/GMT([+-])(\d+):?(\d+)?/) ?? [];
  return sign ? (Number(hours) * 60 + Number(minutes ?? 0)) * (sign === "-" ? -1 : 1) : 0;
}

/** A cidade da lista que melhor combina com o relógio do aparelho. Não pede nada a ninguém. */
export function cityOf(zone: string, time: number) {
  const same = CITIES.findIndex((city) => city[4] === zone);
  if (same !== -1) return same;
  const mine = offsetOf(zone, time);
  const gaps = CITIES.map((city) => Math.abs(offsetOf(city[4], time) - mine));
  return gaps.indexOf(Math.min(...gaps));
}
