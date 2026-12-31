/**
 * "Na gruta do rei da montanha", de Grieg (1875, em domínio público), em
 * colcheias. Foi escrita para isto: a mesma frase volta cada vez mais rápida e
 * mais forte. `null` prolonga a nota anterior.
 */
type Line = readonly (number | null)[];

const HOME: Line = [47, 49, 50, 52, 54, 50, 54, null, 53, 49, 53, null, 52, 48, 52, null, 47, 49, 50, 52, 54, 50, 54, 59, 57, 54, 50, 54, 57, null, null, null];
const AWAY: Line = [54, 56, 58, 59, 61, 58, 61, null, 62, 58, 62, null, 61, 58, 61, null, 54, 56, 58, 59, 61, 58, 61, null, 62, 58, 62, null, 61, null, null, null];
const FORM = [HOME, HOME, AWAY, AWAY, HOME, HOME] as const;

export const BAR = 8;
/** Uma volta inteira, em colcheias. */
export const ROUND = FORM.length * HOME.length;

export type Note = { /** Em semitons, no sistema MIDI. */ pitch: number; /** Em colcheias. */ length: number };

export function melodyAt(step: number): Note | null {
  const at = step % ROUND;
  const line = FORM[Math.floor(at / HOME.length)];
  const place = at % HOME.length;
  const pitch = line[place];
  if (pitch === null) return null;
  let length = 1;
  while (place + length < line.length && line[place + length] === null) length++;
  return { pitch, length };
}

/** O acompanhamento: a tônica no tempo forte e a quinta no contratempo. */
export function bassAt(step: number) {
  const at = step % ROUND;
  const root = FORM[Math.floor(at / HOME.length)] === HOME ? 35 : 42;
  return at % 4 === 0 ? root : at % 4 === 2 ? root + 7 - 12 * Number(root > 40) : null;
}

/** A cada volta a melodia sobe uma oitava, até a terceira. */
export const liftAt = (step: number) => Math.min(2, Math.floor(step / ROUND)) * 12;

/** De dó a si, a letra em que cada altura se escreve aqui: tudo em sustenido, e o fá natural como mi sustenido. */
const LETTERS = [0, 0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6];
const middle = 4 * 7 + LETTERS[6];

/** Quantas posições a nota fica acima da linha do meio da pauta, que aqui é o fá sustenido. */
export const placeOn = (pitch: number) => Math.floor(pitch / 12) * 7 + LETTERS[pitch % 12] - middle;

/** Em que posição da pauta terminam as hastes de um grupo de quatro colcheias, que andam ligadas. `up` diz para que lado elas vão. */
export function beamAt(step: number) {
  const first = Math.floor(step / 4) * 4;
  const places = [0, 1, 2, 3].flatMap((at) => {
    const note = melodyAt(first + at);
    return note ? [placeOn(note.pitch)] : [];
  });
  const up = places.reduce((sum, place) => sum + place, 0) <= 0;
  return { up, place: up ? Math.max(...places) + 6 : Math.min(...places) - 6 };
}
