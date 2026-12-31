import { createBank, type Recipe } from "../audio/bank";
import { createCarpet, type Carpet } from "../audio/carpet";
import { playClip, type Playing } from "../audio/clips";
import { bass, clap, crash, hat, kick, knock, pad, riser, shaker, vowel } from "../audio/club";
import type { Desk } from "../audio/desk";
import { stepSeconds } from "../audio/transport";
import { BPM, CHORDS, dropAfter, LOOP, notesAt, PARTY, rollAt, strikeNote, SWING, WAVE } from "./groove";
import type { Moves, Strike } from "./moves";

/** A nota em que cada som foi desenhado. */
const TONES: Record<string, number> = { wood: 65, drop: 72, log: 36, call: 69, hit: 65 };
const RECIPES: Record<string, Recipe> = {
  kick: kick({ from: 140, to: 48, long: 0.3, click: 0.1, drive: 1.3 }),
  shaker: shaker({ long: 0.075 }),
  rim: knock([[1480, 1, 0.014], [690, 0.7, 0.03], [3100, 0.25, 0.007]], { long: 0.14 }),
  clap: clap({ long: 0.2, tone: 950, seed: 23 }),
  open: hat({ long: 0.12, low: 6800, soft: 0.004 }),
  conga: knock([[262, 1, 0.09], [455, 0.4, 0.04], [720, 0.22, 0.018]], { drop: 0.14, noise: 0.2, long: 0.36 }),
  tumba: knock([[176, 1, 0.16], [318, 0.32, 0.06]], { drop: 0.22, noise: 0.12, long: 0.5 }),
  // Marimba: a barra de madeira canta a fundamental e quatro vezes ela.
  wood: knock([[349.23, 1, 0.3], [349.23 * 3.98, 0.32, 0.07], [349.23 * 9.2, 0.12, 0.02]], { noise: 0.1, long: 0.9 }),
  // O golpe da pessoa: a mesma madeira, com mais corpo e mais ataque, para se ouvir por cima.
  hit: knock([[349.23, 1, 0.36], [349.23 * 2, 0.4, 0.16], [349.23 * 3.98, 0.45, 0.09], [349.23 * 9.2, 0.25, 0.025]], { noise: 0.35, long: 1.1 }),
  drop: knock([[523.25, 1, 0.7], [523.25 * 2.76, 0.18, 0.22], [523.25 * 5.4, 0.1, 0.06]], { long: 2 }),
  log: (rate) => {
    // Baixo de tronco: o grave redondo com um golpe de tambor que escorrega para dentro da nota.
    const [low, skin] = [bass(36, { long: 0.62, bite: 0.12, drive: 1.9 })(rate) as Float32Array, knock([[130.8, 1, 0.1], [196, 0.5, 0.05]], { drop: 0.6, noise: 0.2, long: 0.3 })(rate) as Float32Array];
    return low.map((value, at) => (value + (skin[at] ?? 0) * 0.45) * 0.75 * Math.exp((-3 * at) / rate));
  },
  call: vowel(69, { long: 0.62, mouth: [[640, 1], [1190, 0.7], [2500, 0.3]], fall: 5 }),
  pad: pad([60], { seconds: 5, cut: 950, spread: 16, air: 0.14 }),
  crash: crash({ seconds: 3.2 }),
  boom: kick({ from: 90, to: 34, fall: 0.1, long: 1, click: 0, drive: 1.2 }),
  riser: riser({ seconds: 5, from: 300, to: 6500 }),
};
const LEVEL: Record<string, number> = { kick: 0.62, shaker: 0.3, rim: 0.3, clap: 0.36, open: 0.22, conga: 0.34, tumba: 0.42, wood: 0.44, hit: 0.75, drop: 0.5, log: 0.7, call: 0.34 };
/** Quem manda um pouco de si para a sala e para o eco. */
const WET: Record<string, readonly [room: number, echo: number]> = { drop: [0.8, 0.5], wood: [0.25, 0.12], hit: [0.4, 0.35], call: [0.6, 0.45], clap: [0.3, 0], rim: [0.25, 0.1], conga: [0.18, 0] };

export type Rise = { /** De 0 a 1. */ part: number; waiting: boolean };

/** A banda que obedece ao corpo: `moves` diz quantas camadas tocam e quando os braços sobem. */
export function createBand(desk: Desk, moves: Moves, { onDrop }: { onDrop(): void }) {
  let gone = false;
  let kit: Record<string, AudioBuffer> | null = null;
  let part = 0;
  const ready = createBank(RECIPES, { live: () => !gone, onPart: (value) => (part = value) }).then((bank) => void (kit = bank));
  let board: ReturnType<typeof wire> | null = null;
  let carpet: Carpet | null = null;
  let rise: { from: number; drop: number | null; sweep: Playing } | null = null;
  let party = -PARTY;
  let level = 0;
  let queue: Strike[] = [];

  function wire() {
    const { audio, out, room } = desk.wake();
    const gain = (value: number, ...to: AudioNode[]) => {
      const node = audio.createGain();
      node.gain.value = value;
      to.forEach((one) => node.connect(one));
      return node;
    };
    const master = gain(1, out);
    const thin = audio.createBiquadFilter();
    thin.type = "highpass";
    thin.frequency.value = 15;
    thin.Q.value = 0.8;
    thin.connect(master);
    const echo = audio.createDelay(1.5);
    echo.delayTime.value = stepSeconds(BPM) * 3;
    const tone = audio.createBiquadFilter();
    tone.type = "bandpass";
    tone.frequency.value = 1500;
    tone.Q.value = 0.4;
    const back = gain(0.42, echo);
    echo.connect(tone);
    tone.connect(back);
    tone.connect(gain(0.8, out, room));
    // O tambor grave abre espaço no tapete.
    const pump = gain(1, thin);
    const lanes = Object.fromEntries(
      Object.keys(LEVEL).map((sound) => {
        const [wet, rung] = WET[sound] ?? [0, 0];
        return [sound, gain(LEVEL[sound], thin, ...(wet ? [gain(wet, room)] : []), ...(rung ? [gain(rung, echo)] : []))];
      }),
    );
    return { audio, out, master, thin, pump, echo, lanes };
  }

  const onStep = (step: number, at: number) => {
    if (!board || !kit) return;
    const { audio, master, thin, pump, lanes, out } = board;
    const hit = (sound: string, loud: number, note?: number) => playClip(audio, kit![sound], lanes[sound], at, loud, note === undefined ? 1 : 2 ** ((note - TONES[sound]) / 12));
    const beat = step % 4 === 0;

    if (rise?.drop === step) {
      rise = null;
      party = step;
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(1, at);
      thin.frequency.setTargetAtTime(15, at, 0.01);
      playClip(audio, kit.crash, out, at, 0.34);
      playClip(audio, kit.boom, out, at, 0.5);
      setTimeout(() => !gone && onDrop(), Math.max(0, (at - audio.currentTime) * 1000));
    } else if (!rise && moves.raised && beat && step - party > 16) {
      rise = { from: step, drop: null, sweep: playClip(audio, kit.riser, out, at, 0.2) };
    } else if (rise && rise.drop === null && !moves.raised) {
      if (step - rise.from < WAVE) {
        // Um aceno: a música volta sem virada.
        rise.sweep.cut(0.2);
        rise = null;
        thin.frequency.setTargetAtTime(15, at, 0.05);
      } else {
        rise.drop = dropAfter(step);
        rise.sweep.cut(0.08);
        master.gain.setTargetAtTime(0.0001, at + 0.02, 0.02);
      }
    }
    const partying = step - party < PARTY;
    // As camadas entram no tempo; saem só no compasso.
    const wanted = partying ? 4 : moves.level;
    if ((wanted > level && beat) || (wanted < level && step % 16 === 0)) level = wanted;

    if (rise) {
      if (rise.drop !== null) return;
      const held = step - rise.from;
      const { every, part: full } = rollAt(held);
      thin.frequency.setTargetAtTime(30 * 16 ** full, at, 0.15);
      if (held % every === 0) {
        hit(held % (every * 2) ? "conga" : "tumba", 0.7 + full * 0.7).source.playbackRate.setValueAtTime(1 + full * 0.8, at);
        hit("hit", 0.2 + full * 0.35, [62, 65, 69, 72, 74, 77][Math.min(5, Math.floor(full * 6))]);
      }
      if (held % 8 === 4) hit("clap", 0.6 + full * 0.4);
    } else
      for (const { sound, loud, note } of notesAt(step, level)) {
        const human = sound === "kick" ? 1 : 0.88 + Math.random() * 0.24;
        hit(sound, loud * human, note);
        if (sound === "kick" || sound === "log") {
          pump.gain.setValueAtTime(0.5, at);
          pump.gain.linearRampToValueAtTime(1, at + stepSeconds(BPM) * 3);
        }
      }
    if (step % 16 === 0) {
      carpet ??= createCarpet(audio, kit.pad, pump);
      const { notes, root } = CHORDS[(step % LOOP) >> 4];
      carpet.lay(at, [root + 12, ...notes], rise ? 0.1 : level > 2 ? 0.13 : 0.17, stepSeconds(BPM) * 16, 0.4);
    }
    for (const strike of queue.splice(0)) {
      const note = strikeNote(strike);
      hit("hit", 0.45 + strike.loud * 0.55, note);
      hit(strike.side < 0 ? "tumba" : "conga", 0.5 + strike.loud * 0.4);
    }
  };

  return {
    ready,
    get part() {
      return part;
    },
    get running() {
      return !!desk.transport;
    },
    get level() {
      return level;
    },
    /** Em tempos, com fração. */
    get beat() {
      return desk.transport ? Math.max(0, desk.transport.heard / 4) : null;
    },
    get rise(): Rise | null {
      if (!rise || !desk.transport) return null;
      return { part: Math.min(1, Math.max(0, (desk.transport.heard - rise.from) / 32)), waiting: rise.drop !== null };
    },
    /** De 1 a 0, o que falta da festa depois da virada. */
    get party() {
      return desk.transport ? Math.max(0, 1 - Math.max(0, desk.transport.heard - party) / PARTY) : 0;
    },
    /** O golpe de alguém: soa na próxima semicolcheia, nunca fora do tempo. */
    strike(strikes: readonly Strike[]) {
      if (desk.transport && queue.length < 2) queue.push(...strikes.slice(0, 2));
    },
    /** Chamar dentro de um clique, toque ou tecla. */
    async play() {
      desk.wake();
      await ready;
      if (gone || desk.transport) return;
      board ??= wire();
      party = -PARTY;
      desk.run({ bpm: BPM, swing: SWING, onStep });
    },
    pause() {
      if (!board) return;
      desk.rest();
      rise?.sweep.cut(0.05);
      rise = null;
      level = 0;
      queue = [];
      carpet?.hush(board.audio.currentTime, 0.08);
      board.master.gain.cancelScheduledValues(0);
      board.master.gain.value = 1;
      board.thin.frequency.cancelScheduledValues(0);
      board.thin.frequency.value = 15;
    },
    stop() {
      gone = true;
    },
  };
}
export type Band = ReturnType<typeof createBand>;
