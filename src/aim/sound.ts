import type { GunId } from "./progress";

type Shot = { volume: number; seconds: number; bright: number; thump: number };
const SHOTS: Record<GunId, Shot> = {
  pistol: { volume: 0.28, seconds: 0.16, bright: 5200, thump: 150 },
  smg: { volume: 0.15, seconds: 0.08, bright: 6800, thump: 190 },
  rifle: { volume: 0.26, seconds: 0.15, bright: 4600, thump: 125 },
  sniper: { volume: 0.42, seconds: 0.6, bright: 3400, thump: 85 },
};

export type Sound = ReturnType<typeof createSound>;

/** Todos os sons são sintetizados na hora. O contexto só nasce depois do primeiro clique, como o navegador exige. */
export function createSound() {
  let enabled = true;
  let context: AudioContext | undefined;

  const ready = () => {
    if (!enabled) return null;
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    return context;
  };
  const envelope = (audio: AudioContext, volume: number, seconds: number, at: number) => {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    gain.connect(audio.destination);
    return gain;
  };
  const tone = (audio: AudioContext, type: OscillatorType, from: number, to: number, volume: number, seconds: number, wait = 0) => {
    const at = audio.currentTime + wait;
    const oscillator = audio.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.8);
    oscillator.connect(envelope(audio, volume, seconds, at));
    oscillator.start(at);
    oscillator.stop(at + seconds);
  };
  /** Chiado filtrado. `fade` maior morre mais rápido. */
  const noise = (audio: AudioContext, kind: BiquadFilterType, from: number, to: number, volume: number, seconds: number, fade = 5) => {
    const now = audio.currentTime;
    const length = Math.floor(audio.sampleRate * seconds);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let at = 0; at < length; at++) samples[at] = (Math.random() * 2 - 1) * (1 - at / length) ** fade;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = kind;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + seconds * 0.9);
    const gain = audio.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start(now);
  };
  const play = (make: (audio: AudioContext) => void) => {
    const audio = ready();
    if (audio) make(audio);
  };

  return {
    setEnabled(value: boolean) {
      enabled = value;
    },
    shot: (gun: GunId) =>
      play((audio) => {
        const { volume, seconds, bright, thump } = SHOTS[gun];
        noise(audio, "lowpass", bright, 420, volume, seconds);
        tone(audio, "sine", thump, 42, volume, seconds * 0.8);
        if (gun === "sniper") {
          tone(audio, "square", 900, 700, 0.03, 0.05, 0.38);
          tone(audio, "square", 620, 480, 0.03, 0.05, 0.56);
        }
      }),
    /** Acertos em sequência sobem de tom. */
    hit: (streak = 0) => play((audio) => tone(audio, "triangle", 1250 * 1.06 ** Math.min(streak, 10), 1900 * 1.06 ** Math.min(streak, 10), 0.13, 0.13)),
    dig: () => play((audio) => noise(audio, "bandpass", 700, 240, 0.6, 0.12, 2)),
    crumble: () => play((audio) => noise(audio, "lowpass", 1800, 200, 0.5, 0.35, 2)),
    hiss: () => play((audio) => noise(audio, "highpass", 3200, 6500, 0.16, 1.4, 0.4)),
    boom: () =>
      play((audio) => {
        noise(audio, "lowpass", 900, 60, 0.7, 0.9, 2.5);
        tone(audio, "sine", 90, 28, 0.5, 0.7);
      }),
    growl: () =>
      play((audio) => {
        tone(audio, "sawtooth", 74, 34, 0.09, 2.6);
        tone(audio, "sine", 52, 30, 0.35, 2.8);
        tone(audio, "triangle", 210, 90, 0.05, 1.6, 0.5);
      }),
    /** Achou um segredo. */
    secret: () => play((audio) => [523, 659, 784, 1047].forEach((note, at) => tone(audio, "triangle", note, note, 0.12, 0.3, at * 0.09))),
    dispose() {
      void context?.close();
    },
  };
}
