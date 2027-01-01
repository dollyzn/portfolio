import type { Out } from "./speaker";

/** A sala: um eco longo feito de chiado que se apaga, mais escuro no fim. É a peça mais cara que sobrou ao vivo: em celular ela encurta. */
export function hall({ audio, out }: Out, seconds: number, level = 0.55) {
  const long = Math.floor(audio.sampleRate * seconds);
  const echo = audio.createBuffer(2, long, audio.sampleRate);
  for (let side = 0; side < 2; side++) {
    const data = echo.getChannelData(side);
    let soft = 0;
    for (let at = 0; at < long; at++) {
      const part = at / long;
      soft += (Math.random() * 2 - 1 - soft) * (0.55 - part * 0.42);
      data[at] = soft * (1 - part) ** 2.6 * (at < 400 ? at / 400 : 1);
    }
  }
  const room = audio.createConvolver();
  room.buffer = echo;
  const wet = audio.createGain();
  wet.gain.value = level;
  room.connect(wet).connect(out);
  return { room, wet };
}
