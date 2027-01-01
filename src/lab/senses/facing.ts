import type { Opening, Sensor } from "./sense.ts";
import { SenseError } from "./sense.ts";
import { askMotion, PATIENCE } from "./tilt.ts";

const RAD = Math.PI / 180;
export type Vector = readonly [number, number, number];
/** Os três eixos do aparelho vistos do mundo: x é leste, y é norte e z é para cima. */
export type Facing = { /** Para a direita da tela. */ right: Vector; /** Para o alto da tela. */ up: Vector; /** Para fora da tela, na direção de quem olha. */ out: Vector };
export const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Os ângulos do navegador, em graus, viram os eixos do aparelho. */
export function facingOf(alpha: number, beta: number, gamma: number): Facing {
  const [sa, ca, sb, cb, sg, cg] = [alpha, beta, gamma].flatMap((angle) => [Math.sin(angle * RAD), Math.cos(angle * RAD)]);
  return {
    right: [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg],
    up: [-sa * cb, ca * cb, sb],
    out: [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg],
  };
}
/** Com o celular deitado de lado, a direita e o alto da tela já não são os do aparelho. */
export function onScreen({ right, up, out }: Facing, angle: number): Facing {
  const [s, c] = [Math.sin(angle * RAD), Math.cos(angle * RAD)];
  const blend = (a: Vector, b: Vector, x: number, y: number): Vector => [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y];
  return { right: blend(right, up, c, -s), up: blend(right, up, s, c), out };
}
/** Quanto o aparelho girou no plano da tela, em graus no sentido do relógio. Vale deitado na mesa e em pé na mão. */
export const spinOf = (before: Facing, after: Facing) => -Math.atan2(dot(after.right, before.up), dot(after.right, before.right)) / RAD;

type Told = DeviceOrientationEvent & { webkitCompassHeading?: number };
export type Compass = Sensor & { facing: Facing; /** Se o norte é o de verdade ou só o de onde a pessoa começou. */ north: boolean };

/** Para onde o aparelho aponta. Com `absolute`, procura também a bússola. */
export async function openFacing({ signal }: Pick<Opening, "signal">, { absolute = false, onTurn }: { absolute?: boolean; onTurn?(facing: Facing): void } = {}): Promise<Compass> {
  await askMotion();
  signal.throwIfAborted();
  const compass: Compass = { facing: facingOf(0, 0, 0), north: false, stop: () => {} };
  let heard = () => {};
  let shift: number | null = null;
  const onTilt = (event: Event) => {
    const { alpha, beta, gamma, webkitCompassHeading: heading } = event as Told;
    if (beta === null || gamma === null) return;
    const real = event.type === "deviceorientationabsolute";
    // A leitura com bússola, quando existe, vence a comum: as duas chegam juntas.
    if (compass.north && !real && heading === undefined) return;
    let turn = alpha ?? 0;
    if (absolute && heading !== undefined && heading >= 0) {
      // No iPhone a bússola só é boa com o aparelho mais deitado: ela acerta o rumo, e o giroscópio segue dali.
      if (Math.abs(beta) < 65) {
        const wanted = 360 - heading - turn;
        const off = shift === null ? 0 : ((wanted - shift + 540) % 360) - 180;
        shift = shift === null ? wanted : shift + off * 0.06;
      }
      compass.north = shift !== null;
      turn += shift ?? 0;
    }
    if (real) compass.north = true;
    compass.facing = facingOf(turn, beta, gamma);
    onTurn?.(compass.facing);
    heard();
  };
  const names = absolute ? ["deviceorientationabsolute", "deviceorientation"] : ["deviceorientation"];
  compass.stop = () => names.forEach((name) => removeEventListener(name, onTilt));
  names.forEach((name) => addEventListener(name, onTilt));
  const found = await new Promise<boolean>((done) => {
    heard = () => done(true);
    setTimeout(() => done(false), PATIENCE);
  });
  if (!found || signal.aborted) {
    compass.stop();
    throw found ? signal.reason : new SenseError("missing");
  }
  return compass;
}
