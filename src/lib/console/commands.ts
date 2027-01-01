import type { AppPath } from "../../i18n/routing.ts";

/** Nome em português, nome em inglês e atalhos. O primeiro de cada idioma é o que aparece na ajuda. */
const COMMANDS = {
  help: { pt: "ajuda", en: "help", also: ["?"] },
  about: { pt: "sobre", en: "about", also: ["whoami", "quemsou"] },
  reactMenu: { pt: "react-menu", en: "react-menu", also: ["reactmenu"] },
  recibo: { pt: "recibo-livre", en: "recibo-livre", also: ["recibo", "receipt"] },
  robots: { pt: "robos", en: "robots", also: ["robo", "robot", "rpa", "bot", "bots"] },
  lab: { pt: "lab", en: "lab", also: ["laboratorio", "laboratory", "experimentos", "experiments"] },
  github: { pt: "github", en: "github", also: ["ilha", "island", "git log"] },
  experience: { pt: "experiencia", en: "experience", also: [] },
  resume: { pt: "curriculo", en: "resume", also: ["cv"] },
  aim: { pt: "mira", en: "aim", also: ["map aim_range"] },
  contact: { pt: "contato", en: "contact", also: ["email"] },
  stack: { pt: "stack", en: "stack", also: ["tecnologias", "technologies", "tech"] },
  theme: { pt: "tema", en: "theme", also: [] },
  looks: { pt: "temas", en: "themes", also: [] },
  language: { pt: "english", en: "portugues", also: ["idioma", "lang"] },
  key: { pt: "tecla", en: "key", also: ["unbind", "bind"] },
  clear: { pt: "limpar", en: "clear", also: ["cls"] },
  quit: { pt: "sair", en: "quit", also: ["exit"] },
  // Fora da ajuda: para quem procura.
  home: { pt: "inicio", en: "home", also: ["disconnect", "cd"] },
  colophon: { pt: "colofao", en: "colophon", also: ["version"] },
  give: { pt: "give", en: "give", also: [] },
  giveSkin: { pt: "give skin_terminal", en: "give skin_terminal", also: [] },
  cheats: { pt: "sv_cheats 1", en: "sv_cheats 1", also: ["sv_cheats"] },
  noclip: { pt: "noclip", en: "noclip", also: [] },
  god: { pt: "god", en: "god", also: [] },
  sudo: { pt: "sudo", en: "sudo", also: [] },
  impulse: { pt: "impulse 101", en: "impulse 101", also: ["impulse"] },
  gamemode: { pt: "/gamemode creative", en: "/gamemode creative", also: ["/gamemode", "gamemode"] },
  night: { pt: "/time set night", en: "/time set night", also: ["/time set midnight", "time set night"] },
  day: { pt: "/time set day", en: "/time set day", also: ["/time", "time set day"] },
  hesoyam: { pt: "hesoyam", en: "hesoyam", also: ["aezakmi", "baguvix", "gta", "san andreas", "grove street", "cj"] },
  konami: { pt: "konami", en: "konami", also: ["up up down down left right left right b a", "cima cima baixo baixo esquerda direita esquerda direita b a"] },
  pastel: { pt: "pastel", en: "pastel", also: ["pastel de queijo"] },
  pipo: { pt: "pipo", en: "pipo", also: ["ai", "ia", "assistant", "assistente"] },
  flash: { pt: "flashbang", en: "flashbang", also: ["flash", "fire in the hole"] },
  smoke: { pt: "smoke", en: "smoke", also: ["smokegrenade", "smoke grenade", "fumaca"] },
  sens: { pt: "sensitivity", en: "sensitivity", also: ["sens", "sensibilidade"] },
  rush: { pt: "rush b", en: "rush b", also: ["rush"] },
  bomb: { pt: "7355608", en: "7355608", also: ["defuse", "desarmar"] },
  christmas: { pt: "feliz natal", en: "merry christmas", also: ["natal", "christmas", "xmas", "ho ho ho"] },
  newYear: { pt: "feliz ano novo", en: "happy new year", also: ["ano novo", "reveillon", "new year"] },
  tracker: { pt: "rastreador", en: "motion tracker", also: ["tracker", "motion", "m314"] },
  android: { pt: "apolo", en: "apollo", also: ["seegson", "working joe", "joe", "androide", "android"] },
  ripley: { pt: "ripley", en: "ripley", also: ["amanda", "amanda ripley", "alien", "isolation", "alien isolation", "sevastopol", "xenomorph", "xenomorfo", "nostromo"] },
  leviathan: { pt: "leviata", en: "leviathan", also: ["reaper"] },
} as const;

export type CommandId = keyof typeof COMMANDS;

export const LISTED = [
  "about", "reactMenu", "recibo", "robots", "lab", "github", "experience", "resume", "aim", "contact", "stack", "theme", "looks", "language", "key", "clear", "quit",
] as const satisfies readonly CommandId[];

export const GO_TO: Partial<Record<CommandId, AppPath>> = {
  home: "/",
  about: "/sobre",
  reactMenu: "/react-menu",
  recibo: "/recibo-livre",
  robots: "/robos",
  lab: "/lab",
  github: "/github",
  experience: "/experiencia",
  stack: "/tecnologias",
  aim: "/mira",
  contact: "/contato",
  colophon: "/colofao",
};

export const nameOf = (id: CommandId, locale: "pt" | "en") => COMMANDS[id][locale];

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");

/** Entende os dois idiomas, com ou sem acento. Comando com argumento vale antes do comando sozinho. */
export function findCommand(input: string): CommandId | null {
  const text = plain(input);
  const names = (Object.keys(COMMANDS) as CommandId[]).flatMap((id) => {
    const { pt, en, also } = COMMANDS[id];
    return [pt, en, ...also].map((name) => ({ id, name: plain(name) }));
  });
  return (
    names.find(({ name }) => name === text)?.id ?? names.find(({ name }) => name === text.split(" ")[0])?.id ?? null
  );
}
