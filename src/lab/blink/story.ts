export type Light = "left" | "right" | "attic" | "door";
type Field = { place: "field"; /** O tamanho da casa: quanto maior, mais perto. */ near: number; lit: Light[]; bird?: boolean; posts?: boolean; /** Onde alguém aparece. */ someone?: "left" | "door"; /** Quem espera do lado de fora, do mais longe ao mais perto. */ other?: 0 | 1 | 2 | 3 };
type Room = { place: "room"; /** A cadeira já puxada para quem chega. */ out?: boolean; cup?: boolean; lamp: boolean; picture: "house" | "room" | "empty"; /** Lá fora, a distância de quem vem. */ visitor?: "far" | "near"; /** Quem já entrou. */ other?: "window" | "corner" | "chair" };
export type Scene = Field | Room;

/**
 * O que está na cena antes de cada piscada. Entre uma e outra, nada muda enquanto a
 * pessoa olha: é a única regra da história.
 */
export const STORY: readonly Scene[] = [
  { place: "field", near: 0.62, lit: ["right"], bird: true },
  { place: "field", near: 0.62, lit: ["attic"], bird: false },
  { place: "field", near: 1.25, lit: ["attic"], posts: true },
  { place: "field", near: 1.25, lit: ["left"], posts: true, someone: "left" },
  { place: "field", near: 2.3, lit: ["left", "right"], posts: true },
  { place: "field", near: 2.3, lit: ["door"], posts: true, someone: "door" },
  { place: "field", near: 4.6, lit: ["door"] },
  { place: "room", lamp: true, picture: "house" },
  { place: "room", lamp: true, picture: "room", out: true, cup: true },
  { place: "room", lamp: true, picture: "empty", out: true, cup: true, visitor: "far" },
  { place: "room", lamp: false, picture: "empty", out: true, cup: true, visitor: "near" },
];
export const BLINKS = STORY.length - 1;
