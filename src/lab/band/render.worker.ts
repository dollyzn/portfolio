import type { Heard } from "./hear.ts";
import { perform, type Stem } from "./mix.ts";
import { PLAYERS, type Song } from "./songs.ts";
import type { Voice } from "./voice.ts";

export type Order = { id: number; voice: Voice; heard: Heard; song: Song; rate: number };
export type Made = { id: number; stems: Stem[] };
const scope = self as unknown as { onmessage: (event: MessageEvent<Order>) => void; postMessage(message: Made, move: Transferable[]): void };

/** Toca a peça fora da tela: são milhões de contas, e a tela não pode parar por elas. */
scope.onmessage = ({ data: { id, voice, heard, song, rate } }) => {
  const made = perform(voice, heard, song, rate);
  const stems = PLAYERS.map((player) => made[player]!);
  scope.postMessage({ id, stems }, [...new Set(stems.flatMap((stem) => stem.map(({ buffer }) => buffer)))]);
};
