import { SENS_GAMES, SENS_LIMITS, type SensGame } from "./sens.ts";

/** Regras do treino: o que cada rodada e cada segredo liberam. Sem DOM, para dar para testar. */
export const GUN_IDS = ["pistol", "smg", "rifle", "sniper"] as const;
export type GunId = (typeof GUN_IDS)[number];
/** O que dá para ter na mão. A faca vai junto com qualquer arma: não tem treino nem recorde. */
export type HeldId = GunId | "knife";

export const WORLD_IDS = ["sala", "mar", "blocos", "cidade", "pista", "estacao"] as const;
export type WorldId = (typeof WORLD_IDS)[number];

export const SKIN_IDS = [
  "grafite", "eletrico", "precisao", "mar", "pastel", "neon", "camuflagem", "dragao", "terminal", "diamante", "abissal", "ovni", "ouro", "desarme", "horizonte", "pipo", "organismo", "natal", "reveillon",
] as const;
export type SkinId = (typeof SKIN_IDS)[number];

/** Do mais fácil ao mais difícil de achar. */
export const RARITY = {
  grafite: "comum", eletrico: "comum", precisao: "rara", mar: "rara", neon: "rara", camuflagem: "rara", pastel: "epica", dragao: "epica",
  terminal: "secreta", diamante: "secreta", abissal: "secreta", ovni: "secreta", ouro: "secreta", desarme: "secreta", horizonte: "secreta", pipo: "secreta", organismo: "secreta", natal: "limitada", reveillon: "limitada",
} as const satisfies Record<SkinId, string>;
export type Rarity = (typeof RARITY)[SkinId];
const TIERS: Rarity[] = ["comum", "rara", "epica", "secreta", "limitada"];

export const SORTS = ["raridade", "novas"] as const;
export type Sort = (typeof SORTS)[number];

/** Arruma as skins para o arsenal: as da pessoa, na ordem que ela escolheu, e as que faltam, da mais fácil à mais difícil. */
export function sortSkins(all: readonly SkinId[], { open, sort }: Pick<Progress, "open" | "sort">) {
  const tier = (id: SkinId) => TIERS.indexOf(RARITY[id]);
  // `open` guarda a ordem em que elas chegaram.
  const newest = all.filter((id) => open.includes(id)).sort((a, b) => open.indexOf(b) - open.indexOf(a));
  return {
    owned: sort === "novas" ? newest : newest.sort((a, b) => tier(b) - tier(a) || SKIN_IDS.indexOf(a) - SKIN_IDS.indexOf(b)),
    missing: all.filter((id) => !open.includes(id)).sort((a, b) => tier(a) - tier(b)),
  };
}

export const CROSSHAIR = {
  shapes: ["cruz", "cruz-ponto", "ponto", "circulo"],
  colors: ["contraste", "branco", "verde", "ciano", "amarelo", "rosa"],
} as const;
export type Crosshair = { shape: (typeof CROSSHAIR.shapes)[number]; color: (typeof CROSSHAIR.colors)[number]; size: number };

/** O que está escondido nos cenários e o que cada um dá. */
export const SECRETS = {
  bloco: { worlds: ["blocos"], skins: [] },
  criatura: { worlds: [], skins: ["diamante"] },
  leviata: { worlds: [], skins: ["abissal"] },
  fuga: { worlds: ["cidade"], skins: [] },
  ovni: { worlds: [], skins: ["ovni"] },
  konami: { worlds: [], skins: ["ouro"] },
  bomba: { worlds: [], skins: ["desarme"] },
  longe: { worlds: [], skins: ["horizonte"] },
  pipo: { worlds: [], skins: ["pipo"] },
  telefone: { worlds: ["estacao"], skins: [] },
  organismo: { worlds: [], skins: ["organismo"] },
  presente: { worlds: [], skins: ["natal"] },
  fogos: { worlds: [], skins: ["reveillon"] },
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
  /** A rodada em pedaços, na ordem: ms por alvo (vazio = perdeu), ou parte acertada por segundo ou por bala do pente. */
  series: (number | null)[];
  /** O dia do desafio, se a rodada foi um. */
  day?: string;
};

export type Progress = {
  gun: GunId;
  guns: GunId[];
  world: WorldId;
  worlds: WorldId[];
  /** A skin de quem ainda não ganhou uma própria em `outfit`. */
  skin: SkinId;
  /** A skin de cada arma, e a da faca. */
  outfit: Partial<Record<HeldId, SkinId>>;
  /** As liberadas, na ordem em que chegaram. */
  open: SkinId[];
  /** As que a pessoa ainda não viu no arsenal. */
  fresh: SkinId[];
  sort: Sort;
  /** O prêmio mais difícil: a faca. */
  knife: boolean;
  /** Recorde por arma: ms na pistola e na sniper, precisão nas outras duas. */
  records: Partial<Record<GunId, number>>;
  /** As últimas rodadas de cada arma, da mais antiga à mais nova, na mesma medida do recorde. */
  history: Partial<Record<GunId, number[]>>;
  /** O melhor tempo no último desafio do dia jogado. */
  daily: { day: string; time: number } | null;
  sound: boolean;
  music: boolean;
  /** De 0 a 1. */
  soundVolume: number;
  musicVolume: number;
  /** Só no toque, e só onde o aparelho vibra. */
  vibration: boolean;
  /** Sempre na nossa medida, venha de que jogo vier. */
  sensitivity: number;
  /** De que jogo é o número que a pessoa vê nos Ajustes. */
  sensGame: SensGame;
  /** Na rodada, a câmera abre como a do jogo escolhido. */
  sameLens: boolean;
  crosshair: Crosshair;
};

export const START: Progress = {
  gun: "pistol",
  guns: ["pistol"],
  world: "sala",
  worlds: ["sala"],
  skin: "grafite",
  outfit: {},
  open: ["grafite"],
  fresh: [],
  sort: "raridade",
  knife: false,
  records: {},
  history: {},
  daily: null,
  sound: true,
  music: true,
  soundVolume: 1,
  musicVolume: 1,
  vibration: true,
  sensitivity: 1,
  sensGame: "treino",
  sameLens: true,
  crosshair: { shape: "cruz", color: "contraste", size: 1 },
};

/** Metas. Tempos em milissegundos, precisão de 0 a 1. */
export const GOALS = { smg: 0.9, rifle: 0.45, sniper: 0.5, mar: 700, pastel: 550, neon: 0.65, camuflagem: 0.75, dragao: 450, knife: 3 } as const;

/** De que arma é o recorde que mede cada meta. As outras pedem mais que um número. */
export const MEASURED: Partial<Record<SkinId | GunId, GunId>> = { mar: "pistol", neon: "smg", camuflagem: "rifle", dragao: "sniper", rifle: "smg", sniper: "rifle" };

/** A skin que uma arma está usando. */
export const skinOf = ({ outfit, skin }: Pick<Progress, "outfit" | "skin">, id: HeldId) => outfit[id] ?? skin;

export const outfitOf = (progress: Pick<Progress, "outfit" | "skin">) => Object.fromEntries([...GUN_IDS, "knife" as const].map((id) => [id, skinOf(progress, id)])) as Record<HeldId, SkinId>;

/** Quantas rodadas o histórico guarda. */
export const KEEP = 20;

/** Nestas, menos é melhor. */
export const timed = (gun: GunId) => gun === "pistol" || gun === "sniper";
export const scoreOf = (result: RoundResult) => (timed(result.gun) ? result.avg : result.accuracy);

/** As patentes, da segunda em diante: o recorde que cada uma pede. */
const RANKS: Record<GunId, readonly number[]> = {
  pistol: [900, 700, 550, 430],
  smg: [0.3, 0.45, 0.6, 0.75],
  rifle: [0.35, 0.5, 0.65, 0.8],
  sniper: [700, 550, 450, 350],
};
export const RANK_IDS = ["recruta", "soldado", "atirador", "elite", "lenda"] as const;

/** A patente de um resultado e quanto falta para a próxima (`null` no topo). */
export function rankOf(gun: GunId, score: number) {
  const level = RANKS[gun].filter((goal) => (timed(gun) ? score <= goal : score >= goal)).length;
  return { level, id: RANK_IDS[level], next: RANKS[gun][level] ?? null };
}

/** Em quantas armas a pessoa já tem a patente que a faca pede. */
export const knifeSteps = (records: Progress["records"]) => GUN_IDS.filter((id) => records[id] !== undefined && rankOf(id, records[id]).level >= GOALS.knife).length;

export type Won = { guns: GunId[]; worlds: WorldId[]; skins: SkinId[]; knife: boolean };

function earned({ gun, hits, misses, accuracy, avg }: RoundResult): Won {
  const won: Won = { guns: [], worlds: [], skins: hits > 0 ? ["eletrico"] : [], knife: false };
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
    if (hits > 0) won.worlds.push("pista");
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
    knife: false,
  };
  return {
    won,
    progress: {
      ...progress,
      guns: [...progress.guns, ...won.guns],
      worlds: [...progress.worlds, ...won.worlds],
      open: [...progress.open, ...won.skins],
      fresh: [...progress.fresh, ...won.skins],
    },
  };
}

/** A trapaça: tudo de uma vez, até o que só aparece em época de festa. */
export const grantAll = (progress: Progress): Progress => ({ ...grant(progress, { guns: GUN_IDS, worlds: WORLD_IDS, skins: SKIN_IDS }).progress, knife: true });

export function finishRound(progress: Progress, result: RoundResult): { progress: Progress; won: Won; record: boolean } {
  const next = grant(progress, earned(result));
  const score = scoreOf(result);
  const before = progress.records[result.gun];
  const { day } = result;
  const past = progress.history[result.gun] ?? [];
  const kept = {
    ...next.progress,
    history: score === null ? progress.history : { ...progress.history, [result.gun]: [...past, score].slice(-KEEP) },
    daily: day && score !== null && (progress.daily?.day !== day || score < progress.daily.time) ? { day, time: score } : progress.daily,
  };
  const record = score !== null && score > 0 && (before === undefined || (timed(result.gun) ? score < before : score > before));
  const records = record ? { ...progress.records, [result.gun]: score } : progress.records;
  const knife = progress.knife || knifeSteps(records) === GUN_IDS.length;
  return {
    won: { ...next.won, knife: knife && !progress.knife },
    // A primeira rodada não bate recorde de ninguém.
    record: record && before !== undefined,
    progress: { ...kept, records, knife },
  };
}

/** Quase nada acertou: merece a tela clássica. */
export const wasted = ({ accuracy }: RoundResult) => accuracy < 0.25;

const known = <Id extends string>(all: readonly Id[], first: Id, saved: unknown) =>
  all.filter((id) => id === first || (Array.isArray(saved) && saved.includes(id)));

/** Como `known`, mas na ordem em que foi salvo. */
const inOrder = <Id extends string>(all: readonly Id[], saved: unknown) => (Array.isArray(saved) ? all.filter((id) => saved.includes(id)).sort((a, b) => saved.indexOf(a) - saved.indexOf(b)) : []);

const within = (value: unknown, low: number, high: number, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback);

/** O que veio do navegador pode ser de outra versão, ou editado à mão. */
export function parseProgress(raw: string | null): Progress {
  try {
    const saved = JSON.parse(raw ?? "null") as (Partial<Progress> & { smg?: unknown; best?: unknown }) | null;
    if (!saved || typeof saved !== "object") return START;
    const open: SkinId[] = ["grafite", ...inOrder(SKIN_IDS, saved.open).filter((id) => id !== "grafite")];
    const outfit: Progress["outfit"] = {};
    for (const id of [...GUN_IDS, "knife"] as const) {
      const worn = open.find((skin) => skin === (saved.outfit as Record<string, unknown> | undefined)?.[id]);
      if (worn) outfit[id] = worn;
    }
    // A primeira versão só tinha a pistola e guardava `smg` e `best` soltos.
    const guns = known(GUN_IDS, "pistol", saved.guns ?? (saved.smg === true ? ["smg"] : []));
    const worlds = known(WORLD_IDS, "sala", saved.worlds);
    const records: Progress["records"] = {};
    const old = saved.records ?? { pistol: saved.best };
    for (const id of GUN_IDS) {
      const value = (old as Record<string, unknown>)[id];
      if (typeof value === "number" && value > 0) records[id] = value;
    }
    const history: Progress["history"] = {};
    for (const id of GUN_IDS) {
      const rounds: unknown = saved.history?.[id];
      if (!Array.isArray(rounds)) continue;
      const kept = rounds.filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0).slice(-KEEP);
      if (kept.length) history[id] = kept;
    }
    const { day, time } = saved.daily ?? {};
    return {
      gun: guns.find((id) => id === saved.gun) ?? "pistol",
      guns,
      world: worlds.find((id) => id === saved.world) ?? "sala",
      worlds,
      skin: open.find((id) => id === saved.skin) ?? "grafite",
      outfit,
      open,
      fresh: inOrder(open, saved.fresh),
      sort: SORTS.find((id) => id === saved.sort) ?? "raridade",
      knife: saved.knife === true,
      records,
      history,
      daily: typeof day === "string" && typeof time === "number" && time > 0 ? { day, time } : null,
      sound: saved.sound !== false,
      music: saved.music !== false,
      soundVolume: within(saved.soundVolume, 0, 1, 1),
      musicVolume: within(saved.musicVolume, 0, 1, 1),
      vibration: saved.vibration !== false,
      sensitivity: within(saved.sensitivity, ...SENS_LIMITS, 1),
      sensGame: SENS_GAMES.find((id) => id === saved.sensGame) ?? "treino",
      sameLens: saved.sameLens !== false,
      crosshair: {
        shape: CROSSHAIR.shapes.find((id) => id === saved.crosshair?.shape) ?? "cruz",
        color: CROSSHAIR.colors.find((id) => id === saved.crosshair?.color) ?? "contraste",
        size: within(saved.crosshair?.size, 0.5, 2, 1),
      },
    };
  } catch {
    return START;
  }
}
