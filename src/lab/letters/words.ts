/** O que cada palavra faz, em português e em inglês. A primeira de cada lista é a que aparece como sugestão. */
const WORDS = {
  feather: ["pena pluma penas algodão papel folha leve", "feather feathers fluff cotton paper leaf light"],
  lead: ["chumbo âncora bigorna pedra ferro pesado peso elefante", "lead anchor anvil stone rock iron heavy weight elephant"],
  ice: ["gelo sabão patins escorrega liso pinguim", "ice soap skates slippery penguin"],
  spring: ["mola pula pulo canguru sapo borracha bola", "spring jump bounce kangaroo frog rubber ball"],
  balloon: ["balão bexiga hélio nuvem", "balloon balloons helium cloud"],
  fire: ["fogo fogueira incêndio chama queima brasa", "fire flame burn bonfire ember"],
  glass: ["vidro cristal copo espelho frágil", "glass crystal mirror fragile"],
  sleep: ["sono dormir preguiça soneca cansaço domingo", "sleep sleepy nap tired lazy sunday"],
  fear: ["medo susto pavor fantasma terror barata", "fear scared ghost terror afraid spider"],
  magnet: ["ímã imã atração", "magnet attraction"],
  love: ["amor paixão carinho beijo saudade abraço coração", "love passion kiss hug heart"],
  quake: ["terremoto tremor caos bagunça", "earthquake quake tremor chaos mess"],
  wind: ["vento ventania furacão tornado sopro", "wind gale hurricane tornado breeze"],
  rain: ["chuva temporal tempestade garoa", "rain storm drizzle shower"],
  jelly: ["gelatina pudim geleia mole", "jelly jello pudding wobble"],
  space: ["espaço astronauta galáxia lua órbita universo", "space astronaut galaxy moon orbit universe"],
  dark: ["escuro noite sombra segredo", "dark night shadow secret"],
  water: ["água mar oceano piscina barco nadar", "water sea ocean pool boat swim"],
  party: ["festa carnaval aniversário viva parabéns alegria dança", "party carnival birthday hooray dance joy"],
  rocket: ["foguete decolar voar", "rocket launch fly liftoff"],
  sand: ["areia praia deserto pó tempo", "sand beach desert dust time"],
  fast: ["rápido veloz pressa corrida", "fast quick speed hurry race"],
  slow: ["lento devagar tartaruga lesma calma", "slow slowly turtle snail calm"],
  big: ["gigante grande enorme", "giant big huge"],
  tiny: ["formiga pequeno minúsculo", "ant tiny small"],
} as const;
export type Trait = keyof typeof WORDS | "alive";
export const TRAITS = Object.keys(WORDS) as Exclude<Trait, "alive">[];

/** Sem acento e sem capricho: "Balão", "BALAO" e "balão" são a mesma palavra. */
export const plain = (word: string) => word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const LOOKUP = new Map(TRAITS.flatMap((trait) => WORDS[trait].flatMap((list) => list.split(" ").map((word) => [plain(word), trait] as const))));

/** Qualquer palavra fora da lista ganha vida. */
export const traitOf = (word: string): Trait => LOOKUP.get(plain(word)) ?? "alive";
export const sampleOf = (trait: Exclude<Trait, "alive">, pt: boolean) => WORDS[trait][pt ? 0 : 1].split(" ")[0];

export const LONGEST = 14;
/** Só letras e números, e no máximo o que cabe na tela. */
export const tidy = (text: string) => [...text.normalize("NFC").replace(/[^\p{L}\p{N}]/gu, "")].slice(0, LONGEST).join("");
