/** Um arquivo WAV de 16 bits, com os canais intercalados. */
export function wavOf(channels: Float32Array[], rate: number) {
  const frames = channels[0].length;
  const block = channels.length * 2;
  const view = new DataView(new ArrayBuffer(44 + frames * block));
  const word = (at: number, text: string) => [...text].forEach((letter, index) => view.setUint8(at + index, letter.charCodeAt(0)));
  word(0, "RIFF");
  view.setUint32(4, 36 + frames * block, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * block, true);
  view.setUint16(32, block, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, frames * block, true);
  for (let frame = 0, at = 44; frame < frames; frame++) for (const channel of channels) {
    view.setInt16(at, Math.round(Math.max(-1, Math.min(1, channel[frame])) * 32767), true);
    at += 2;
  }
  return view.buffer;
}
