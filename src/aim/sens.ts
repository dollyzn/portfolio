/** A sensibilidade de outros FPS. Cada jogo gira um ângulo fixo por contagem do mouse: com o mesmo mouse, a conta é exata e o DPI não entra. */
export const SENS_GAMES = ["treino", "cs2", "valorant"] as const;
export type SensGame = (typeof SENS_GAMES)[number];
export type OtherGame = Exclude<SensGame, "treino">;

/** Quanto a câmera gira por contagem com a nossa sensibilidade em 1, em radianos. */
export const TURN = 0.0011;
const OURS = (TURN * 180) / Math.PI;
/** Graus por contagem com a sensibilidade em 1. */
const YAW: Record<OtherGame, number> = { cs2: 0.022, valorant: 0.07 };
/** Abertura vertical da câmera, em graus: 90° em 4:3 no CS2 e 103° em 16:9 no Valorant, na horizontal. */
export const LENS: Record<OtherGame, number> = { cs2: 73.74, valorant: 70.53 };

/** O que cabe guardar: do mais lento ao mais rápido que alguém usaria. */
export const SENS_LIMITS = [0.02, 8] as const;

export const toGame = (game: OtherGame, sensitivity: number) => (sensitivity * OURS) / YAW[game];

/** A nossa sensibilidade para o número daquele jogo, ou nada se ele não fizer sentido. */
export function fromGame(game: OtherGame, value: number): number | null {
  const ours = (value * YAW[game]) / OURS;
  return ours >= SENS_LIMITS[0] && ours <= SENS_LIMITS[1] ? ours : null;
}

/** Lê "0,4" e "0.4". */
export function readNumber(text: string): number | null {
  const clean = text.trim().replace(",", ".");
  return /^\d*\.?\d+$|^\d+\.$/.test(clean) ? Number(clean) : null;
}
