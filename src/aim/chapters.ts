/** As partes da página de como o jogo foi feito. Cada uma pede uma coisa diferente do palco. */
export const CHAPTERS = ["inicio", "pecas", "camadas", "pincel", "armas"] as const;
export type Chapter = (typeof CHAPTERS)[number];

/** As camadas da pintura. Cada uma entra por cima das anteriores. */
export const LAYERS = ["forma", "cor", "relevo", "metal", "luz", "verniz"] as const;
