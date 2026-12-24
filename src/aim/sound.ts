/** Tiro e acerto sintetizados na hora. O contexto só nasce depois do primeiro clique, como o navegador exige. */
export function createSound() {
  let enabled = true;
  let context: AudioContext | undefined;

  const envelope = (audio: AudioContext, volume: number, seconds: number) => {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(volume, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + seconds);
    gain.connect(audio.destination);
    return gain;
  };
  const tone = (audio: AudioContext, type: OscillatorType, from: number, to: number, volume: number, seconds: number) => {
    const now = audio.currentTime;
    const oscillator = audio.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds * 0.8);
    oscillator.connect(envelope(audio, volume, seconds));
    oscillator.start(now);
    oscillator.stop(now + seconds);
  };

  return {
    setEnabled(value: boolean) {
      enabled = value;
    },
    shot() {
      if (!enabled) return;
      const audio = (context ??= new AudioContext());
      if (audio.state === "suspended") void audio.resume();
      const now = audio.currentTime;
      const length = Math.floor(audio.sampleRate * 0.16);
      const buffer = audio.createBuffer(1, length, audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let at = 0; at < length; at++) samples[at] = (Math.random() * 2 - 1) * (1 - at / length) ** 5;
      const noise = audio.createBufferSource();
      noise.buffer = buffer;
      const filter = audio.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(5200, now);
      filter.frequency.exponentialRampToValueAtTime(500, now + 0.14);
      noise.connect(filter).connect(envelope(audio, 0.28, 0.2));
      noise.start(now);
      tone(audio, "sine", 150, 45, 0.3, 0.13);
    },
    hit() {
      if (enabled && context) tone(context, "triangle", 1250, 1900, 0.13, 0.13);
    },
    dispose() {
      void context?.close();
    },
  };
}
