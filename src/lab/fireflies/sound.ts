import { createBank, type Recipe } from "../audio/bank";
import { createCarpet, type Carpet } from "../audio/carpet";
import { playClip } from "../audio/clips";
import { createClock } from "../audio/clock";
import { bass, crash, hat, kick, organ, pad, shaker } from "../audio/club";
import { createDesk } from "../audio/desk";
import { createFilter, createNoise } from "../band/kit";
import { hertzOf } from "../pitch";
import { CALLS, CHORDS, hitsOf, type Hit } from "./song";
import { alignedOf, BAR, driftOf, lateOf, PERIOD, STEP, type Fly, type Layer } from "./swarm";

const TAU = Math.PI * 2;
/** O grilo: três raspadas de asa, cada uma um assobio que treme. */
const cricket: Recipe = (rate) =>
  Float32Array.from({ length: Math.round(rate * 0.12) }, (_, at) => {
    const time = at / rate;
    const scrape = (time % 0.034) / 0.034;
    return time > 0.102 ? 0 : Math.sin(TAU * (4350 + 260 * scrape) * time) * Math.sin(scrape * Math.PI) ** 2 * (0.5 + 0.5 * Math.sin(TAU * 310 * time)) * 0.6;
  });
/** O sapo no lugar das palmas: um papo que bate, com a boca abrindo. */
const frog: Recipe = (rate) => {
  const [noise, mouth, air] = [createNoise(17), createFilter(rate, 900, false, 4), createFilter(rate, 1500, true)];
  let phase = 0;
  return Float32Array.from({ length: Math.round(rate * 0.24) }, (_, at) => {
    const time = at / rate;
    phase += (128 + 90 * Math.exp(-time * 30)) / rate;
    if (at % 32 === 0) mouth.tune(620 + 900 * Math.min(1, time / 0.05));
    const throat = (phase % 1) < 0.22 ? 1 : -0.28;
    return Math.tanh(mouth(throat) * 0.9 + air(noise()) * 0.5 * Math.exp(-time * 34)) * Math.min(1, time / 0.002) * Math.exp(-time * 17) * 0.8;
  });
};
/** Vidro e ar: duas ondas, uma torcendo a outra. */
const blade: Recipe = (rate) => {
  const angle = (TAU * hertzOf(72)) / rate;
  return Float32Array.from({ length: Math.round(rate * 1.9) }, (_, at) => {
    const time = at / rate;
    return Math.sin(at * angle + Math.sin(at * angle * 2) * 1.5 * Math.exp(-time * 7) + Math.sin(at * angle * 7) * 0.16 * Math.exp(-time * 22)) * 0.7 * Math.min(1, time / 0.003) * Math.exp(-time * 2.7) * Math.min(1, (1.9 - time) / 0.1);
  });
};
const KIT = {
  // Os celulares não têm grave: o bumbo e o baixo levam um pouco de estalo, para existir neles também.
  kick: kick({ long: 0.3, click: 0.34, to: 50, drive: 2.1 }),
  bass: bass(36, { bite: 0.62, drive: 1.8 }),
  open: hat({ long: 0.11, low: 7200 }),
  shaker: shaker({ long: 0.06 }),
  pad: pad([60], { seconds: 5, cut: 1250, air: 0.04 }),
  crash: crash({ seconds: 3.2 }),
  cricket,
  frog,
  blade,
  ...Object.fromEntries(CHORDS.map(({ notes }, at) => [`organ${at}`, organ(notes, { long: 0.9, fall: 4.6 })])),
} as Record<string, Recipe>;
const LOUD: Record<Hit["voice"], number> = { kick: 0.78, frog: 0.4, cricket: 0.13, open: 0.2, shaker: 0.2, bass: 0.5, organ: 0.33, blade: 0.27, pad: 0.13 };

/** Um vaga-lume que soa neste aparelho, e as partes que ele toca. */
export type Player = { id: string; fly: Fly; call: number; parts: readonly Layer[] };
type Options = { /** A hora comum da roda, em ms. */ now(): number; players(): readonly Player[]; /** A ordem do grupo, de 0 a 1. */ order(): number };

/**
 * A parte deste aparelho na música. Cada som é marcado pela hora comum: se os relógios
 * concordam, seis caixas tocam como uma. Quem está fora do tempo toca atrasado de
 * verdade, e quase calado, até se acertar.
 */
export function createVoice({ now, players, order }: Options) {
  const desk = createDesk({ volume: 0.72, limitAt: -12, roomy: true, room: 2.4, wet: 0.45 });
  let gone = false;
  let kit: Record<string, AudioBuffer> | null = null;
  const ready = createBank(KIT, { live: () => !gone }).then((made) => void (kit = made));
  let board: ReturnType<typeof wire> | null = null;
  let carpet: Carpet | null = null;
  let clock: ReturnType<typeof createClock> | null = null;
  /** As últimas distâncias entre a hora comum e a do som. A do som anda aos blocos: vale a menor. */
  let gaps: number[] = [];
  let gap: number | null = null;
  let nudge = 0;
  /** Até onde cada um já foi marcado. */
  const marks = new Map<string, number>();
  const calls = new Map<string, number>();
  let whole = false;

  function wire() {
    const { audio, out, room } = desk.wake();
    const gain = (value: number, ...to: AudioNode[]) => {
      const node = audio.createGain();
      node.gain.value = value;
      to.forEach((one) => node.connect(one));
      return node;
    };
    // A noite abre conforme o grupo se acerta.
    const veil = audio.createBiquadFilter();
    veil.type = "lowpass";
    veil.Q.value = 0.6;
    veil.frequency.value = 700;
    veil.connect(out);
    const pump = gain(1, veil);
    const echo = audio.createDelay(1);
    echo.delayTime.value = (STEP * 3) / 1000;
    const dark = audio.createBiquadFilter();
    dark.type = "lowpass";
    dark.frequency.value = 2400;
    echo.connect(dark);
    dark.connect(gain(0.42, echo));
    dark.connect(gain(0.7, out));
    return { audio, out, veil, pump, drums: gain(1, veil), lead: gain(1, pump, gain(0.34, echo), gain(0.45, room)), calls: gain(1, out, gain(0.3, echo), gain(0.7, room)) };
  }
  const sync = (audio: AudioContext) => {
    const seen = now() - audio.currentTime * 1000 + (audio.outputLatency || audio.baseLatency || 0) * 1000;
    if (gap === null || Math.abs(seen - gap) > 90) {
      // A roda mudou, ou a placa parou: recomeça no lugar certo.
      gaps = [seen];
      marks.clear();
      calls.clear();
    } else gaps = [...gaps.slice(-24), seen];
    gap = Math.min(...gaps) + nudge;
  };
  const play = (hit: Hit, due: number, loud: number) => {
    if (!board || !kit || loud < 0.01) return;
    const { audio, pump, drums, lead } = board;
    const at = Math.max(due, audio.currentTime + 0.005);
    const volume = hit.loud * LOUD[hit.voice] * loud;
    if (hit.voice === "pad") {
      carpet ??= createCarpet(audio, kit.pad, pump);
      return carpet.lay(at, CHORDS[hit.chord!].notes, volume, (BAR * STEP) / 1000, 0.25);
    }
    const buffer = kit[hit.voice === "organ" ? `organ${hit.chord}` : hit.voice];
    const [to, rate] = hit.voice === "bass" ? [pump, 2 ** ((hit.note! - 36) / 12)] : hit.voice === "blade" ? [lead, 2 ** ((hit.note! - 72) / 12)] : hit.voice === "organ" ? [lead, 1] : [drums, hit.voice === "frog" ? 2 ** ((hit.note ?? 0) / 12) : 1];
    const made = playClip(audio, buffer, to, at, volume, rate);
    if (hit.long && hit.voice !== "blade") made.gain.gain.setTargetAtTime(0, at + (hit.long * STEP) / 1000, 0.045);
    if (hit.voice === "kick") {
      pump.gain.setValueAtTime(1 - 0.6 * loud, at);
      pump.gain.linearRampToValueAtTime(1, at + 0.36);
    }
  };
  const fill = (audio: AudioContext, until: number) => {
    sync(audio);
    const timeOf = (common: number) => (common - gap!) / 1000;
    const soon = audio.currentTime;
    const ordered = order();
    board!.veil.frequency.setTargetAtTime(520 + 15_000 * ordered ** 5, soon, 0.25);
    // O instante em que todos se encontram só acontece uma vez por encontro.
    if (ordered > 0.985 && !whole) {
      whole = true;
      const bar = Math.ceil((now() + 60) / (STEP * BAR)) * STEP * BAR;
      if (kit) playClip(audio, kit.crash, board!.calls, timeOf(bar), 0.26);
    } else if (ordered < 0.9) whole = false;
    for (const { id, fly, call, parts } of players()) {
      let step = marks.get(id) ?? Math.ceil((now() + 40) / STEP);
      for (; ; step++) {
        const drift = driftOf(fly, step * STEP);
        const at = timeOf(step * STEP + lateOf(drift) + (step % 2 ? STEP * 0.16 : 0));
        if (at >= until) break;
        if (at < soon - 0.03) continue;
        const loud = alignedOf(drift);
        if (loud > 0) for (const part of parts) for (const hit of hitsOf(part, step, fly.twist)) play(hit, at, loud);
      }
      marks.set(id, step);
      // Sozinho, cada um só chama: uma nota a cada brilho.
      let turn = calls.get(id) ?? Math.ceil((now() + 40) / PERIOD);
      for (; ; turn++) {
        const drift = driftOf(fly, turn * PERIOD);
        const at = timeOf(turn * PERIOD + lateOf(drift));
        if (at >= until) break;
        const lone = 1 - alignedOf(drift);
        if (at > soon - 0.03 && lone > 0.05 && kit) playClip(audio, kit.blade, board!.calls, at, 0.2 * lone, 2 ** ((call - 72) / 12));
      }
      calls.set(id, turn);
    }
  };

  return {
    ready,
    /** Chamar dentro de um clique, toque ou tecla. */
    wake() {
      board ??= wire();
      desk.wake();
      if (clock || !kit) return;
      const { audio } = board;
      clock = createClock(audio, (until) => fill(audio, until));
    },
    get playing() {
      return !!clock;
    },
    /** Uma corrida de notas que sobe, na hora em que alguém tocou no vaga-lume dele. */
    spark(common: number, call: number, loud = 1) {
      if (!board || !kit || gap === null) return;
      const { audio, calls: to } = board;
      const from = CALLS.indexOf(call as (typeof CALLS)[number]);
      const scale = [68, 72, 75, 77, 80, 84, 87, 89, 92];
      for (let at = 0; at < 5; at++) {
        const time = (common + at * 62.5 - gap) / 1000;
        if (time > audio.currentTime - 0.04) playClip(audio, kit.blade, to, time, 0.2 * loud * (1 - at * 0.1), 2 ** ((scale[(Math.max(0, from) % 4) + at] - 72) / 12));
      }
    },
    /** O susto: as asas batem perto. */
    flutter(loud = 1) {
      if (!board || !kit) return;
      for (let at = 0; at < 6; at++) playClip(board.audio, kit.shaker, board.calls, board.audio.currentTime + 0.01 + at * 0.034, 0.16 * loud * (1 - at / 7), 1.5 + at * 0.05);
    },
    /** Quanto o som deste aparelho se adianta, em ms: caixa sem fio atrasa, e nem sempre avisa. */
    set nudge(ms: number) {
      nudge = ms;
    },
    stop() {
      gone = true;
      clock?.stop();
      desk.stop();
    },
  };
}
export type FireflyVoice = ReturnType<typeof createVoice>;
