/** O que a lanterna e o museu dizem um ao outro. */
import { FINDS, type FindId } from "./museum.ts";

export type Mail =
  /** Cada um conta o que é: o celular vira lanterna, e a tela maior, museu. */
  | { t: "role"; phone: boolean }
  /** Ligeiro, muitas vezes por segundo: graus a partir do centro. */
  | { t: "aim"; yaw: number; pitch: number; on: boolean }
  /** A mira volta para o meio do que o museu mostra agora. */
  | { t: "centre" }
  | { t: "found"; id: FindId };

export function readMail(value: unknown): Mail | null {
  const { t, phone, yaw, pitch, on, id } = (typeof value === "object" && value ? value : {}) as Record<string, unknown>;
  const angle = (one: unknown): one is number => typeof one === "number" && Math.abs(one) <= 90;
  if (t === "role" && typeof phone === "boolean") return { t, phone };
  if (t === "aim" && angle(yaw) && angle(pitch) && typeof on === "boolean") return { t, yaw, pitch, on };
  if (t === "centre") return { t };
  if (t === "found" && FINDS.includes(id as FindId)) return { t, id: id as FindId };
  return null;
}
/** Só o celular de um par é lanterna. Dois iguais: quem chegou por último. */
export const isTorch = (phone: boolean, theirs: boolean, first: boolean) => (phone === theirs ? !first : phone);
