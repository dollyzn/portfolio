import type { GunId, SkinId } from "./progress";

type Shot = { volume: number; seconds: number; bright: number; thump: number };
const SHOTS: Record<GunId, Shot> = {
  pistol: { volume: 0.28, seconds: 0.16, bright: 5200, thump: 150 },
  smg: { volume: 0.15, seconds: 0.08, bright: 6800, thump: 190 },
  rifle: { volume: 0.26, seconds: 0.15, bright: 4600, thump: 125 },
  sniper: { volume: 0.42, seconds: 0.6, bright: 3400, thump: 85 },
};

type Kit = {
  tone(...note: [type: OscillatorType, from: number, to: number, volume: number, seconds: number, wait?: number]): void;
  noise(...hiss: [kind: BiquadFilterType, from: number, to: number, volume: number, seconds: number, fade?: number]): void;
};
const notes = ({ tone }: Kit, type: OscillatorType, list: readonly number[], volume: number, seconds: number, gap: number) => list.forEach((note, at) => tone(type, note, note, volume, seconds, at * gap));
const MARKS: Partial<Record<SkinId, (kit: Kit) => void>> = {
  eletrico({ tone, noise }) {
    noise("highpass", 4200, 8000, 0.2, 0.14, 2);
    tone("sawtooth", 1700, 160, 0.05, 0.12);
  },
  precisao: (kit) => notes(kit, "sine", [2400, 3200], 0.05, 0.07, 0.06),
  mar({ tone }) {
    tone("sine", 360, 900, 0.12, 0.1);
    tone("sine", 520, 1350, 0.09, 0.1, 0.08);
    tone("sine", 700, 1700, 0.06, 0.09, 0.17);
  },
  neon({ tone }) {
    tone("sawtooth", 220, 880, 0.035, 0.22);
    tone("square", 331, 1320, 0.02, 0.22);
  },
  camuflagem: ({ noise }) => noise("bandpass", 3200, 900, 0.5, 0.26, 1.5),
  pastel: ({ noise }) => {
    noise("highpass", 1800, 3600, 0.3, 0.09, 1.5);
    noise("bandpass", 900, 2600, 0.4, 0.2, 3);
  },
  dragao: ({ noise }) => noise("lowpass", 1500, 260, 0.6, 0.5, 1.6),
  terminal: (kit) => notes(kit, "square", [1200, 1600, 900], 0.025, 0.04, 0.05),
  diamante: (kit) => notes(kit, "sine", [2093, 3136, 4186], 0.05, 0.3, 0.05),
  abissal({ tone }) {
    tone("sine", 260, 150, 0.16, 0.4);
    tone("sine", 880, 1180, 0.03, 0.5, 0.06);
  },
  ovni({ tone }) {
    tone("sine", 420, 1700, 0.07, 0.3);
    tone("triangle", 428, 1740, 0.03, 0.3);
  },
  ouro: (kit) => notes(kit, "sine", [2637, 3520], 0.07, 0.32, 0.07),
  desarme({ tone, noise }) {
    noise("highpass", 3000, 6000, 0.25, 0.05, 2);
    tone("square", 1900, 1900, 0.03, 0.06, 0.07);
  },
  horizonte: ({ noise }) => noise("lowpass", 800, 110, 0.7, 0.35, 2.4),
  pipo: (kit) => notes(kit, "square", [587, 784, 988], 0.03, 0.08, 0.07),
  natal: (kit) => notes(kit, "sine", [2349, 2794, 3520], 0.045, 0.4, 0.07),
  organismo({ tone, noise }) {
    noise("highpass", 5200, 2600, 0.28, 0.5, 1.4);
    tone("sawtooth", 1500, 420, 0.025, 0.24);
  },
  reveillon({ tone, noise }) {
    noise("lowpass", 3000, 260, 0.4, 0.4, 2.6);
    tone("sine", 140, 50, 0.2, 0.25);
  },
};

export type Sound = ReturnType<typeof createSound>;

/** Uma saída de som com volume próprio. Muito som junto não estoura: o compressor segura os picos. */
function createOutput(latencyHint: AudioContextLatencyCategory, volume: number) {
  const context = new AudioContext({ latencyHint });
  const limit = context.createDynamicsCompressor();
  limit.connect(context.destination);
  const gain = context.createGain();
  gain.gain.value = volume;
  gain.connect(limit);
  return { context, gain };
}
type Output = ReturnType<typeof createOutput>;

/** Todos os sons são sintetizados na hora. O contexto só nasce depois do primeiro clique, como o navegador exige. */
export function createSound() {
  let enabled = true;
  /** O tiro tem que sair na hora. */
  let effects: Output | undefined;
  /** A música pode esperar um pouco: com mais folga, ela não chia quando o celular está ocupado com o 3D. */
  let music: Output | undefined;
  /** Para onde vai o som que está sendo montado: o meio, ou um dos lados. */
  let out: AudioNode;
  /** Volumes de 0 a 1. A música parte de mais baixo, para o tiro aparecer. */
  const volume = { effects: 1, music: 1 };
  const QUIET = 0.55;
  const level = () => {
    effects?.gain.gain.setTargetAtTime(volume.effects, effects.context.currentTime, 0.03);
    music?.gain.gain.setTargetAtTime(volume.music * QUIET, music.context.currentTime, 0.03);
  };

  const awake = (output: Output) => {
    if (output.context.state === "suspended" && !document.hidden) void output.context.resume();
    return output;
  };
  const ready = () => (enabled ? awake((effects ??= createOutput("interactive", volume.effects))).context : null);
  const mix = () => {
    const { context, gain } = awake((music ??= createOutput("playback", volume.music * QUIET)));
    return { audio: context, music: gain };
  };
  // Trocou de aba: silêncio.
  const onHide = () => {
    for (const output of [effects, music]) void (document.hidden ? output?.context.suspend() : output?.context.resume());
  };
  document.addEventListener("visibilitychange", onHide);
  const envelope = (audio: AudioContext, volume: number, seconds: number, at: number) => {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    gain.connect(out);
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
    source.connect(filter).connect(gain).connect(out);
    source.start(now);
  };
  const play = (make: (audio: AudioContext) => void, side = 0) => {
    const audio = ready();
    if (!audio || !effects) return;
    out = effects.gain;
    if (side) {
      const pan = audio.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, side));
      pan.connect(effects.gain);
      out = pan;
    }
    make(audio);
  };

  return {
    /** A saída da música. Chame só depois de um clique. */
    mix,
    setVolume(shots: number, songs: number) {
      Object.assign(volume, { effects: shots, music: songs });
      level();
    },
    /** Quanto a música demora a mais que os efeitos para sair na caixa, em segundos. */
    lag() {
      const late = (output?: Output) => output?.context.outputLatency || output?.context.baseLatency || 0;
      return Math.min(0.3, Math.max(0, late(music) - late(effects)));
    },
    /** No iPhone, a saída criada fora de um toque nasce muda: chame dentro de um. */
    wake() {
      for (const output of [effects, music]) if (output) awake(output);
    },
    /** Clique de menu. */
    tick: () => play((audio) => tone(audio, "triangle", 1500, 900, 0.05, 0.06)),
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
    /** A faca saindo da bainha. */
    unsheathe: () =>
      play((audio) => {
        noise(audio, "highpass", 3800, 9000, 0.22, 0.22, 1.6);
        tone(audio, "sine", 3100, 4300, 0.035, 0.45, 0.05);
        tone(audio, "sine", 4650, 5900, 0.018, 0.4, 0.06);
      }),
    slash: () => play((audio) => noise(audio, "bandpass", 700, 2800, 0.7, 0.2, 1.4)),
    /** O timbre de cada skin, por baixo do aviso de acerto. */
    mark: (skin: SkinId) => {
      const make = MARKS[skin];
      if (make) play((audio) => make({ tone: (...note) => tone(audio, ...note), noise: (...hiss) => noise(audio, ...hiss) }));
    },
    dig: () => play((audio) => noise(audio, "bandpass", 700, 240, 0.6, 0.12, 2)),
    crumble: () => play((audio) => noise(audio, "lowpass", 1800, 200, 0.5, 0.35, 2)),
    hiss: () => play((audio) => noise(audio, "highpass", 3200, 6500, 0.16, 1.4, 0.4)),
    boom: (side = 0) =>
      play((audio) => {
        noise(audio, "lowpass", 900, 60, 0.7, 0.9, 2.5);
        tone(audio, "sine", 90, 28, 0.5, 0.7);
      }, side * 0.6),
    growl: () =>
      play((audio) => {
        tone(audio, "sawtooth", 74, 34, 0.09, 2.6);
        tone(audio, "sine", 52, 30, 0.35, 2.8);
        tone(audio, "triangle", 210, 90, 0.05, 1.6, 0.5);
      }),
    cluck: (side = 0) =>
      play((audio) => {
        tone(audio, "sawtooth", 620, 940, 0.07, 0.07);
        tone(audio, "sawtooth", 880, 420, 0.09, 0.2, 0.09);
      }, side),
    /** O apito da bomba. */
    beep: (side: number, sharp: boolean) => play((audio) => tone(audio, "square", sharp ? 2350 : 1900, sharp ? 2350 : 1900, 0.035, 0.07), side),
    defused: () => play((audio) => [784, 1175].forEach((note, at) => tone(audio, "square", note, note, 0.05, 0.16, at * 0.12))),
    pop: (side: number) => play((audio) => noise(audio, "bandpass", 1500, 500, 0.7, 0.18, 4), side),
    /** Um alvo nasceu daquele lado. */
    spawn: (side: number) => play((audio) => tone(audio, "sine", 520, 780, 0.035, 0.09), side),
    /** Campainha de balcão. */
    order: (side = 0) => play((audio) => [2093, 2637].forEach((note, at) => tone(audio, "sine", note, note, 0.14, 0.9, at * 0.12)), side),
    /** Balcão vazio. */
    dry: (side = 0) => play((audio) => tone(audio, "triangle", 240, 170, 0.1, 0.12), side),
    /** A voz do Pipo, uma nota por sílaba. */
    chirp: (side: number, notes: readonly number[]) => play((audio) => notes.forEach((note, at) => tone(audio, "square", note, note * 1.08, 0.035, 0.1, at * 0.1)), side),
    warble: (side = 0) => play((audio) => [0, 0.16, 0.32, 0.48, 0.64].forEach((wait, at) => tone(audio, "sine", at % 2 ? 520 : 980, at % 2 ? 980 : 520, 0.08, 0.18, wait)), side),
    siren: () =>
      play((audio) => {
        for (let turn = 0; turn < 4; turn++) {
          tone(audio, "triangle", 620, 1180, 0.05, 0.36, turn * 0.7);
          tone(audio, "triangle", 1180, 620, 0.05, 0.36, turn * 0.7 + 0.35);
        }
      }),
    /** Cápsula batendo no chão. */
    shell: () => play((audio) => tone(audio, "sine", 3400 + Math.random() * 1200, 2900, 0.018, 0.09)),
    rocket: () =>
      play((audio) => {
        tone(audio, "sine", 420, 1700, 0.05, 1);
        setTimeout(() => effects?.context === audio && play(() => noise(audio, "lowpass", 2600, 200, 0.35, 0.7, 3)), 1050);
      }),
    /** O telefone de emergência: cada luz, um apito mais alto. */
    dial: (side: number, lamp: number) => play((audio) => tone(audio, "square", 520 * 1.26 ** lamp, 520 * 1.26 ** lamp, 0.04, 0.32), side),
    /** O rastreador de movimento. `near` vai de 0 a 1. */
    blip: (side: number, near: number) =>
      play((audio) => {
        noise(audio, "bandpass", 420, 300, 0.12, 0.05, 2);
        tone(audio, "sine", 880 + near * 720, 860 + near * 700, 0.05 + near * 0.04, 0.12, 0.05);
      }, side),
    /** A tampa da ventilação. */
    clang: (side: number) =>
      play((audio) => {
        noise(audio, "bandpass", 900, 240, 0.7, 0.5, 2.2);
        tone(audio, "triangle", 196, 180, 0.12, 0.7);
        tone(audio, "sine", 523, 498, 0.05, 0.9);
      }, side),
    screech: (side: number) =>
      play((audio) => {
        tone(audio, "sawtooth", 520, 2100, 0.07, 0.42);
        tone(audio, "sawtooth", 557, 2230, 0.06, 0.42);
        tone(audio, "sawtooth", 2100, 380, 0.06, 0.7, 0.3);
        noise(audio, "bandpass", 1700, 3400, 0.5, 1, 1.4);
        tone(audio, "sine", 70, 30, 0.4, 1.1);
      }, side * 0.6),
    /** Caixinha de música, para a ilha do GitHub: a altura é a de um teclado MIDI. */
    note: (pitch: number, loud: number, side = 0, wait = 0, ring = 1.1) =>
      play((audio) => {
        const hertz = 440 * 2 ** ((pitch - 69) / 12);
        tone(audio, "sine", hertz, hertz, loud, ring, wait);
        tone(audio, "triangle", hertz * 2, hertz * 2, loud * 0.15, 0.35, wait);
      }, side),
    /** Um punhado de blocos assentando, bem de leve. */
    settle: (side = 0) => play((audio) => noise(audio, "lowpass", 760, 170, 0.16, 0.1, 3), side),
    /** Achou um segredo. */
    secret: () => play((audio) => [523, 659, 784, 1047].forEach((note, at) => tone(audio, "triangle", note, note, 0.12, 0.3, at * 0.09))),
    dispose() {
      document.removeEventListener("visibilitychange", onHide);
      for (const output of [effects, music]) void output?.context.close();
    },
  };
}
