import { sunAt } from "./sky";

/** Abertura da câmera, em graus. */
export const FOV = 50;
/** A ilha fica abaixo do meio do espaço livre, para sobrar céu. Devolve onde fica o centro, em px. */
export const centreOf = (height: number, covered: number) => (height - covered) * 0.72;
/** Em tela estreita a ilha não cabe de lado: a câmera se afasta. */
export const awayOf = (aspect: number) => (aspect > 1.1 ? 70 : 70 + (1.1 - Math.max(0.45, aspect)) * 80);

/** Vira para o lado do sol ou da lua, um pouco fora do centro: o texto fica no outro canto. */
export function faceSky(hour: number, landscape: boolean) {
  const body = sunAt(hour)[1] > -0.03 ? sunAt(hour) : sunAt((hour + 12) % 24);
  const height = Math.asin(body[1]);
  // Alto demais para aparecer: o ângulo bonito da ilha vale mais.
  return { yaw: Math.atan2(-body[0], -body[2]) + (landscape ? 0.34 : 0.1), pitch: Math.min(0.2, Math.max(0.1, 0.2 - (height - 0.16) * 0.55)) };
}

/** Vista de cima enquanto a ilha nasce; no fim a câmera desce até a linha do horizonte. */
export const RISING = { pitch: 0.42, far: 1.12 };
export function openingOf(hour: number, landscape: boolean, still: boolean) {
  const view = faceSky(hour, landscape);
  return still ? { ...view, far: 1 } : { yaw: view.yaw + 0.55, ...RISING };
}
