const RAD = Math.PI / 180;

/**
 * O campo magnético da Terra em 2025 (IGRF-14, domínio público), até o sexto grau:
 * n, m, g, quanto g muda por ano, h, e quanto h muda por ano.
 */
const FIELD = [
  [1, 0, -29350, 12.6, 0, 0],
  [1, 1, -1410.3, 10, 4545.5, -21.5],
  [2, 0, -2556.2, -11.2, 0, 0],
  [2, 1, 2950.9, -5.3, -3133.6, -27.3],
  [2, 2, 1648.7, -8.3, -814.2, -11.1],
  [3, 0, 1360.9, -1.5, 0, 0],
  [3, 1, -2404.2, -4.4, -56.9, 3.8],
  [3, 2, 1243.8, 0.4, 237.6, -0.2],
  [3, 3, 453.4, -15.6, -549.6, -3.9],
  [4, 0, 894.7, -1.7, 0, 0],
  [4, 1, 799.6, -2.3, 278.6, -1.3],
  [4, 2, 55.8, -5.8, -134, 4.1],
  [4, 3, -281.1, 5.4, 212, 1.6],
  [4, 4, 12, -6.8, -375.4, -4.1],
  [5, 0, -232.9, 0.6, 0, 0],
  [5, 1, 369, 1.3, 45.3, -0.5],
  [5, 2, 187.2, 0, 220, 2.1],
  [5, 3, -138.7, 0.7, -122.9, 0.5],
  [5, 4, -141.9, 2.3, 42.9, 1.7],
  [5, 5, 20.9, 1, 106.2, 1.9],
  [6, 0, 64.3, -0.2, 0, 0],
  [6, 1, 63.8, -0.3, -18.4, 0.3],
  [6, 2, 76.7, 0.8, 16.8, -1.6],
  [6, 3, -115.7, 1.2, 48.9, -0.4],
  [6, 4, -40.9, -0.8, -59.8, 0.8],
  [6, 5, 14.9, 0.4, 10.9, 0.7],
  [6, 6, -60.8, 0.9, 72.8, 0.9],
] as const;

/**
 * Quantos graus a bússola erra para leste neste lugar. No Brasil ela aponta uns
 * vinte graus para oeste do norte de verdade; sem isto, o céu sairia fora do lugar.
 */
export function declination(lat: number, lon: number, year: number) {
  const since = Math.min(8, Math.max(-5, year - 2025));
  const [cos, sin] = [Math.cos((90 - lat) * RAD), Math.max(1e-6, Math.sin((90 - lat) * RAD))];
  // Polinômios de Legendre na normalização de Schmidt, e a derivada de cada um.
  const p: number[][] = [[1]];
  const d: number[][] = [[0]];
  for (let n = 1; n <= 6; n++) {
    [p[n], d[n]] = [[], []];
    for (let m = 0; m <= n; m++) {
      if (m === n) {
        const k = n === 1 ? 1 : Math.sqrt(1 - 1 / (2 * n));
        p[n][m] = k * sin * p[n - 1][m - 1];
        d[n][m] = k * (sin * d[n - 1][m - 1] + cos * p[n - 1][m - 1]);
      } else {
        const [a, b] = [(2 * n - 1) / Math.sqrt(n * n - m * m), Math.sqrt(((n - 1) ** 2 - m * m) / (n * n - m * m)) || 0];
        p[n][m] = a * cos * p[n - 1][m] - b * (p[n - 2]?.[m] ?? 0);
        d[n][m] = a * (cos * d[n - 1][m] - sin * p[n - 1][m]) - b * (d[n - 2]?.[m] ?? 0);
      }
    }
  }
  let [north, east] = [0, 0];
  for (const [n, m, g0, g1, h0, h1] of FIELD) {
    const [g, h] = [g0 + g1 * since, h0 + h1 * since];
    const [cm, sm] = [Math.cos(m * lon * RAD), Math.sin(m * lon * RAD)];
    north += (g * cm + h * sm) * d[n][m];
    east += (m * (g * sm - h * cm) * p[n][m]) / sin;
  }
  return Math.atan2(east, north) / RAD;
}
