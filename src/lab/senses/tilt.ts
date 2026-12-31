import { needSafety, SenseError, type Opening, type Sensor } from "./sense.ts";

const RAD = Math.PI / 180;

/**
 * Para onde a gravidade puxa, visto da tela: x para a direita, y para baixo, de
 * -1 a 1. Vem dos ângulos, e não do acelerômetro, porque iPhone e Android
 * discordam do sinal dele. `turn` é o quanto a tela está girada.
 */
export function gravityOf(beta: number, gamma: number, turn: number) {
  const x = Math.cos(beta * RAD) * Math.sin(gamma * RAD);
  const y = Math.sin(beta * RAD);
  const cos = Math.cos(turn * RAD);
  const sin = Math.sin(turn * RAD);
  return { x: x * cos + y * sin, y: y * cos - x * sin };
}

export type Tilt = Sensor & { gravity: { x: number; y: number }; /** Força da sacudida agora, em m/s². */ shake: number };

type Asking = { requestPermission?: () => Promise<"granted" | "denied" | "default"> };
/** Sem leitura neste tempo, em ms, o aparelho não tem o sensor. Computador expõe a API mesmo assim. */
const PATIENCE = 1500;

export async function openTilt({ signal }: Pick<Opening, "signal">): Promise<Tilt> {
  needSafety();
  if (typeof DeviceOrientationEvent === "undefined") throw new SenseError("missing");
  // No iPhone, os dois pedidos têm que sair do mesmo toque.
  const asks = [DeviceOrientationEvent, typeof DeviceMotionEvent === "undefined" ? null : DeviceMotionEvent].flatMap((event) => (event as Asking | null)?.requestPermission?.() ?? []);
  if ((await Promise.all(asks)).some((answer) => answer !== "granted")) throw new SenseError("denied");
  signal.throwIfAborted();

  const tilt: Tilt = { gravity: { x: 0, y: 1 }, shake: 0, stop: () => {} };
  let heard = () => {};
  const onTilt = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta === null || gamma === null) return;
    tilt.gravity = gravityOf(beta, gamma, screen.orientation?.angle ?? 0);
    heard();
  };
  const onMove = ({ acceleration }: DeviceMotionEvent) => {
    if (acceleration?.x == null) return;
    tilt.shake = Math.hypot(acceleration.x, acceleration.y ?? 0, acceleration.z ?? 0);
  };
  tilt.stop = () => {
    removeEventListener("deviceorientation", onTilt);
    removeEventListener("devicemotion", onMove);
  };
  addEventListener("deviceorientation", onTilt);
  addEventListener("devicemotion", onMove);
  const found = await new Promise<boolean>((done) => {
    heard = () => done(true);
    setTimeout(() => done(false), PATIENCE);
  });
  if (!found || signal.aborted) {
    tilt.stop();
    throw found ? signal.reason : new SenseError("missing");
  }
  return tilt;
}
