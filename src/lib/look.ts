import { SECRETS, type Progress, type SecretId } from "../aim/progress.ts";

/** Os temas escondidos. As cores de cada um estão em `app/looks.css`, sempre por cima do tema escuro. */
export const LOOK_IDS = ["cs", "blocos", "neon", "mar", "estacao"] as const;
export type Look = (typeof LOOK_IDS)[number];

/** O segredo do treino de mira que libera cada um. */
export const LOOK_SECRET = { cs: "bomba", blocos: "criatura", neon: "fuga", mar: "leviata", estacao: "organismo" } as const satisfies Record<Look, SecretId>;

/** O primeiro nome de cada idioma é o que o console mostra. */
const NAMES: Record<Look, { pt: string; en: string; also: string[] }> = {
  cs: { pt: "cs", en: "cs", also: ["cs16", "cs 1.6", "1.6", "counter-strike"] },
  blocos: { pt: "blocos", en: "blocks", also: ["minecraft", "mine", "bloco"] },
  neon: { pt: "neon", en: "neon", also: ["gta", "vice city", "vice"] },
  mar: { pt: "mar", en: "sea", also: ["subnautica", "ocean", "oceano"] },
  estacao: { pt: "estacao", en: "station", also: ["estação", "alien", "isolation", "alien isolation", "sevastopol"] },
};

export const lookName = (look: Look, locale: "pt" | "en") => NAMES[look][locale];

export function findLook(text: string): Look | null {
  const name = text.trim().toLowerCase();
  return LOOK_IDS.find((id) => [NAMES[id].pt, NAMES[id].en, ...NAMES[id].also].includes(name)) ?? null;
}

export const lookOf = (secret: string): Look | null => LOOK_IDS.find((id) => LOOK_SECRET[id] === secret) ?? null;

/** Quem já tem o que o segredo dá já achou o segredo. */
export function hasLook(progress: Progress, look: Look) {
  const { skins, worlds }: (typeof SECRETS)[SecretId] = SECRETS[LOOK_SECRET[look]];
  return skins.every((id) => progress.open.includes(id)) && worlds.every((id) => progress.worlds.includes(id));
}

const KEY = "nsantos:visual";

/** Roda antes da primeira pintura: sem isto, a página abriria no tema comum e piscaria. */
export const LOOK_SCRIPT = `try{var l=localStorage.getItem("${KEY}");if(/^(${LOOK_IDS.join("|")})$/.test(l))document.documentElement.dataset.look=l}catch(e){}`;

export function restoreLook() {
  try {
    const look = LOOK_IDS.find((id) => id === localStorage.getItem(KEY));
    if (look) document.documentElement.dataset.look = look;
  } catch {
    // armazenamento bloqueado: fica o tema comum
  }
}

export function wearLook(look: Look | null) {
  if (look) document.documentElement.dataset.look = look;
  else delete document.documentElement.dataset.look;
  try {
    if (look) localStorage.setItem(KEY, look);
    else localStorage.removeItem(KEY);
  } catch {
    // armazenamento bloqueado: vale só nesta visita
  }
}
