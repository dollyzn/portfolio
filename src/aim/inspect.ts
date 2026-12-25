/** A animação de inspecionar a arma, como no CS e no Valorant: um lado, o outro, e de volta à mão. Sem DOM, para dar para testar. */
export const INSPECT_SECONDS = 4.2;

/** `out` vai de 0, na mão, a 1, no meio da tela. O resto são os giros, em radianos. */
export type InspectPose = { out: number; pitch: number; yaw: number; roll: number };
const REST: InspectPose = { out: 0, pitch: 0, yaw: 0, roll: 0 };

const KEYS: readonly (InspectPose & { at: number })[] = [
  { at: 0, ...REST },
  // Pega impulso para baixo antes de subir.
  { at: 0.05, out: 0.04, pitch: -0.16, yaw: -0.08, roll: 0 },
  { at: 0.2, out: 1, pitch: 0.2, yaw: 1.32, roll: 0.24 },
  { at: 0.43, out: 1, pitch: 0.14, yaw: 1.56, roll: 0.12 },
  { at: 0.6, out: 1, pitch: 0.2, yaw: -1.3, roll: -0.26 },
  { at: 0.84, out: 1, pitch: 0.12, yaw: -1.56, roll: -0.12 },
  { at: 1, ...REST },
];

const PARTS = ["out", "pitch", "yaw", "roll"] as const;

/** A pose num momento da animação, de 0 a 1. */
export function inspectPose(at: number): InspectPose {
  const next = KEYS.findIndex((key) => key.at >= at);
  if (at <= 0 || next < 0) return REST;
  const [from, to] = [KEYS[next - 1], KEYS[next]];
  const part = (at - from.at) / (to.at - from.at);
  const smooth = part * part * (3 - 2 * part);
  const pose = { ...REST };
  for (const name of PARTS) pose[name] = from[name] + (to[name] - from[name]) * smooth;
  return pose;
}
