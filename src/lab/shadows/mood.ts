/** Os três cenários. Cada um é recortado em três papéis, e muda com o que acontece na história. */
export const SCENES = ["forest", "sea", "roofs"] as const;
export type Scene = (typeof SCENES)[number];

/** O que muda em cena, quase tudo de 0 a 1. */
export type Mood = {
  rain: number;
  /** Cogumelos, conchas e flores por onde se passou. */
  bloom: number;
  /** A lua no alto: 0 fora de cena, 1 no lugar dela. */
  moon: number;
  /** A maré, e a força do farol. */
  tide: number;
  lamp: number;
  /** Quantas janelas acesas. */
  windows: number;
  /** Vaga-lumes, no mato; estrelas no mar e nos telhados. */
  sparks: number;
};
export const CALM: Mood = { rain: 0, bloom: 0, moon: 0, tide: 0.25, lamp: 0, windows: 0, sparks: 0.25 };
