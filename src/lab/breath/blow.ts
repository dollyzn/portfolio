/**
 * Ouve um sopro. Soprar no microfone é um chiado forte e grave, sem nota: o som
 * se espalha pelas frequências. Voz e música têm picos separados, e ficam de fora.
 */
export type Sound = { /** Volume da onda, de 0 a 1. */ level: number; /** De 0, uma nota só, a 1, puro chiado. */ flat: number; /** Parte da força que está nos graves, de 0 a 1. */ low: number };

/** `wave` vai de -1 a 1; `bins` é a força de cada faixa, de 0 a 255; `hertz` é a largura da faixa. */
export function listen(wave: ArrayLike<number>, bins: ArrayLike<number>, hertz: number): Sound {
  let square = 0;
  for (let at = 0; at < wave.length; at++) square += wave[at] ** 2;
  const from = Math.max(1, Math.floor(60 / hertz));
  const to = Math.min(bins.length, Math.ceil(2400 / hertz));
  const split = Math.ceil(700 / hertz);
  let logs = 0;
  let sum = 0;
  let deep = 0;
  for (let at = from; at < to; at++) {
    // O analisador dá decibéis: de volta para força, o pico de uma nota aparece.
    const force = 10 ** ((bins[at] / 255) * 3.5);
    logs += Math.log(force);
    sum += force;
    if (at < split) deep += force;
  }
  const count = Math.max(1, to - from);
  return { level: Math.sqrt(square / Math.max(1, wave.length)), flat: sum ? Math.exp(logs / count) / (sum / count) : 0, low: sum ? deep / sum : 0 };
}

/** Volume a partir do qual pode ser sopro, e o de um sopro cheio. */
const SOFT = 0.035;
const FULL = 0.32;
/** Quão chiado precisa ser. Uma vogal cantada fica por volta de 0,1. */
const HISS = 0.24;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** A força do sopro, de 0 a 1. Sobe rápido e desce devagar, como o ar. */
export function createBreath() {
  let force = 0;
  /** O barulho do lugar, que se aprende sozinho. */
  let room = 0.01;
  return ({ level, flat }: Pick<Sound, "level" | "flat">, seconds: number) => {
    const threshold = Math.max(SOFT, room * 2.6);
    const blowing = level > threshold && flat > HISS;
    if (!blowing) room += (level - room) * Math.min(1, seconds * 0.6);
    const wanted = blowing ? clamp((level - threshold) / (FULL - threshold)) ** 0.7 : 0;
    force += (wanted - force) * Math.min(1, seconds * (wanted > force ? 14 : 4));
    return force < 0.004 ? 0 : force;
  };
}
