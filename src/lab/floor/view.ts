/** A câmera da sala, igual no shader e no toque: uma conta só para desenhar e para saber que tecla foi. */
export const KEY = { near: 0, far: 1.5 };
export const DEEP = 10;
export const MOST = 32;

export type Lens = {
  eye: readonly [number, number, number];
  /** Para onde a câmera olha, em seno e cosseno da inclinação. */
  tilt: readonly [number, number];
  zoom: number;
  aspect: number;
  /** Metade da largura do teclado e metade da largura da sala. */
  half: number;
  wall: number;
};

/** `foot` é a parte de baixo da tela que os textos ocupam, de 0 a 1: o teclado fica acima dela. */
export function lensOf(width: number, height: number, foot: number): Lens {
  const aspect = width / height;
  const tall = aspect < 0.8;
  const eye = [0, tall ? 2.55 : 2.15, tall ? -2.5 : -2.2] as const;
  const zoom = tall ? 1.42 : 1.5;
  // A ponta da tecla mais próxima encosta logo acima dos textos.
  const want = foot * 2 - 1;
  const ray = Math.atan2(-eye[1], -eye[2]);
  const angle = ray - Math.atan(want / zoom);
  const tilt = [Math.sin(angle), Math.cos(angle)] as const;
  const depth = -eye[1] * tilt[0] - eye[2] * tilt[1];
  const half = Math.min(4.4, (0.96 * aspect * depth) / zoom);
  return { eye, tilt, zoom, aspect, half, wall: Math.max(half * 1.25, 2.3) };
}

/** Um ponto da sala na tela, de 0 a 1, com o tamanho de uma unidade ali. */
export function show({ eye, tilt: [sin, cos], zoom, aspect }: Lens, x: number, y: number, z: number) {
  const [dy, dz] = [y - eye[1], z - eye[2]];
  const depth = dy * sin + dz * cos;
  const up = dy * cos - dz * sin;
  const near = zoom / Math.max(0.01, depth);
  return { x: 0.5 + (x * near) / aspect / 2, y: 0.5 - (up * near) / 2, size: near / 2 };
}

/** O ponto do chão embaixo do dedo, ou vazio se ele está acima do horizonte. */
export function touch({ eye, tilt: [sin, cos], zoom, aspect }: Lens, x: number, y: number) {
  const [sx, sy] = [((x * 2 - 1) * aspect) / zoom, (1 - y * 2) / zoom];
  const [down, ahead] = [sin + sy * cos, cos - sy * sin];
  if (down > -0.001) return null;
  const far = -eye[1] / down;
  return { x: sx * far, z: eye[2] + ahead * far };
}

/** A tecla e a força de um toque. Mais perto da ponta, mais forte, como em um piano. */
export function keyAt(lens: Lens, x: number, y: number, lanes: number, black: (lane: number) => boolean) {
  const spot = touch(lens, x, y);
  if (!spot || spot.z < KEY.near - 0.35 || spot.z > KEY.far + 0.25 || Math.abs(spot.x) > lens.half) return null;
  const place = ((spot.x + lens.half) / (lens.half * 2)) * lanes;
  const lane = Math.min(lanes - 1, Math.max(0, Math.floor(place)));
  const force = Math.min(0.95, Math.max(0.35, 0.95 - (spot.z / KEY.far) * 0.5));
  if (spot.z > KEY.far * 0.4) {
    const edge = Math.round(place);
    if (edge > 0 && edge < lanes && Math.abs(place - edge) < 0.3 && black(edge - 1)) return { lane: edge - 1, sharp: true, force: 0.7 };
  }
  return { lane, sharp: false, force };
}
