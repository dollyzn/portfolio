import { gloomOf, glowOf, skyAt, smooth, sunAt, under } from "./sky";
import { awayOf, centreOf, FOV, openingOf } from "./view";
import type { Air } from "./weather";

/** Pontos na largura. O desenho roda bem na hora do clique: com mais do que isto, a abertura engasga. */
const WIDE = 96;
const SEA = 0.62;
const BED = -2.4;
/** O tom do mar em dia fechado. */
const TINT = [0.72, 0.95, 1.1];

type Rgb = [number, number, number];
const toLinear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const linear = (color: number): Rgb => [toLinear((color >> 16) / 255), toLinear(((color >> 8) & 255) / 255), toLinear((color & 255) / 255)];
/** De volta para a tela. Em tabela, porque a conta roda três vezes por ponto. */
const SCREEN = Float32Array.from({ length: 4097 }, (_, at) => 255 * (at / 4096 <= 0.0031308 ? (at / 4096) * 12.92 : 1.055 * (at / 4096) ** (1 / 2.4) - 0.055));
const toScreen = (value: number) => SCREEN[Math.min(4096, Math.max(0, Math.round(value * 4096)))];
const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const dice = (x: number, y: number) => {
  const wild = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return wild - Math.floor(wild);
};

type Scene = { hour: number; air: Air; width: number; height: number; covered: number; still: boolean };

/**
 * O primeiro quadro da ilha, só com o céu e o mar, sem placa de vídeo. É a mesma
 * conta de `buildSea` e da câmera da cena: quando o 3D fica pronto, ele aparece
 * por cima e nada sai do lugar.
 */
export function drawOcean({ hour, air, width, height, covered, still }: Scene) {
  const canvas = document.createElement("canvas");
  const paper = canvas.getContext("2d");
  if (!paper || !width || !height) return "";
  const columns = Math.min(WIDE, width);
  const scale = width / columns;
  const rows = Math.ceil(height / scale);
  canvas.width = columns;
  canvas.height = rows;
  const image = paper.createImageData(columns, rows);

  const sky = under(skyAt(hour), air);
  const gloom = gloomOf(air);
  const [top, middle, low, warm] = [sky.top, sky.middle, sky.low, sky.warm].map(linear);
  const glow = glowOf(hour);
  const halo = glow.halo * (1 - gloom * 0.92);
  const long = Math.hypot(...glow.from);
  const sun = glow.from.map((value) => value / long);
  const flat = Math.hypot(sun[0], sun[2]);
  // A luz na água deitada: a que vem do céu mais a do sol, na altura que a cena usa.
  const lamp = sunAt(glow.moonlit ? (hour + 12) % 24 : hour);
  const lift = Math.max(0.34, lamp[1] * 1.7);
  const slope = lift / Math.hypot(lamp[0], lift, lamp[2]);
  const [above, light] = [linear(sky.above), linear(sky.light)];
  const shine = above.map((value, at) => (value * sky.fill + light[at] * sky.power * slope) / Math.PI);
  const deep = linear(0x123f6b).map((value, at) => toScreen(value * linear(sky.sea)[at]));
  const mist = low.map(toScreen);
  const haze = Math.min(1, air.fog + air.rain * 0.3 + air.snow * 0.35 + gloom * 0.08);
  const [near, far] = [mix(260, 34, haze), mix(1000, 165, haze ** 0.6)];

  const view = openingOf(hour, width > height, still);
  const away = awayOf(width / height) * view.far;
  const [sinYaw, cosYaw, sinTilt, cosTilt] = [Math.sin(view.yaw), Math.cos(view.yaw), Math.sin(view.pitch), Math.cos(view.pitch)];
  const eye = [sinYaw * cosTilt * away, 4 + sinTilt * away, cosYaw * cosTilt * away];
  const focal = height / 2 / Math.tan((FOV * Math.PI) / 360);
  const centre = centreOf(height, covered);

  /** O céu para onde se olha, ainda em luz e não em cor de tela. */
  const heaven = (x: number, y: number, z: number, out: Rgb) => {
    const up = Math.max(y, 0);
    const length = Math.sqrt(x * x + z * z);
    const side = Math.max((x * sun[0] + z * sun[2]) / (length * flat || 1), 0) ** 3;
    const toMiddle = smooth(up, 0, 0.24);
    const toTop = smooth(up, 0.14, 0.72);
    const close = Math.max(x * sun[0] + y * sun[1] + z * sun[2], 0);
    const flare = halo ? (close ** 24 * 0.28 + close ** 220 * 0.4) * halo : 0;
    for (let at = 0; at < 3; at++) out[at] = mix(mix(mix(low[at], warm[at], side), middle[at], toMiddle), top[at], toTop) + warm[at] * flare;
  };

  const back: Rgb = [0, 0, 0];
  const mirror: Rgb = [0, 0, 0];
  const water: Rgb = [0, 0, 0];
  const ink: Rgb = [0, 0, 0];
  const { data } = image;
  for (let row = 0, spot = 0; row < rows; row++) {
    const rise = (centre - (row + 0.5) * scale) / focal;
    for (let column = 0; column < columns; column++, spot += 4) {
      const across = ((column + 0.5) * scale - width / 2) / focal;
      const size = Math.sqrt(across * across + rise * rise + 1);
      const x = (cosYaw * across - sinYaw * sinTilt * rise - sinYaw * cosTilt) / size;
      const y = (cosTilt * rise - sinTilt) / size;
      const z = (-sinYaw * across - cosYaw * sinTilt * rise - cosYaw * cosTilt) / size;
      heaven(x, y, z, back);
      for (let at = 0; at < 3; at++) ink[at] = toScreen(back[at]);
      const reach = y < 0 ? (SEA - eye[1]) / y : Infinity;
      const seaX = eye[0] + x * reach;
      const seaZ = eye[2] + z * reach;
      const out = y < 0 ? Math.sqrt(seaX * seaX + seaZ * seaZ) : Infinity;
      if (out < 760) {
        const down = (BED - eye[1]) / y;
        const floor = 1 - smooth(Math.sqrt((eye[0] + x * down) ** 2 + (eye[2] + z * down) ** 2), 60, 165);
        const grain = 2 ** Math.floor(Math.log2(Math.max(1, reach / 70)));
        const cellX = Math.floor(seaX / grain);
        const cellZ = Math.floor(seaZ / grain);
        const own = dice(cellX, cellZ);
        const beat = dice(cellX + Math.floor(own * 9), cellZ + Math.floor(own * 9));
        const wave = own * 0.55 + beat * 0.45;
        water[0] = mix(0.025, 0.05, wave);
        water[1] = mix(0.17, 0.28, wave);
        water[2] = mix(0.44, 0.6, wave);
        const grey = water[0] * 0.3 + water[1] * 0.55 + water[2] * 0.15;
        heaven(x, -y * 0.5, z, mirror);
        const graze = (1 + y) ** 4 * 0.62;
        // O brilho do sol em cada quadradinho, inclinado para um lado qualquer.
        const leanX = (own - 0.5) * 0.34;
        const leanZ = (beat - 0.5) * 0.34;
        const facing = (2 * (x * leanX + y + z * leanZ)) / (leanX * leanX + 1 + leanZ * leanZ);
        const spark = halo ? Math.max((x - facing * leanX) * sun[0] + (y - facing) * sun[1] + (z - facing * leanZ) * sun[2], 0) ** 130 * halo * 1.5 : 0;
        const veil = smooth(reach, near, far);
        const solid = 0.84 * (1 - smooth(out, 170, 760));
        for (let at = 0; at < 3; at++) {
          const tone = mix(water[at], grey * TINT[at], gloom * 0.6) * shine[at];
          const lit = toScreen(mix(tone, mirror[at], graze) + warm[at] * spark);
          ink[at] = mix(mix(ink[at], deep[at], floor), mix(lit, mist[at], veil), solid);
        }
      }
      for (let at = 0; at < 3; at++) data[spot + at] = ink[at];
      data[spot + 3] = 255;
    }
  }
  paper.putImageData(image, 0, 0);
  // Como fundo, o navegador pinta uma vez só. Um canvas seria mais uma camada para esticar a cada quadro da abertura.
  return `url(${canvas.toDataURL()})`;
}
