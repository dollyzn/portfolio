/** Regras do treino: o que cada rodada libera. Sem DOM, para dar para testar. */
export const ROUND = 20;

export const SKIN_IDS = ["grafite", "eletrico", "precisao", "mar", "terminal", "pastel"] as const;
export type SkinId = (typeof SKIN_IDS)[number];

export type RoundResult = { avg: number; best: number; accuracy: number; misses: number };
export type Progress = { skin: SkinId; open: SkinId[]; smg: boolean; best: number | null; sound: boolean; sensitivity: number };

export const START: Progress = { skin: "grafite", open: ["grafite"], smg: false, best: null, sound: true, sensitivity: 1 };

/** Tempos médios por alvo, em milissegundos. */
export const PACE = { mar: 700, pastel: 550 } as const;

export function summarize(times: number[], misses: number): RoundResult {
  return {
    avg: times.reduce((sum, time) => sum + time, 0) / times.length,
    best: Math.min(...times),
    accuracy: times.length / (times.length + misses),
    misses,
  };
}

function earned({ avg, misses }: RoundResult): SkinId[] {
  const skins: SkinId[] = ["eletrico"];
  if (misses === 0) skins.push("precisao");
  if (avg < PACE.mar) skins.push("mar");
  if (misses === 0 && avg < PACE.pastel) skins.push("pastel");
  return skins;
}

export function finishRound(progress: Progress, result: RoundResult): { progress: Progress; won: SkinId[] } {
  const won = earned(result).filter((id) => !progress.open.includes(id));
  return {
    won,
    progress: {
      ...progress,
      open: [...progress.open, ...won],
      smg: progress.smg || result.accuracy >= 0.9,
      best: progress.best === null ? result.avg : Math.min(progress.best, result.avg),
    },
  };
}

export const unlock = (progress: Progress, id: SkinId): Progress =>
  progress.open.includes(id) ? progress : { ...progress, open: [...progress.open, id] };

/** O que veio do navegador pode ser de outra versão, ou editado à mão. */
export function parseProgress(raw: string | null): Progress {
  try {
    const saved = JSON.parse(raw ?? "null") as Partial<Progress> | null;
    if (!saved || typeof saved !== "object") return START;
    const open = SKIN_IDS.filter((id) => id === "grafite" || (Array.isArray(saved.open) && saved.open.includes(id)));
    return {
      open,
      skin: open.find((id) => id === saved.skin) ?? "grafite",
      smg: saved.smg === true,
      best: typeof saved.best === "number" && saved.best > 0 ? saved.best : null,
      sound: saved.sound !== false,
      sensitivity: typeof saved.sensitivity === "number" ? Math.min(3, Math.max(0.2, saved.sensitivity)) : 1,
    };
  } catch {
    return START;
  }
}
