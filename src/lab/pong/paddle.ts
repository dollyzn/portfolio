import { SenseError, type Opening, type Sensor } from "../senses/sense.ts";
import { askMotion, PATIENCE } from "../senses/tilt.ts";
import { createSwing } from "./swing.ts";

/** O celular vira a raquete: avisa a cada batida. O movimento não sai daqui. */
export async function openPaddle({ signal }: Pick<Opening, "signal">, ball: Parameters<typeof createSwing>[0]): Promise<Sensor> {
  await askMotion();
  signal.throwIfAborted();
  const swing = createSwing(ball);
  let heard = () => {};
  const onMove = ({ acceleration, rotationRate }: DeviceMotionEvent) => {
    if (acceleration?.x == null && rotationRate?.alpha == null) return;
    heard();
    const push = Math.hypot(acceleration?.x ?? 0, acceleration?.y ?? 0, acceleration?.z ?? 0);
    const turn = Math.hypot(rotationRate?.alpha ?? 0, rotationRate?.beta ?? 0, rotationRate?.gamma ?? 0);
    swing({ push, turn, at: performance.now() / 1000 });
  };
  const stop = () => removeEventListener("devicemotion", onMove);
  addEventListener("devicemotion", onMove);
  const found = await new Promise<boolean>((done) => {
    heard = () => done(true);
    setTimeout(() => done(false), PATIENCE);
  });
  if (!found || signal.aborted) {
    stop();
    throw found ? signal.reason : new SenseError("missing");
  }
  return { stop };
}
