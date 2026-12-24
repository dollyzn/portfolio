/** Regras do treino: o que cada rodada e cada segredo liberam. Sem DOM, para dar para testar. */
export const GUN_IDS = ["pistol", "smg", "rifle", "sniper"] as const;
export type GunId = (typeof GUN_IDS)[number];

export const WORLD_IDS = ["sala", "mar", "blocos"] as const;
export type WorldId = (typeof WORLD_IDS)[number];

export const SKIN_IDS = [
  "grafite", "eletrico", "precisao", "mar", "pastel", "neon", "camuflagem", "dragao", "terminal", "diamante", "abissal",
] as const;
export type SkinId = (typeof SKIN_IDS)[number];

/** O que está escondido nos cenários e o que cada um dá. */
export const SECRETS = {
  bloco: { worlds: ["blocos"], skins: [] },
  criatura: { worlds: [], skins: ["diamante"] },
  leviata: { worlds: [], skins: ["abissal"] },
} as const satisfies Record<string, { worlds: readonly WorldId[]; skins: readonly SkinId[] }>;
export type SecretId = keyof typeof SECRETS;

export type RoundResult = {
  gun: GunId;
  hits: number;
  misses: number;
  /** De 0 a 1. Na submetralhadora, a parte do tempo com a mira no alvo. */
  accuracy: number;
  /** Tempo médio por alvo, em ms. Só nas armas de reflexo, e só com pelo menos um acerto. */
  avg: number | null;
  /** O melhor momento: ms no alvo mais rápido, segundos seguidos no alvo ou acertos no melhor pente. */
  best: number | null;
};

export type Progress = {
  gun: GunId;
  guns: GunId[];
  world: WorldId;
  worlds: WorldId[];
  skin: SkinId;
  open: SkinId[];
  /** Recorde por arma: ms na pistola e na sniper, precisão nas outras duas. */
  records: Partial<Record<GunId, number>>;
  sound: boolean;
  sensitivity: number;
};

export const START: Progress = {
  gun: "pistol",
  guns: ["pistol"],
  world: "sala",
  worlds: ["sala"],
  skin: "grafite",
  open: ["grafite"],
  records: {},
  sound: true,
  sensitivity: 1,
};

/** Metas. Tempos em milissegundos, precisão de 0 a 1. */
export const GOALS = { smg: 0.9, rifle: 0.45, sniper: 0.5, mar: 700, pastel: 550, neon: 0.65, camuflagem: 0.75, dragao: 450 } as const;

/** Nestas, menos é melhor. */
export const timed = (gun: GunId) => gun === "pistol" || gun === "sniper";
export const scoreOf = (result: RoundResult) => (timed(result.gun) ? result.avg : result.accuracy);

export type Won = { guns: GunId[]; worlds: WorldId[]; skins: SkinId[] };

function earned({ gun, hits, misses, accuracy, avg }: RoundResult): Won {
  const won: Won = { guns: [], worlds: [], skins: hits > 0 ? ["eletrico"] : [] };
  const clean = misses === 0 && hits > 0;
  if (gun === "pistol") {
    if (accuracy >= GOALS.smg) won.guns.push("smg");
    if (clean) won.skins.push("precisao");
    if (avg !== null && avg < GOALS.mar) won.skins.push("mar");
    if (clean && avg !== null && avg < GOALS.pastel) won.skins.push("pastel");
  }
  if (gun === "smg") {
    won.worlds.push("mar");
    if (accuracy >= GOALS.rifle) won.guns.push("rifle");
    if (accuracy >= GOALS.neon) won.skins.push("neon");
  }
  if (gun === "rifle") {
    if (accuracy >= GOALS.sniper) won.guns.push("sniper");
    if (accuracy >= GOALS.camuflagem) won.skins.push("camuflagem");
  }
  if (gun === "sniper" && avg !== null && avg < GOALS.dragao) won.skins.push("dragao");
  return won;
}

/** Soma o que é novo e diz o que mudou. */
export function grant(progress: Progress, gift: { guns?: readonly GunId[]; worlds?: readonly WorldId[]; skins?: readonly SkinId[] }) {
  const won: Won = {
    guns: (gift.guns ?? []).filter((id) => !progress.guns.includes(id)),
    worlds: (gift.worlds ?? []).filter((id) => !progress.worlds.includes(id)),
    skins: (gift.skins ?? []).filter((id) => !progress.open.includes(id)),
  };
  return {
    won,
    progress: {
      ...progress,
      guns: [...progress.guns, ...won.guns],
      worlds: [...progress.worlds, ...won.worlds],
      open: [...progress.open, ...won.skins],
    },
  };
}

export function finishRound(progress: Progress, result: RoundResult): { progress: Progress; won: Won; record: boolean } {
  const next = grant(progress, earned(result));
  const score = scoreOf(result);
  const before = progress.records[result.gun];
  const record = score !== null && score > 0 && (before === undefined || (timed(result.gun) ? score < before : score > before));
  return {
    won: next.won,
    // A primeira rodada não bate recorde de ninguém.
    record: record && before !== undefined,
    progress: record ? { ...next.progress, records: { ...progress.records, [result.gun]: score } } : next.progress,
  };
}

/** Quase nada acertou: merece a tela clássica. */
export const wasted = ({ accuracy }: RoundResult) => accuracy < 0.25;

const known = <Id extends string>(all: readonly Id[], first: Id, saved: unknown) =>
  all.filter((id) => id === first || (Array.isArray(saved) && saved.includes(id)));

/** O que veio do navegador pode ser de outra versão, ou editado à mão. */
export function parseProgress(raw: string | null): Progress {
  try {
    const saved = JSON.parse(raw ?? "null") as (Partial<Progress> & { smg?: unknown; best?: unknown }) | null;
    if (!saved || typeof saved !== "object") return START;
    const open = known(SKIN_IDS, "grafite", saved.open);
    // A primeira versão só tinha a pistola e guardava `smg` e `best` soltos.
    const guns = known(GUN_IDS, "pistol", saved.guns ?? (saved.smg === true ? ["smg"] : []));
    const worlds = known(WORLD_IDS, "sala", saved.worlds);
    const records: Progress["records"] = {};
    const old = saved.records ?? { pistol: saved.best };
    for (const id of GUN_IDS) {
      const value = (old as Record<string, unknown>)[id];
      if (typeof value === "number" && value > 0) records[id] = value;
    }
    return {
      gun: guns.find((id) => id === saved.gun) ?? "pistol",
      guns,
      world: worlds.find((id) => id === saved.world) ?? "sala",
      worlds,
      skin: open.find((id) => id === saved.skin) ?? "grafite",
      open,
      records,
      sound: saved.sound !== false,
      sensitivity: typeof saved.sensitivity === "number" ? Math.min(3, Math.max(0.2, saved.sensitivity)) : 1,
    };
  } catch {
    return START;
  }
}
