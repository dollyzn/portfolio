import { BONE, DIM, GOLD, type Pen } from "../xray";
import { CALL, GROUP, NOTES } from "./song";

export type Score = { notes: readonly number[]; /** Quantas já soaram. */ done: number; /** Quantas são da mensagem, sem o chamado e o conserto. */ body: number };

/** O canto como partitura: o chamado, a mensagem e a sobra que conserta os erros. */
export function plateOf(pen: Pen, score: Score | null, levels: readonly number[], say: { call: string; body: string; spare: string; note: string; idle: string }) {
  const { width, foot } = pen;
  const box = { x: Math.max(24, width * 0.1), y: 150, width: width - Math.max(48, width * 0.2), height: Math.max(120, Math.min(280, foot - 220)) };
  const rowOf = (note: number) => box.y + box.height - ((note + 0.5) / NOTES) * box.height;
  // O quanto cada nota soa agora, na beirada.
  levels.forEach((level, note) => pen.line([{ x: box.x - 4, y: rowOf(note) }, { x: box.x - 4 - Math.min(18, 2 + level * 16), y: rowOf(note) }], level > 0.25 ? GOLD : DIM, 2));
  if (!score) return pen.tag(say.idle, box.x + 8, box.y + 12);
  const { notes, done, body } = score;
  const xOf = (at: number) => box.x + 10 + ((at + Math.floor(at / GROUP) * 0.6) / (notes.length + Math.floor(notes.length / GROUP) * 0.6)) * (box.width - 20);
  const wide = Math.max(3, (box.width / notes.length) * 0.6);
  notes.forEach((note, at) => {
    const colour = at >= done ? DIM : at < CALL.length ? GOLD : at < CALL.length + body ? BONE : "#9affc0";
    pen.line([{ x: xOf(at) - wide / 2, y: rowOf(note) }, { x: xOf(at) + wide / 2, y: rowOf(note) }], colour, at === done - 1 ? 6 : 3);
  });
  const low = box.y + box.height + 16;
  pen.tag(say.call, xOf(0), box.y - 14, GOLD);
  pen.tag(say.body, xOf(CALL.length), low, BONE);
  pen.tag(say.spare, xOf(CALL.length + body), box.y - 14, "#9affc0");
  pen.tag(say.note, box.x + box.width - 10, low + 26, BONE, "right");
}
