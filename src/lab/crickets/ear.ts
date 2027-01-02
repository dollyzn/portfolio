import { CALL, decipher, lengthOf, NOTES, notesOf, ON, pitch, SIZES, startOf } from "./song.ts";

/** De quanto em quanto tempo o ouvido olha para o som, em segundos. */
const HOP = 0.005;
/** Quantos olhares cabem em uma nota. */
const WIDE = Math.round(ON / HOP);
const FADE = Float32Array.from({ length: WIDE }, (_, at) => Math.sin((Math.PI * (at + 0.5)) / WIDE));
/** Quanto do que já soava é descontado: é assim que o eco da sala some. */
const STALE = 1.15;
/** Quanto do chamado precisa aparecer para valer a pena escutar o resto. Conversa alta passa disto umas duas vezes por minuto. */
const ALERT = 0.24;
/** Um chamado tão claro que não entender o resto merece um pedido para repetir. */
const CLEAR = 0.46;
/** Olhares depois do primeiro sinal em que o chamado ainda pode se mostrar melhor. */
const SETTLE = 24;
const LONGEST = CALL.length + notesOf(SIZES[2]);
const DEEP = Math.ceil((lengthOf(LONGEST) + 1.5) / HOP);

export type Heard =
  /** Alguém começou a cantar. */
  | { kind: "call"; clear: boolean }
  /** A mensagem inteira, conferida. `again`: só deu para entender somando com a tentativa de antes. */
  | { kind: "said"; body: number[]; again: boolean }
  | { kind: "lost"; clear: boolean };

/** O ouvido de um grilo: recebe o som em pedaços de qualquer tamanho e conta o que entendeu. */
export function createEar(rate: number, tell: (heard: Heard) => void) {
  const block = Math.round(HOP * rate);
  const hop = block / rate;
  const turns = Float64Array.from({ length: NOTES }, (_, note) => (2 * Math.PI * pitch(note)) / rate);
  // Seno e cosseno andam por rotação, sem calcular nenhum a cada amostra.
  const [stepC, stepS] = [turns.map(Math.cos), turns.map(Math.sin)];
  const [nowC, nowS] = [new Float64Array(NOTES).fill(1), new Float64Array(NOTES)];
  const [sumC, sumS] = [new Float64Array(NOTES), new Float64Array(NOTES)];
  const parts = new Float32Array(WIDE * NOTES * 2);
  const power = new Float32Array(DEEP * NOTES);
  const floor = new Float32Array(NOTES).fill(1e-9);
  let [filled, looks, skip] = [0, 0, 0];
  let found: { at: number; score: number; tried: number; clear: boolean } | null = null;
  /** O último canto que não deu para entender: a repetição soma com ele. */
  let before: number[][] | null = null;
  const placeOf = (note: number) => Math.round(startOf(note) / hop);
  const span = placeOf(CALL.length - 1);
  const at = (look: number, note: number) => power[(look % DEEP) * NOTES + note];
  /** O que nasceu agora: a força da nota menos o que já soava logo antes. */
  const born = (look: number, note: number) => Math.max(0, at(look, note) - STALE * at(look - WIDE, note)) / floor[note];

  const hearCall = (from: number) => {
    let score = 0;
    for (let one = 0; one < CALL.length; one++) {
      const look = from + placeOf(one);
      let all = 1e-12;
      for (let note = 0; note < NOTES; note++) all += born(look, note);
      score += born(look, CALL[one]) / all;
    }
    return score / CALL.length;
  };
  const rowsOf = (from: number, count: number) => {
    const rows = Array.from({ length: count }, (_, one) => {
      const row = Array.from({ length: 16 }, (_, half) => born(from + placeOf(CALL.length + one), half * 2 + (one % 2)));
      const all = row.reduce((sum, value) => sum + value, 1e-12);
      return row.map((value) => value / all);
    });
    // A sala engole umas notas e engorda outras: cada uma é comparada com o que ela costuma soar.
    const usual = [0, 1].map((family) => {
      const mine = rows.filter((_, one) => one % 2 === family);
      return Array.from({ length: 16 }, (_, half) => mine.reduce((sum, row) => sum + row[half], 0) / mine.length);
    });
    return rows.map((row, one) => row.map((value, half) => value / (usual[one % 2][half] + 0.02)));
  };

  const read = (size: (typeof SIZES)[number]) => {
    const rows = rowsOf(found!.at, notesOf(size));
    const alone = decipher(rows, size);
    if (alone) return { body: alone, again: false };
    const body = before && decipher(rows.map((row, one) => row.map((value, half) => value + before![one][half])), size);
    return body && { body, again: true };
  };

  const look = () => {
    const now = looks++;
    for (let note = 0; note < NOTES; note++) {
      const slot = (now % WIDE) * NOTES + note;
      parts[slot * 2] = sumC[note];
      parts[slot * 2 + 1] = sumS[note];
      let [c, s] = [0, 0];
      for (let back = 0; back < WIDE; back++) {
        const from = ((now + 1 + back) % WIDE) * NOTES + note;
        c += parts[from * 2] * FADE[back];
        s += parts[from * 2 + 1] * FADE[back];
      }
      const value = c * c + s * s;
      power[(now % DEEP) * NOTES + note] = value;
      // O fundo de cada nota: desce rápido e sobe devagar.
      if (!found) floor[note] = Math.max(1e-9, floor[note] + (value - floor[note]) * (value < floor[note] ? 0.05 : 0.004));
    }
    sumC.fill(0);
    sumS.fill(0);
    const from = now - span;
    if (now < skip || from < WIDE) return;
    if (!found || from - found.at < SETTLE) {
      const score = hearCall(from);
      if (score > (found?.score ?? ALERT)) {
        const clear = score > CLEAR;
        if (!found || (clear && !found.clear)) tell({ kind: "call", clear });
        found = { at: from, score, tried: 0, clear };
      }
      if (!found || from - found.at < SETTLE) return;
    }
    // Um chiado parecido com o chamado não prende o ouvido: se um chamado claro chega depois, é ele que vale.
    if (!found.clear) {
      const score = hearCall(from);
      if (score > CLEAR) {
        tell({ kind: "call", clear: true });
        found = { at: from, score, tried: 0, clear: true };
        return;
      }
    }
    // O canto não diz o tamanho: a cada fim possível, tenta ler. A conferência decide.
    while (found.tried < SIZES.length) {
      const size = SIZES[found.tried];
      if (now <= found.at + placeOf(CALL.length + notesOf(size) - 1)) return;
      const said = read(size);
      found.tried++;
      if (!said) continue;
      before = found = null;
      skip = now + 20;
      return tell({ kind: "said", ...said });
    }
    const { clear } = found;
    before = clear ? rowsOf(found.at, LONGEST - CALL.length) : before;
    found = null;
    tell({ kind: "lost", clear });
  };

  return {
    feed(sound: Float32Array) {
      for (let n = 0; n < sound.length; n++) {
        const value = sound[n];
        for (let note = 0; note < NOTES; note++) {
          const [c, s] = [nowC[note], nowS[note]];
          sumC[note] += value * c;
          sumS[note] += value * s;
          nowC[note] = c * stepC[note] - s * stepS[note];
          nowS[note] = s * stepC[note] + c * stepS[note];
        }
        if (++filled < block) continue;
        filled = 0;
        for (let note = 0; note < NOTES; note++) {
          const long = 1 / Math.hypot(nowC[note], nowS[note]);
          nowC[note] *= long;
          nowS[note] *= long;
        }
        look();
      }
    },
    /** Esquece o som até aqui: o próprio canto não conta. */
    deafen() {
      found = null;
      skip = looks + WIDE + span;
    },
    /** Para o raio X: a força de cada nota acima do fundo, e quanto do canto já chegou. */
    peek() {
      const now = looks - 1;
      const long = found && placeOf(LONGEST - 1);
      return { notes: Array.from({ length: NOTES }, (_, note) => (now > WIDE ? at(now, note) / floor[note] : 0)), part: found && long ? Math.min(1, (now - found.at) / long) : null, score: found?.score ?? 0 };
    },
  };
}
export type Ear = ReturnType<typeof createEar>;
