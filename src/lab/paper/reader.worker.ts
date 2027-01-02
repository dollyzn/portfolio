import brain from "./brain.json";
import type { Spot } from "./flat.ts";
import { wireBrain, type Brain } from "./kind.ts";
import { lift, type Lifted } from "./lift.ts";
import { findSheet, type Picture, type Trouble } from "./sheet.ts";

export type Ask = { id: number; picture: Picture; job: "find" } | { id: number; picture: Picture; job: "lift"; corners: Spot[] | null; trust: boolean };
export type Answer = { id: number; seen: ReturnType<typeof findSheet> | Lifted | Trouble };

const scope = self as unknown as { onmessage: ((event: MessageEvent<Ask>) => void) | null; postMessage(answer: Answer, move: Transferable[]): void };
const think = wireBrain(brain as unknown as Brain);

// Toda a leitura da foto acontece aqui: fora da tela, que não trava, e dentro do aparelho.
scope.onmessage = ({ data: ask }) => {
  if (ask.job === "find") return scope.postMessage({ id: ask.id, seen: findSheet(ask.picture) }, []);
  const seen = lift(ask.picture, ask.corners, think, ask);
  scope.postMessage({ id: ask.id, seen }, typeof seen === "string" ? [] : [seen.sheet.data.buffer, ...seen.cuts.map(({ skin }) => skin.data.buffer)] as Transferable[]);
};
