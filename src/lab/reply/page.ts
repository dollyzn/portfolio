import { createLoop, onSize } from "../loop";
import type { Said } from "./mind";

export type Inks = { page: string; you: string; him: string; faint: string; ivory: string; ebony: string };
type Mark = Said & { who: "you" | "him"; /** Em segundos, dentro da troca inteira. */ from: number };
type Row = { marks: Mark[]; /** Quanto tempo a troca ocupa na folha: cresce enquanto se toca. */ span: number; wide: number; place: number; size: number; clear: number; born: number };

/** Do grave ao agudo, quanto da folha a melodia ocupa. */
const LOW = 49;
const HIGH = 86;
const ROWS = 5;

/** O convite: uma conversa curta que se desenha sem som, para a ideia chegar antes da primeira nota. */
const INVITE: (Said & { who: "you" | "him" })[] = [
  { who: "you", note: 62, at: 0, long: 0.5, force: 0.5 },
  { who: "you", note: 65, at: 0.6, long: 0.3, force: 0.6 },
  { who: "you", note: 72, at: 1, long: 0.6, force: 0.5 },
  { who: "him", note: 74, at: 2, long: 0.3, force: 0.5 },
  { who: "him", note: 70, at: 2.4, long: 0.3, force: 0.4 },
  { who: "him", note: 77, at: 2.8, long: 0.9, force: 0.6 },
];
const INVITE_LAP = 6.5;

/** A altura de uma nota na folha, de 0 (embaixo) a 1. */
export const heightOf = (note: number) => (note - LOW) / (HIGH - LOW);

/** Uma folha onde a conversa vira uma linha só: você começa, ele continua, em outra cor. */
export function mountPage(host: HTMLElement, { inks, still, look }: { inks: Inks; still: boolean; look(seconds: number): { time: number; who: "you" | "him" | null; thinking: boolean; hover: number | null } }) {
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const paint = canvas.getContext("2d")!;
  let [width, height, sharp] = [1, 1, 1];
  let colours = inks;
  let rows: Row[] = [];
  let clock = 0;
  let offset = 0;
  const unsize = onSize(host, (wide, high) => {
    [width, height] = [wide, high];
    sharp = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(wide * sharp);
    canvas.height = Math.round(high * sharp);
  });
  /** Em celular baixo, a folha sobe e encolhe para não entrar debaixo do título. */
  const short = () => width < 768 && height < 720;
  const middle = () => (short() ? 0.4 : width < 768 ? 0.43 : 0.5) * height;
  const band = () => Math.min(height * (short() ? 0.34 : width < 768 ? 0.38 : 0.52), 470);

  /** O teclado de pé, na beira da folha: a altura de cada tecla é a altura da nota. Ele mostra onde tocar sem dizer. */
  const keys = () => Math.min(104, Math.max(46, width * 0.085));
  const BLACK = [1, 3, 6, 8, 10];
  const drawKeys = (lit: Map<number, string>) => {
    const [wide, tall] = [keys(), band()];
    const each = tall / (HIGH - LOW);
    const at = (note: number) => middle() - (heightOf(note) - 0.5) * tall;
    const black = (note: number) => BLACK.includes(note % 12);
    paint.globalAlpha = 1;
    paint.fillStyle = colours.ivory;
    paint.beginPath();
    paint.roundRect(-12, at(HIGH) - each * 0.5, wide + 12, tall + each, 10);
    paint.fill();
    paint.save();
    paint.clip();
    for (let note = LOW; note <= HIGH; note++) {
      const y = at(note);
      if (black(note)) continue;
      const [top, foot] = [y - each * (black(note + 1) ? 1 : 0.5), y + each * (black(note - 1) ? 1 : 0.5)];
      const colour = lit.get(note);
      if (colour) {
        paint.fillStyle = colour;
        paint.fillRect(0, top, wide, foot - top);
      }
      paint.fillStyle = colours.faint;
      paint.fillRect(0, foot - 0.75, wide, 1.5);
    }
    for (let note = LOW; note <= HIGH; note++) {
      if (!black(note)) continue;
      paint.fillStyle = lit.get(note) ?? colours.ebony;
      paint.beginPath();
      paint.roundRect(-6, at(note) - each * 0.48, wide * 0.6 + 6, each * 0.96, 3);
      paint.fill();
    }
    paint.restore();
  };
  /** As teclas que soam neste instante de uma linha, na cor de quem toca. */
  const sounding = (marks: readonly Mark[], now: number) => marks.filter(({ from, long }) => now >= from && now < from + Math.max(0.18, long)).map(({ note, who }) => [note, who === "you" ? colours.you : colours.him] as const);

  const drawRow = (to: CanvasRenderingContext2D, row: Row, x0: number, y0: number, wide: number, tall: number, scale: number, now: number | null) => {
    const { marks, span } = row;
    if (!marks.length) return;
    const pace = wide / span;
    const spot = ({ from, note }: Pick<Mark, "from" | "note">) => ({ x: x0 + from * pace, y: y0 - (heightOf(note) - 0.5) * tall });
    // A linha pousa na nota enquanto ela soa e escorrega para a próxima.
    const melody = marks.filter((mark, at) => mark.who === "you" || mark.note > 55 || at === 0);
    to.lineCap = to.lineJoin = "round";
    for (let at = 0; at < melody.length; at++) {
      const mark = melody[at];
      const next = melody[at + 1];
      const here = spot(mark);
      const flat = Math.min(mark.long * 0.55, next ? (next.from - mark.from) * 0.45 : Math.max(0.05, now === null ? mark.long : Math.min(mark.long * 0.8, now - mark.from)));
      const rest = { x: here.x + Math.max(0, flat) * pace, y: here.y };
      to.strokeStyle = mark.who === "you" ? colours.you : colours.him;
      to.lineWidth = Math.max(1, (1.5 + mark.force * 4.5) * scale);
      to.beginPath();
      to.moveTo(here.x, here.y);
      to.lineTo(rest.x, rest.y);
      if (next) {
        const there = spot(next);
        const bend = (there.x - rest.x) * 0.5;
        to.bezierCurveTo(rest.x + bend, rest.y, there.x - bend, there.y, there.x, there.y);
      }
      to.stroke();
    }
    for (const mark of marks) {
      const { x, y } = spot(mark);
      const age = now === null ? 9 : Math.max(0, now - mark.from);
      const pop = still ? 1 : 1 + 0.7 * Math.exp(-age * 7);
      const radius = Math.max(1.6, (3 + mark.force * 8) * scale * pop);
      to.fillStyle = mark.who === "you" ? colours.you : colours.him;
      to.beginPath();
      to.arc(x, y, radius, 0, 7);
      to.fill();
      // Enquanto a nota soa, um anel se abre em volta dela.
      if (age > 1.4 || still) continue;
      to.strokeStyle = to.fillStyle;
      to.globalAlpha *= 0.5 * (1 - age / 1.4);
      to.lineWidth = 1.5;
      to.beginPath();
      to.arc(x, y, radius + age * 46 * scale, 0, 7);
      to.stroke();
      to.globalAlpha = row.clear;
    }
  };

  const loop = createLoop({
    step(seconds) {
      clock += seconds;
      const { time, who, thinking, hover } = look(seconds);
      const row = rows[0];
      const now = row ? offset + time : 0;
      paint.setTransform(sharp, 0, 0, sharp, 0, 0);
      paint.globalAlpha = 1;
      paint.fillStyle = colours.page;
      paint.fillRect(0, 0, width, height);
      const margin = keys() + Math.max(16, width * 0.03);
      const room = width - margin - Math.max(20, width * 0.05);
      const lit = new Map(row ? sounding(row.marks, now) : []);
      if (hover !== null) lit.set(hover, colours.you);
      if (row && who === "you") row.span = Math.max(row.span, now * 1.9 + 0.6, 4.5);
      const follow = still ? 1 : 1 - Math.exp(-seconds * 6);
      rows.forEach((one, at) => {
        one.wide += (one.span - one.wide) * follow;
        // As trocas antigas sobem, encolhem e clareiam.
        const place = at === 0 ? 0 : 0.66 + (at - 1) * 0.22;
        one.place += (place - one.place) * follow;
        one.size += ((at === 0 ? 1 : 0.26) - one.size) * follow;
        one.clear += ((at === 0 ? 1 : at > 1 && width < 768 ? 0 : 0.62 - at * 0.13) - one.clear) * follow;
        if (one.clear < 0.02) return;
        paint.globalAlpha = one.clear;
        const y = middle() - one.place * (middle() - 40);
        drawRow(paint, { ...one, span: one.wide }, margin, y, room, band() * one.size, 0.35 + one.size * 0.65, at === 0 ? now : null);
      });
      if (!row) {
        const lap = still ? 5 : clock % INVITE_LAP;
        const marks = INVITE.filter(({ at }) => at <= lap).map((mark) => ({ ...mark, from: mark.at }));
        const clear = 0.6 * Math.min(1, (INVITE_LAP - lap) / 1.2);
        paint.globalAlpha = clear;
        if (!still) for (const [note, colour] of sounding(marks, lap)) lit.set(note, colour);
        drawRow(paint, { marks, span: 4, wide: 4, place: 0, size: 1, clear, born: 0 }, margin, middle(), room, band(), 1, still ? null : lap);
      }
      drawKeys(lit);
      if (thinking && row) {
        // Ele pensa: um ponto respira onde a sua linha parou.
        const last = row.marks[row.marks.length - 1];
        const x = margin + ((last.from + Math.min(last.long, 1) + 0.35) * room) / row.wide;
        paint.fillStyle = colours.him;
        paint.beginPath();
        paint.arc(x, middle() - (heightOf(last.note) - 0.5) * band(), 5 + Math.sin(clock * 12) * 2, 0, 7);
        paint.fill();
      } else if (hover !== null) {
        const x = row && who === "you" ? margin + (now * room) / row.wide : margin;
        const y = middle() - (heightOf(hover) - 0.5) * band();
        paint.strokeStyle = colours.faint;
        paint.lineWidth = 1.5;
        paint.beginPath();
        paint.moveTo(margin, y);
        paint.lineTo(margin + room, y);
        paint.stroke();
        paint.fillStyle = colours.you;
        paint.beginPath();
        paint.arc(x, y, 5, 0, 7);
        paint.fill();
      }
    },
  });

  return {
    open(who: "you" | "him") {
      // A conversa segue na folha: a troca anterior sobe.
      rows = [{ marks: [], span: who === "you" ? 4.5 : 3, wide: who === "you" ? 4.5 : 3, place: 0, size: 1, clear: 1, born: clock }, ...rows].slice(0, ROWS);
      offset = 0;
    },
    /** A resposta começa onde a sua linha parou. */
    reply(notes: readonly Said[]) {
      const row = rows[0];
      if (!row) return;
      const last = row.marks[row.marks.length - 1];
      offset = last ? last.from + Math.min(1.2, last.long) + 0.35 : 0;
      const end = notes.reduce((most, { at, long }) => Math.max(most, at + long), 0);
      row.span = offset + end + 0.4;
    },
    note(who: "you" | "him", note: Said) {
      const row = rows[0];
      if (!row) return;
      // A mesma nota, e não uma cópia: a duração dela ainda vai crescer.
      const mark = Object.assign(Object.create(note) as Mark, { who, from: offset + note.at });
      row.marks.push(mark);
    },
    /** A nota que o dedo aponta nesta altura da tela, com fração. */
    pitchAt(y: number) {
      return LOW + ((middle() - (y - host.getBoundingClientRect().top)) / band() + 0.5) * (HIGH - LOW);
    },
    paint: (next: Inks) => void (colours = next),
    clear: () => void (rows = []),
    /** A conversa inteira em uma folha, para guardar. */
    picture() {
      const shown = rows.filter(({ marks }) => marks.length).reverse();
      if (!shown.length) return null;
      const sheet = document.createElement("canvas");
      [sheet.width, sheet.height] = [1600, 220 + shown.length * 330];
      const to = sheet.getContext("2d")!;
      to.fillStyle = colours.page;
      to.fillRect(0, 0, sheet.width, sheet.height);
      shown.forEach((row, at) => drawRow(to, { ...row, clear: 1 }, 130, 110 + 330 * at + 165, 1340, 270, 1.25, null));
      return sheet;
    },
    stop() {
      loop.stop();
      unsize();
      canvas.remove();
    },
  };
}
export type Page = ReturnType<typeof mountPage>;
