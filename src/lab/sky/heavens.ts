import { dot, type Vector } from "../senses/facing.ts";

const RAD = Math.PI / 180;
const { sin, cos, atan2, sqrt, hypot } = Math;
export type Place = { lat: number; lon: number };
export const BODIES = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"] as const;
export type BodyId = (typeof BODIES)[number];
export type Body = {
  id: BodyId;
  /** No equador do céu, com comprimento 1. */
  at: Vector;
  /** Distância da Terra: em unidades astronômicas, e a lua em raios da Terra. */
  far: number;
  magnitude: number;
};

/** Dias desde o último instante de 1999, a data de referência dos elementos. */
const dayOf = (time: number) => time / 86_400_000 - 10_956;
const turn = (degrees: number) => ((degrees % 360) + 360) % 360;

/** Ascensão reta e declinação, em graus, viram um vetor. */
export const vectorOf = (ra: number, dec: number): Vector => [cos(dec * RAD) * cos(ra * RAD), cos(dec * RAD) * sin(ra * RAD), sin(dec * RAD)];
export const apart = (a: Vector, b: Vector) => Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) / RAD;

/** O eixo da Terra balança: leva as estrelas do catálogo, de 2000, para a data. */
export function precession(time: number) {
  const century = (time - 946_728_000_000) / 3.15576e12;
  const [zeta, z, theta] = [2306.2181, 2306.2181, 2004.3109].map((rate) => ((rate * century) / 3600) * RAD);
  const [cz, sz, cx, sx, ct, st] = [cos(zeta), sin(zeta), cos(z), sin(z), cos(theta), sin(theta)];
  const rows: Vector[] = [
    [cx * ct * cz - sx * sz, -cx * ct * sz - sx * cz, -cx * st],
    [sx * ct * cz + cx * sz, -sx * ct * sz + cx * cz, -sx * st],
    [st * cz, -st * sz, ct],
  ];
  return (star: Vector): Vector => [dot(rows[0], star), dot(rows[1], star), dot(rows[2], star)];
}

/**
 * Do equador do céu para o céu de um lugar: x é leste, y é norte, z é para cima.
 * Devolve as três direções, para girar milhares de estrelas de uma vez.
 */
export function skyOf({ lat, lon }: Place, time: number) {
  const days = (time - 946_728_000_000) / 86_400_000;
  const sidereal = turn(280.46061837 + 360.98564736629 * days + lon) * RAD;
  const [sl, cl, ss, cs] = [sin(lat * RAD), cos(lat * RAD), sin(sidereal), cos(sidereal)];
  const east: Vector = [-ss, cs, 0];
  const north: Vector = [-sl * cs, -sl * ss, cl];
  const up: Vector = [cl * cs, cl * ss, sl];
  return (star: Vector): Vector => [dot(east, star), dot(north, star), dot(up, star)];
}

/** Nó, inclinação, periélio, distância média, excentricidade e anomalia média, cada um com o quanto muda por dia (Paul Schlyter). */
type Orbit = readonly [number, number, number, number, number, number, number, number, number, number, number];
const ORBITS: Record<Exclude<BodyId, "sun" | "moon">, Orbit> = {
  mercury: [48.3313, 3.24587e-5, 7.0047, 5e-8, 29.1241, 1.01444e-5, 0.387098, 0.205635, 5.59e-10, 168.6562, 4.0923344368],
  venus: [76.6799, 2.4659e-5, 3.3946, 2.75e-8, 54.891, 1.38374e-5, 0.72333, 0.006773, -1.302e-9, 48.0052, 1.6021302244],
  mars: [49.5574, 2.11081e-5, 1.8497, -1.78e-8, 286.5016, 2.92961e-5, 1.523688, 0.093405, 2.516e-9, 18.6021, 0.5240207766],
  jupiter: [100.4542, 2.76854e-5, 1.303, -1.557e-7, 273.8777, 1.64505e-5, 5.20256, 0.048498, 4.469e-9, 19.895, 0.0830853001],
  saturn: [113.6634, 2.3898e-5, 2.4886, -1.081e-7, 339.3939, 2.97661e-5, 9.55475, 0.055546, -9.499e-9, 316.967, 0.0334442282],
};

function along(eccentricity: number, mean: number, size: number) {
  let angle = mean * RAD + eccentricity * sin(mean * RAD) * (1 + eccentricity * cos(mean * RAD));
  for (let round = 0; round < 6; round++) angle -= (angle - eccentricity * sin(angle) - mean * RAD) / (1 - eccentricity * cos(angle));
  const [x, y] = [size * (cos(angle) - eccentricity), size * sqrt(1 - eccentricity ** 2) * sin(angle)];
  return { angle: atan2(y, x) / RAD, far: hypot(x, y) };
}
const inSpace = (longitude: number, node: number, tilt: number, far: number): Vector => {
  const [sn, cn, sl, cl, si, ci] = [sin(node * RAD), cos(node * RAD), sin(longitude * RAD), cos(longitude * RAD), sin(tilt * RAD), cos(tilt * RAD)];
  return [far * (cn * cl - sn * sl * ci), far * (sn * cl + cn * sl * ci), far * sl * si];
};

/** O sol, a lua e os planetas que dá para ver a olho nu, no equador do céu da data. */
export function bodiesAt(time: number, place?: Place): Body[] {
  const day = dayOf(time);
  const tilt = (23.4393 - 3.563e-7 * day) * RAD;
  const level = ([x, y, z]: Vector): Vector => [x, y * cos(tilt) - z * sin(tilt), y * sin(tilt) + z * cos(tilt)];
  const unit = (v: Vector): Vector => {
    const far = hypot(...v);
    return [v[0] / far, v[1] / far, v[2] / far];
  };
  const sunMean = turn(356.047 + 0.9856002585 * day);
  const sunPerihelion = 282.9404 + 4.70935e-5 * day;
  const orbit = along(0.016709 - 1.151e-9 * day, sunMean, 1);
  const sunLongitude = turn(orbit.angle + sunPerihelion);
  const sun: Vector = [orbit.far * cos(sunLongitude * RAD), orbit.far * sin(sunLongitude * RAD), 0];
  const found: Body[] = [{ id: "sun", at: unit(level(sun)), far: orbit.far, magnitude: -26.7 }];

  // A lua, com os puxões do sol que mais mexem na posição dela.
  const node = turn(125.1228 - 0.0529538083 * day);
  const perigee = turn(318.0634 + 0.1643573223 * day);
  const mean = turn(115.3654 + 13.0649929509 * day);
  const path = along(0.0549, mean, 60.2666);
  const raw = inSpace(path.angle + perigee, node, 5.1454, path.far);
  const [ms, mm] = [sunMean, mean];
  const lm = node + perigee + mean;
  const dd = lm - (sunMean + sunPerihelion);
  const ff = lm - node;
  const s = (degrees: number) => sin(degrees * RAD);
  const c = (degrees: number) => cos(degrees * RAD);
  const longitude = atan2(raw[1], raw[0]) / RAD - 1.274 * s(mm - 2 * dd) + 0.658 * s(2 * dd) - 0.186 * s(ms) - 0.059 * s(2 * mm - 2 * dd) - 0.057 * s(mm - 2 * dd + ms) + 0.053 * s(mm + 2 * dd) + 0.046 * s(2 * dd - ms) + 0.041 * s(mm - ms) - 0.035 * s(dd) - 0.031 * s(mm + ms) - 0.015 * s(2 * ff - 2 * dd) + 0.011 * s(mm - 4 * dd);
  const latitude = atan2(raw[2], hypot(raw[0], raw[1])) / RAD - 0.173 * s(ff - 2 * dd) - 0.055 * s(mm - ff - 2 * dd) - 0.046 * s(mm + ff - 2 * dd) + 0.033 * s(ff + 2 * dd) + 0.017 * s(2 * mm + ff);
  const far = path.far - 0.58 * c(mm - 2 * dd) - 0.46 * c(2 * dd);
  let moon = level([far * c(longitude) * c(latitude), far * s(longitude) * c(latitude), far * s(latitude)]);
  if (place) {
    // Perto como é, a lua muda de lugar conforme de onde se olha.
    const days = (time - 946_728_000_000) / 86_400_000;
    const sidereal = 280.46061837 + 360.98564736629 * days + place.lon;
    const here = vectorOf(sidereal, place.lat);
    moon = [moon[0] - here[0], moon[1] - here[1], moon[2] - here[2]];
  }
  found.push({ id: "moon", at: unit(moon), far, magnitude: -12 });

  const [mj, msat] = [ORBITS.jupiter, ORBITS.saturn].map((one) => turn(one[9] + one[10] * day));
  for (const id of ["mercury", "venus", "mars", "jupiter", "saturn"] as const) {
    const [n0, n1, i0, i1, w0, w1, size, e0, e1, m0, m1] = ORBITS[id];
    const own = along(e0 + e1 * day, turn(m0 + m1 * day), size);
    let spot = inSpace(own.angle + w0 + w1 * day, n0 + n1 * day, i0 + i1 * day, own.far);
    if (id === "jupiter" || id === "saturn") {
      // Os dois gigantes se puxam, e o erro sem isto passa de um grau.
      const pull =
        id === "jupiter"
          ? -0.332 * s(2 * mj - 5 * msat - 67.6) - 0.056 * s(2 * mj - 2 * msat + 21) + 0.042 * s(3 * mj - 5 * msat + 21) - 0.036 * s(mj - 2 * msat) + 0.022 * c(mj - msat) + 0.023 * s(2 * mj - 3 * msat + 52) - 0.016 * s(mj - 5 * msat - 69)
          : 0.812 * s(2 * mj - 5 * msat - 67.6) - 0.229 * c(2 * mj - 4 * msat - 2) + 0.119 * s(mj - 2 * msat - 3) + 0.046 * s(2 * mj - 6 * msat - 69) + 0.014 * s(mj - 3 * msat + 32);
      const flat = hypot(spot[0], spot[1]);
      const angle = atan2(spot[1], spot[0]) + pull * RAD;
      spot = [flat * cos(angle), flat * sin(angle), spot[2]];
    }
    const seen: Vector = [spot[0] + sun[0], spot[1] + sun[1], spot[2] + sun[2]];
    const away = hypot(...seen);
    const light = { mercury: -0.36, venus: -4.34, mars: -1.51, jupiter: -9.25, saturn: -8.9 }[id] + 5 * Math.log10(own.far * away);
    found.push({ id, at: unit(level(seen)), far: away, magnitude: light });
  }
  return found;
}

/** A parte iluminada da lua, de 0 a 1, e se ela está crescendo. */
export function phaseOf(bodies: readonly Body[]) {
  const [sun, moon] = bodies;
  const gap = apart(sun.at, moon.at);
  // O norte do caminho do sol diz de que lado a lua está dele.
  const pole: Vector = [0, -sin(23.44 * RAD), cos(23.44 * RAD)];
  const side = dot(pole, [sun.at[1] * moon.at[2] - sun.at[2] * moon.at[1], sun.at[2] * moon.at[0] - sun.at[0] * moon.at[2], sun.at[0] * moon.at[1] - sun.at[1] * moon.at[0]]);
  return { lit: (1 - cos(gap * RAD)) / 2, growing: side > 0, gap };
}
const AU_MINUTES = 8.3167;
/** Quanto tempo a luz levou para chegar, em minutos. */
export const lightMinutes = ({ id, far }: Body) => (id === "moon" ? (far * 6378.14) / 299_792.458 / 60 : far * AU_MINUTES);
