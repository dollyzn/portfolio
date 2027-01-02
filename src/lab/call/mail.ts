import { unpack } from "../cans/voice.ts";
import { PIECES, unpackFace, unpackLine, type Face, type Portrait } from "./points.ts";

/** O que um desenho conta ao outro. Nenhum recado leva imagem: só pontos, números e, sem caminho direto, recados de voz. */
export type Mail =
  /** O rosto de agora: os pontos, o sorriso e a força da voz, de 0 a 1. */
  | { t: "face"; p: Face | string; smile: number; loud: number }
  /** O desenho parado, em pedaços: a linha e, no último, o rosto de onde ela saiu. */
  | { t: "line"; id: number; part: number; of: number; data: string; face?: string }
  /** O microfone da pessoa: fechado, mudo, aberto ou gravando um recado. */
  | { t: "mic"; state: MicState }
  | { t: "bit"; id: number; data: Float32Array | string }
  | { t: "say"; id: number; gain: number }
  | { t: "drop"; id: number }
  /** O retrato dos dois: pedir, responder e desistir. */
  | { t: "ask"; id: number }
  | { t: "answer"; id: number; yes: boolean }
  | { t: "unask"; id: number };
export const MIC_STATES = ["off", "muted", "open", "taping"] as const;
export type MicState = (typeof MIC_STATES)[number];

const finite = (value: unknown, low = -Infinity, high = Infinity): value is number => typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;

export function readMail(value: unknown): Mail | null {
  const { t, id, p, smile, loud, part, of, data, face, state, gain, yes } = (typeof value === "object" && value ? value : {}) as Record<string, unknown>;
  if (t === "face") {
    const points = unpackFace(p);
    return points && finite(smile, 0, 1) && finite(loud, 0, 1) ? { t, p: points, smile, loud } : null;
  }
  if (t === "mic") return MIC_STATES.includes(state as MicState) ? { t, state: state as MicState } : null;
  if (!Number.isSafeInteger(id) || (id as number) < 0) return null;
  const mine = id as number;
  switch (t) {
    case "line":
      return Number.isSafeInteger(of) && finite(of, 1, PIECES) && Number.isSafeInteger(part) && finite(part, 0, of - 1) && typeof data === "string" && (face === undefined || typeof face === "string") ? { t, id: mine, part, of, data, ...(face === undefined ? {} : { face: face as string }) } : null;
    case "ask":
    case "unask":
    case "drop":
      return { t, id: mine };
    case "answer":
      return typeof yes === "boolean" ? { t, id: mine, yes } : null;
    case "say":
      return finite(gain, 0, 20) ? { t, id: mine, gain } : null;
    case "bit": {
      const voice = typeof data === "string" ? unpack(data) : null;
      return voice && { t, id: mine, data: voice };
    }
    default:
      return null;
  }
}

/** Junta os pedaços de um desenho. Só guarda o que está chegando. */
export function createAlbum() {
  let now: { id: number; parts: string[] } | null = null;
  return {
    add({ id, part, of, data, face }: Extract<Mail, { t: "line" }>): Portrait | null {
      if (now?.id !== id) now = { id, parts: [] };
      now.parts[part] = data;
      if (part !== of - 1 || now.parts.length !== of || now.parts.includes(undefined as never)) return null;
      const [line, still] = [unpackLine(now.parts), unpackFace(face)];
      now = null;
      return line && still && { ...line, face: still };
    },
    clear: () => void (now = null),
  };
}
