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

/** Leva um vetor do aparelho (x para a direita, y para cima) para a tela, que pode estar girada. */
export function onScreen(x: number, y: number, turn: number) {
  const cos = Math.cos(turn * RAD);
  const sin = Math.sin(turn * RAD);
  return { x: x * cos - y * sin, y: -y * cos - x * sin };
}

/** Aceleração da Terra, em m/s². */
const EARTH = 9.81;

export type Tilt = Sensor & { gravity: { x: number; y: number }; /** O peso que se sente dentro do aparelho, com inclinação e tranco juntos. 1 é o peso normal. */ felt: { x: number; y: number }; /** Força da sacudida agora, em m/s². */ shake: number };

type Asking = { requestPermission?: () => Promise<"granted" | "denied" | "default"> };
/** Sem leitura neste tempo, em ms, o aparelho não tem o sensor. Computador expõe a API mesmo assim. */
export const PATIENCE = 2500;

/** No iPhone, os dois pedidos têm que sair do mesmo toque. */
export async function askMotion() {
  needSafety();
  if (typeof DeviceOrientationEvent === "undefined") throw new SenseError("missing");
  const asks = [DeviceOrientationEvent, typeof DeviceMotionEvent === "undefined" ? null : DeviceMotionEvent].flatMap((event) => (event as Asking | null)?.requestPermission?.() ?? []);
  if ((await Promise.all(asks)).some((answer) => answer !== "granted")) throw new SenseError("denied");
}

export async function openTilt(opening: Pick<Opening, "signal">): Promise<Tilt> {
  await askMotion();
  opening.signal.throwIfAborted();
  return hearTilt(opening);
}

/** Só escuta, sem pedir nada: no Android o movimento já chega; no iPhone, só depois do sim. */
export async function hearTilt({ signal }: Pick<Opening, "signal">): Promise<Tilt> {
  const tilt: Tilt = { gravity: { x: 0, y: 1 }, felt: { x: 0, y: 1 }, shake: 0, stop: () => {} };
  let sign = 0;
  const turned = () => screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0;
  let heard = () => {};
  const onTilt = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta === null || gamma === null) return;
    tilt.gravity = gravityOf(beta, gamma, turned());
    if (!sign) tilt.felt = tilt.gravity;
    heard();
  };
  const onMove = ({ acceleration, accelerationIncludingGravity: whole }: DeviceMotionEvent) => {
    if (whole?.x != null && whole.y != null) {
      const { x, y } = onScreen(whole.x / EARTH, whole.y / EARTH, turned());
      // iPhone e Android dão sinais opostos para a mesma força. Os ângulos dizem qual é o caso, uma vez só.
      const along = x * tilt.gravity.x + y * tilt.gravity.y;
      if (!sign && Math.hypot(tilt.gravity.x, tilt.gravity.y) > 0.4 && Math.abs(along) > 0.15) sign = Math.sign(along);
      if (sign) tilt.felt = { x: x * sign, y: y * sign };
    }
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
