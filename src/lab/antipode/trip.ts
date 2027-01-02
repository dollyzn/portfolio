import { antipodeOf, kmBetween, sunAt, type Place } from "./geo.ts";

const RADIUS = 6371;
/** Um túnel reto entre dois pontos: o comprimento, o ponto mais fundo e o tanto que se andaria por cima. Tudo sai da conta de uma corda em uma esfera. */
export function tunnelOf(from: Place, to: Place) {
  const over = kmBetween(from, to);
  const half = over / RADIUS / 2;
  return { km: 2 * RADIUS * Math.sin(half), depth: RADIUS * (1 - Math.cos(half)), over, /** De 0, no centro da Terra, a 1, na superfície. */ low: Math.cos(half) };
}

/** Onde o sol está fazendo uma coisa agora. */
export const MOMENTS = ["rise", "set", "midnight"] as const;
export type Moment = (typeof MOMENTS)[number];
const RAD = Math.PI / 180;
/** Graus que o sol tem acima do horizonte no destino. Ele anda durante a viagem: mirando bem na linha, quem ia ver o pôr do sol chegava com ele já posto. */
const SHOWN = 1;
/** Nesta latitude, o ponto em que é esse momento agora. Vazio onde o sol não nasce nem se põe hoje. */
export function placeAt(moment: Moment, time: number, lat: number): Place | null {
  const sun = sunAt(time);
  const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;
  if (moment === "midnight") return { lat, lon: wrap(sun.lon + 180) };
  const cos = (Math.sin(SHOWN * RAD) - Math.sin(lat * RAD) * Math.sin(sun.lat * RAD)) / (Math.cos(lat * RAD) * Math.cos(sun.lat * RAD));
  if (Math.abs(cos) > 1) return null;
  const away = Math.acos(cos) / RAD;
  return { lat, lon: wrap(sun.lon + (moment === "rise" ? -away : away)) };
}

/**
 * A música de um lugar sai só das coordenadas: nada aqui vem de país ou de cultura nenhuma.
 * A latitude escolhe a escala, a longitude, o tom. Dois pontos opostos têm o mesmo desenho de
 * notas, um de cabeça para baixo em relação ao outro, como quem está em pé em cada um.
 */
export type Song = { root: number; scale: readonly number[]; /** Passos da escala, um por posição do compasso, ou vazio. */ line: readonly (number | null)[]; far: number };
const SCALES = [[0, 2, 4, 7, 9], [0, 2, 5, 7, 9], [0, 3, 5, 7, 10], [0, 2, 7, 9, 12]] as const;
export const LINE = 32;
export function songOf(place: Place): Song {
  const far = Math.abs(place.lat);
  // A metade do mundo a que o desenho pertence: os dois lados chegam ao mesmo número.
  const turn = ((place.lon % 180) + 180) % 180;
  let seed = (Math.round(far / 3) * 7919 + (Math.round(turn / 3) % 60) * 104_729 + 97) % 2147483647;
  const next = () => (seed = (seed * 48_271) % 2147483647) / 2147483647;
  next();
  const line: (number | null)[] = Array(LINE).fill(null);
  let step = 2 + Math.floor(next() * 3);
  // Perto do equador as notas correm. Perto dos polos elas se espaçam.
  for (let at = 0; at < LINE; ) {
    line[at] = step;
    step = Math.max(0, Math.min(7, step + [-2, -1, -1, 1, 1, 2, 3][Math.floor(next() * 7)]));
    at += 2 + Math.floor(next() * 2) * 2 + Math.round(far / 30) * 2;
  }
  const flip = place.lat < 0 || (place.lat === 0 && place.lon < 0);
  return { root: 45 + (Math.floor((((antipodeOf(place).lon + 360) % 180) / 180) * 12) % 12), scale: SCALES[Math.min(3, Math.floor(far / 20))], line: flip ? line.map((one) => (one === null ? null : 7 - one)) : line, far };
}
export const pitchOf = ({ root, scale }: Song, step: number) => root + 12 + scale[step % scale.length] + 12 * Math.floor(step / scale.length);
