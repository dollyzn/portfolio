/** A animação de inspecionar a arma, como no CS e no Valorant: um lado, o outro, e de volta à mão. Sem DOM, para dar para testar. */
export const INSPECT_SECONDS = 4.2;

/** `out` vai de 0, na mão, a 1, no meio da tela. O resto são os giros, em radianos; `spin` é a volta da faca pela argola. */
export type InspectPose = { out: number; pitch: number; yaw: number; roll: number; spin: number };
const REST: InspectPose = { out: 0, pitch: 0, yaw: 0, roll: 0, spin: 0 };

type Key = Partial<InspectPose> & { at: number };
const GUN: readonly Key[] = [
  { at: 0, ...REST },
  // Pega impulso para baixo antes de subir.
  { at: 0.05, out: 0.04, pitch: -0.16, yaw: -0.08, roll: 0 },
  { at: 0.2, out: 1, pitch: 0.2, yaw: 1.32, roll: 0.24 },
  { at: 0.43, out: 1, pitch: 0.14, yaw: 1.56, roll: 0.12 },
  { at: 0.6, out: 1, pitch: 0.2, yaw: -1.3, roll: -0.26 },
  { at: 0.84, out: 1, pitch: 0.12, yaw: -1.56, roll: -0.12 },
  { at: 1, ...REST },
];

const TURN = Math.PI * 2;
/** A faca roda na argola, mostra um lado, volta rodando e mostra o outro. */
const KNIFE: readonly Key[] = [
  { at: 0 },
  { at: 0.12, out: 1, pitch: 0.1, yaw: 1.25, roll: 0.1, spin: TURN * 0.3 },
  { at: 0.36, out: 1, pitch: 0.12, yaw: 1.45, roll: 0.1, spin: TURN * 3 },
  { at: 0.54, out: 1, pitch: 0.2, yaw: 1.65, roll: 0.05, spin: TURN * 3 },
  { at: 0.68, out: 1, pitch: 0.15, yaw: -1.35, roll: -0.1, spin: TURN * 2 },
  { at: 0.86, out: 1, pitch: 0.12, yaw: -1.6, roll: -0.05, spin: TURN * 2 },
  { at: 1, spin: TURN },
];

const PARTS = ["out", "pitch", "yaw", "roll", "spin"] as const;

const lerp = (from: number, to: number, part: number) => from + (to - from) * part;

/** A pose num momento da animação, de 0 a 1. */
export function inspectPose(at: number, knife = false): InspectPose {
  const keys = knife ? KNIFE : GUN;
  const next = keys.findIndex((key) => key.at >= at);
  if (at <= 0 || next < 0) return REST;
  const [from, to] = [keys[next - 1], keys[next]];
  const part = (at - from.at) / (to.at - from.at);
  const smooth = part * part * (3 - 2 * part);
  const pose = { ...REST };
  for (const name of PARTS) pose[name] = lerp(from[name] ?? 0, to[name] ?? 0, smooth);
  return pose;
}
