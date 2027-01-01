import { DIM, GOLD, type Pen } from "../xray";

/** Uma nota que a agenda já marcou: o que soa, quando, no relógio da placa, e com que força. */
export type Mark = { name: string; at: number; loud: number; high: number };
/** As linhas da partitura, de cima para baixo. Cada som mora em uma. */
export const LANES = ["lead", "chords", "bass", "claps", "hats", "kick", "rails"] as const;
type Lane = (typeof LANES)[number];
const HOME: Record<string, Lane> = { blade: "lead", bell: "lead", horn: "lead", bass: "bass", clap: "claps", crash: "claps", hat: "hats", open: "hats", shaker: "hats", kick: "kick", low: "rails", high: "rails" };
export const laneOf = (name: string): Lane => HOME[name] ?? "chords";
/** Quantos segundos já tocados continuam à vista. */
const PAST = 4.2;

type Look = { now: number; marks: readonly Mark[]; names: Record<Lane, string>; /** Os dizeres da linha do agora e do que vem. */ words: { now: string; next: string }; /** Os compassos: de quanto em quanto tempo, e onde caiu o último. */ bar: { long: number; from: number } | null };

/** As notas andam como a paisagem: nascem à direita, quando são marcadas, e soam ao cruzar a linha. */
export function drawScore({ c, width, foot, line, dot, tag, height }: Pen, { now, marks, names, words, bar }: Look) {
  const [top, low] = [height * 0.17, Math.min(foot - 26, height * 0.72)];
  const gap = (low - top) / (LANES.length - 1);
  const edge = Math.min(150, width * 0.24);
  const here = width - Math.max(96, width * 0.2);
  const pace = (here - edge * 0.5) / PAST;
  const at = (time: number) => here + (time - now) * pace;
  if (bar)
    for (let time = bar.from + bar.long; time > now - PAST; time -= bar.long) {
      const x = at(time);
      if (x < width) line([{ x, y: top - 12 }, { x, y: low + 12 }], "rgb(201 242 255 / 0.16)", 1);
    }
  LANES.forEach((lane, row) => line([{ x: 0, y: top + row * gap }, { x: width, y: top + row * gap }], "rgb(201 242 255 / 0.13)", 1));
  for (const mark of marks) {
    const x = at(mark.at);
    if (x < -20 || x > width + 20) continue;
    const y = top + LANES.indexOf(laneOf(mark.name)) * gap - mark.high * gap * 0.32;
    const passed = now - mark.at;
    const size = 2.4 + Math.min(1, mark.loud * 2.2) * 4.6;
    // Ainda não soou: só o contorno. Ao cruzar a linha, acende e depois esfria.
    if (passed < 0) {
      c.strokeStyle = c.shadowColor = GOLD;
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(x, y, size, 0, Math.PI * 2);
      c.stroke();
      continue;
    }
    const heat = Math.exp(-passed * 7);
    c.save();
    c.globalAlpha *= Math.max(0.16, 1 - passed / PAST);
    dot(x, y, size * (1 + heat * 1.3), heat > 0.2 ? GOLD : undefined);
    c.restore();
  }
  line([{ x: here, y: top - 26 }, { x: here, y: low + 18 }], GOLD, 1.5);
  tag(words.now, here, top - 38, GOLD, "center");
  if (width > 560) tag(words.next, width - 10, top - 38, DIM.replace("0.34", "0.8"), "right");
  LANES.forEach((lane, row) => tag(names[lane], 12, top + row * gap));
}
