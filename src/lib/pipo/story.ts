/**
 * O roteiro do Pipo, o assistente de IA do react-menu. Nada aqui chama um modelo:
 * são falas prontas para o que ele faz de verdade, consultar, propor e esperar
 * alguém aprovar.
 */
export type Mood = "idle" | "thinking" | "searching" | "listening" | "speaking" | "working" | "happy" | "error" | "sleeping";
export const PLACES = ["stock", "sales", "chats", "menu"] as const;
export type Place = (typeof PLACES)[number];

export type Line =
  | "hello"
  | "whySoldOut"
  | "readingStock"
  | "outOfCheese"
  | "bought"
  | "saving"
  | "backOnSale"
  | "declined"
  | "howWasSaturday"
  | "readingSales"
  | "saturday"
  | "readingChat"
  | "chatSummary"
  | "chatReply";

export type Beat = {
  mood: Mood;
  at: Place;
  /** Chega andando: a fala espera por ele. */
  walks?: boolean;
  /** Quem fala: a equipe da loja, o Pipo, ou o aviso do que ele está consultando. */
  who?: "person" | "pipo" | "tool";
  line?: Line;
  /** O cartão de aprovação está na tela. `tap` é o toque no botão, quando a cena anda sozinha. */
  ask?: "waiting" | "tap";
  /** O queijo já entrou no estoque. */
  stocked?: boolean;
  /** Sem isso, dura o tempo de ler a fala. */
  ms?: number;
};

export type Story = {
  beats: Beat[];
  /** O que acontece depois da resposta, quando ele pede aprovação. */
  approved?: Beat[];
  declined?: Beat[];
};

export const STORIES = {
  stock: {
    beats: [
      { mood: "listening", at: "menu", who: "person", line: "whySoldOut" },
      { mood: "searching", at: "stock", walks: true, who: "tool", line: "readingStock", ms: 2600 },
      { mood: "speaking", at: "stock", who: "pipo", line: "outOfCheese" },
      { mood: "listening", at: "stock", who: "person", line: "bought" },
      { mood: "listening", at: "stock", ask: "waiting", ms: 3000 },
    ],
    approved: [
      { mood: "working", at: "stock", who: "tool", line: "saving", stocked: true, ms: 1800 },
      { mood: "happy", at: "menu", walks: true, who: "pipo", line: "backOnSale", stocked: true, ms: 4600 },
    ],
    declined: [{ mood: "speaking", at: "stock", who: "pipo", line: "declined" }],
  },
  sales: {
    beats: [
      { mood: "listening", at: "chats", who: "person", line: "howWasSaturday" },
      { mood: "searching", at: "sales", walks: true, who: "tool", line: "readingSales", ms: 2600 },
      { mood: "speaking", at: "sales", who: "pipo", line: "saturday" },
    ],
  },
  chats: {
    beats: [
      { mood: "searching", at: "chats", walks: true, who: "tool", line: "readingChat", ms: 2600 },
      { mood: "speaking", at: "chats", who: "pipo", line: "chatSummary" },
      { mood: "happy", at: "chats", who: "pipo", line: "chatReply" },
    ],
  },
} satisfies Record<string, Story>;

export type StoryId = keyof typeof STORIES;

/** A volta do cartão da home: a mesma história do estoque, com alguém tocando em Aprovar, e um cochilo no fim. */
export const LOOP: Beat[] = [
  { mood: "idle", at: "menu", ms: 1400 },
  ...STORIES.stock.beats,
  { mood: "listening", at: "stock", ask: "tap", ms: 450 },
  ...STORIES.stock.approved,
  { mood: "sleeping", at: "menu", stocked: true, ms: 4200 },
];

/** O quadro de quem não quer movimento: a pergunta que resume o Pipo, esperando a resposta. */
export const STILL = LOOP.findIndex((beat) => beat.ask === "waiting");

/** Tempo para ler com calma. Uns 60 ms por letra, e nunca menos de dois segundos. */
export const readingTime = (text: string) => Math.max(2000, 900 + text.length * 60);
