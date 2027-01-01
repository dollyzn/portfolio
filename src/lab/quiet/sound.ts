import { createDesk } from "../audio/desk";
import { breeze, hissOf } from "../audio/speaker";
import { hertzOf } from "../pitch";
import type { BeastId, Here } from "./visit";

/** De quanto em quanto tempo cada um fala, em segundos. Combina com o que o desenho faz. */
const EVERY: Partial<Record<BeastId, { from: number; lap: number }>> = {
  frog: { from: 0.05, lap: 4 },
  kiskadee: { from: 1.6, lap: 7 },
  capybara: { from: 3, lap: 9 },
  caiman: { from: 2, lap: 11 },
  pups: { from: 1, lap: 6 },
  toucan: { from: 5, lap: 8 },
  anteater: { from: 2, lap: 5 },
};
/** Ao chegar, cada um soma uma batida de madeira: juntos, eles fazem um acorde. */
const ARRIVE: Record<BeastId, readonly number[]> = { butterflies: [69, 76], frog: [57, 64], kiskadee: [73, 76, 81], capybara: [52, 57, 64], heron: [66, 73], caiman: [45, 52], pups: [71, 73, 76], toucan: [69, 78], anteater: [50, 57, 66], fireflies: [76, 81, 85, 88], jaguar: [] };

/** A beira do rio para ouvir: água, grilos e a voz de cada bicho, tudo feito na hora. */
export function createBankside() {
  const desk = createDesk({ volume: 3.3, limitAt: -12, room: 2.6, wet: 0.5 });
  let bed: ReturnType<typeof lay> | null = null;
  const said = new Map<BeastId, number>();
  let chirp = 0;
  function lay() {
    const { audio, out, room } = desk.wake();
    const low = breeze({ audio, out }, "lowpass", 320, 0.5);
    const high = breeze({ audio, out }, "bandpass", 1500, 0.6);
    const beast = breeze({ audio, out }, "bandpass", 210, 1.4);
    low.gain.gain.setTargetAtTime(0.09, audio.currentTime, 1.5);
    high.gain.gain.setTargetAtTime(0.01, audio.currentTime, 1.5);
    return { audio, out, room, low, high, beast };
  }
  /** Um som com altura que escorrega, volume próprio e um lugar na tela. */
  const voice = (at: number, long: number, volume: number, pitch: readonly (readonly [number, number])[], { type = "sine" as OscillatorType, pan = 0, shake = 0, deep = 0.9, wet = 0.5 } = {}) => {
    if (!bed) return;
    const { audio, out, room } = bed;
    const wave = audio.createOscillator();
    wave.type = type;
    pitch.forEach(([part, hertz], index) => (index ? wave.frequency.exponentialRampToValueAtTime(hertz, at + part * long) : wave.frequency.setValueAtTime(hertz, at)));
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + Math.min(0.03, long * 0.2));
    gain.gain.setValueAtTime(volume, at + long * 0.6);
    gain.gain.linearRampToValueAtTime(0, at + long);
    const seat = audio.createStereoPanner();
    seat.pan.value = pan;
    const send = audio.createGain();
    send.gain.value = wet;
    wave.connect(gain).connect(seat).connect(out);
    seat.connect(send).connect(room);
    const parts: OscillatorNode[] = [wave];
    if (shake) {
      // O ronco: o volume tremendo muitas vezes por segundo.
      const tremble = audio.createOscillator();
      tremble.type = "sawtooth";
      tremble.frequency.value = shake;
      const depth = audio.createGain();
      depth.gain.value = volume * deep * 0.5;
      tremble.connect(depth).connect(gain.gain);
      parts.push(tremble);
    }
    for (const one of parts) {
      one.start(at);
      one.stop(at + long + 0.02);
    }
    wave.onended = () => (seat.disconnect(), send.disconnect());
  };
  /** Um sopro curto: asa, água, fungada. */
  const puff = (at: number, long: number, volume: number, from: number, to: number, { q = 1, pan = 0 } = {}) => {
    if (!bed) return;
    const { audio, out, room } = bed;
    const source = audio.createBufferSource();
    source.buffer = hissOf(audio);
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + long);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + long * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
    const seat = audio.createStereoPanner();
    seat.pan.value = pan;
    source.connect(filter).connect(gain).connect(seat).connect(out);
    seat.connect(room);
    source.start(at, Math.random());
    source.stop(at + long + 0.02);
    source.onended = () => seat.disconnect();
  };
  /** Madeira com um tubo embaixo, como um balafom. */
  const wood = (note: number, at: number, volume: number) => {
    const hertz = hertzOf(note);
    voice(at, 1.1, volume, [[0, hertz], [1, hertz]], { wet: 0.9 });
    voice(at, 0.12, volume * 0.4, [[0, hertz * 3.93], [1, hertz * 3.9]], { wet: 0.5 });
  };
  const SAY: Partial<Record<BeastId, (at: number) => void>> = {
    frog: (at) => voice(at, 0.62, 0.1, [[0, 330], [0.5, 440], [1, 392]], { type: "triangle", shake: 27, pan: -0.5 }),
    kiskadee(at) {
      // Bem. Te. Vi!
      voice(at, 0.2, 0.05, [[0, 2300], [0.4, 2750], [1, 2350]], { type: "triangle", pan: 0.1 });
      voice(at + 0.27, 0.12, 0.045, [[0, 2600], [1, 2900]], { type: "triangle", pan: 0.1 });
      voice(at + 0.44, 0.34, 0.055, [[0, 2900], [0.3, 3500], [1, 2200]], { type: "triangle", pan: 0.1 });
    },
    capybara(at) {
      for (let beat = 0; beat < 5; beat++) voice(at + beat * 0.13, 0.08, 0.05, [[0, 880 + beat * 20], [1, 660]], { pan: 0.35 });
    },
    caiman(at) {
      for (let beat = 0; beat < 4; beat++) voice(at + beat * 0.17 + luckOf() * 0.06, 0.1, 0.07, [[0, 190], [1, 520 + beat * 60]], { pan: -0.1 });
    },
    pups(at) {
      for (let beat = 0; beat < 3; beat++) voice(at + beat * 0.24 + luckOf() * 0.08, 0.13, 0.035, [[0, 1500 + beat * 130], [0.5, 2100 + beat * 130], [1, 1700]], { pan: 0.1 + beat * 0.15 });
    },
    toucan(at) {
      for (let beat = 0; beat < 3; beat++) voice(at + beat * 0.42, 0.3, 0.045, [[0, 760], [1, 620]], { type: "sawtooth", shake: 34, pan: 0.55 });
    },
    anteater(at) {
      for (let beat = 0; beat < 3; beat++) puff(at + beat * 0.22, 0.17, 0.09, 700, 1500, { q: 2.5, pan: -0.5 });
    },
  };
  const luckOf = Math.random;
  return {
    wake: () => void (bed ??= lay()),
    get on() {
      return !!bed;
    },
    /** Chegou alguém. */
    arrive(id: BeastId) {
      if (!bed) return;
      const now = bed.audio.currentTime + 0.03;
      ARRIVE[id].forEach((note, at) => wood(note, now + at * 0.17, note > 80 ? 0.045 : 0.085));
      if (id === "capybara" || id === "heron") puff(now, 0.9, 0.1, 500, 1400, { pan: id === "heron" ? -0.6 : 0.6 });
      if (id === "kiskadee" || id === "toucan") for (let beat = 0; beat < 6; beat++) puff(now + beat * 0.11, 0.09, 0.07, 900, 500, { pan: 0.5 });
      if (id !== "jaguar") return;
      // Ela chega sem barulho. Depois o ronco grave, em cinco fôlegos.
      for (let beat = 0; beat < 5; beat++) {
        const at = now + 5.4 + beat * 0.62;
        puff(at, 0.42, 0.34 - Math.abs(beat - 2) * 0.05, 190, 120, { q: 3 });
        voice(at, 0.4, 0.16, [[0, 98], [0.3, 116], [1, 74]], { type: "sawtooth", shake: 31, deep: 1, wet: 0.7 });
      }
    },
    /** A cada quadro: quem está aí e há quanto tempo ninguém se mexe. */
    feel(here: readonly Here[], patience: number) {
      if (!bed) return;
      const { audio, low, high, beast } = bed;
      const now = audio.currentTime;
      // Quando a onça chega, a margem inteira se cala.
      const hush = here.some(({ id, away }) => id === "jaguar" && !away);
      low.gain.gain.setTargetAtTime(hush ? 0.035 : 0.09, now, 0.8);
      high.gain.gain.setTargetAtTime(hush ? 0.003 : 0.01 + Math.sin(now * 0.3) * 0.004, now, 0.8);
      const lion = here.find(({ id }) => id === "jaguar");
      beast.gain.gain.setTargetAtTime(lion && !lion.away && lion.since > 9.5 ? 0.05 + Math.max(0, Math.sin(now * 1.5)) * 0.09 : 0, now, 0.25);
      if (now > chirp) {
        // Os grilos são os primeiros a confiar e os primeiros a parar.
        const trust = hush ? 0 : Math.min(1, Math.max(0, (patience - 3) / 14));
        chirp = now + (trust ? 0.52 : 0.2);
        if (trust) for (let beat = 0; beat < 3; beat++) voice(now + 0.02 + beat * 0.055, 0.04, 0.011 * trust, [[0, 4186], [1, 4150]], { pan: Math.sin(now * 0.2) * 0.6, wet: 0.2 });
      }
      for (const { id, since, away } of here) {
        const talk = EVERY[id];
        if (!talk || away || hush) continue;
        const turn = Math.floor((since - talk.from) / talk.lap);
        if (turn < 0 || said.get(id) === turn) continue;
        said.set(id, turn);
        SAY[id]?.(now + 0.02);
      }
    },
    /** O susto: asas para cima e corpos na água. */
    scare(gone: readonly BeastId[]) {
      said.clear();
      if (!bed || !gone.length) return;
      const now = bed.audio.currentTime + 0.01;
      const wings = gone.filter((id) => id === "kiskadee" || id === "toucan" || id === "heron").length;
      for (let beat = 0; beat < wings * 5; beat++) puff(now + beat * 0.055, 0.07, 0.13, 1300 - beat * 30, 600, { pan: 0.4 - beat * 0.08 });
      if (gone.includes("frog") || gone.includes("capybara") || gone.includes("caiman")) puff(now + 0.28, 0.6, 0.26, 420, 2100, { q: 0.7, pan: 0.2 });
      if (gone.includes("frog")) voice(now, 0.12, 0.09, [[0, 420], [1, 900]], { type: "triangle", pan: -0.5 });
      if (gone.includes("jaguar")) puff(now, 0.7, 0.3, 300, 90, { q: 1.4 });
      puff(now, 0.35, 0.09, 2400, 900);
    },
    stop: desk.stop,
  };
}
export type Bankside = ReturnType<typeof createBankside>;
