/**
 * Um tapete de acordes feito de um trecho só, tocado uma vez por nota. Cada acorde
 * novo entra enquanto o anterior sai, sem emenda.
 */
export function createCarpet(audio: AudioContext, buffer: AudioBuffer, to: AudioNode, base = 60) {
  let voices: GainNode[] = [];
  const hush = (at: number, slow = 0.14) => {
    for (const gain of voices) gain.gain.setTargetAtTime(0, at, slow);
    voices = [];
  };
  return {
    hush,
    lay(at: number, notes: readonly number[], loud: number, seconds: number, rise = 0.18) {
      hush(at);
      for (const note of notes) {
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.playbackRate.value = 2 ** ((note - base) / 12);
        const gain = audio.createGain();
        gain.gain.setValueAtTime(0, at);
        gain.gain.setTargetAtTime(loud, at, rise);
        source.connect(gain).connect(to);
        source.onended = () => gain.disconnect();
        source.start(at, (note * 0.41) % (buffer.duration * 0.8));
        source.stop(at + seconds + 0.8);
        voices.push(gain);
      }
    },
  };
}
export type Carpet = ReturnType<typeof createCarpet>;
