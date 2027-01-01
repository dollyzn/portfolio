import { createBank } from "../audio/bank";
import { playClip } from "../audio/clips";
import { createClock } from "../audio/clock";
import { bass, clap, hat, kick, knock, shaker } from "../audio/club";
import type { Desk } from "../audio/desk";
import { createPiano, type Piano } from "../audio/piano";
import { createFit } from "./fit";
import { createPartner, SHY, type Partner } from "./partner";
import { BAR, HOME, KEYS, otherOf, ROOTS, STEP, SWING, type Half } from "./score";

/** O que o desenho precisa mostrar, na hora em que se ouve. */
export type Sound = { half: Half; key: number; force: number; /** Em segundos. */ long: number | null; down: boolean };
type Due = Sound & { at: number };

const KIT = {
  kick: kick({ from: 130, to: 46, fall: 0.026, long: 0.3, click: 0.1, drive: 1.3 }),
  hat: hat({ long: 0.045, low: 7200 }),
  open: hat({ long: 0.16, low: 6800, seed: 5 }),
  shaker: shaker({}),
  rim: knock([[1720, 1, 0.018], [2480, 0.5, 0.012], [820, 0.4, 0.02]], { noise: 0.2, long: 0.12 }),
  clap: clap({ tone: 1500, long: 0.16 }),
  bass: bass(36, { long: 0.9, bite: 0.3, drive: 1.2 }),
};
/** A mesa está aberta para o piano, que é baixo. A base chega pronta e entra mais fraca. */
const BASE = 0.24;
/** O baixo fica fora do bumbo e anda de três em três. */
const WALK: Record<number, number> = { 2: 0.7, 3: 0.35, 6: 0.85, 10: 0.7, 11: 0.4, 14: 0.75 };

/**
 * Um piano e uma base, no relógio que os dois aparelhos dividem. `now` é esse relógio, em
 * ms: o passo de número N cai sempre em N vezes 125 ms, aqui e lá.
 */
export function createBand(desk: Desk, strings: Map<string, AudioBuffer>, { now, onSound }: { now(): number; onSound(sound: Sound): void }) {
  let gone = false;
  let kit: Record<keyof typeof KIT, AudioBuffer> | null = null;
  void createBank(KIT, { live: () => !gone }).then((ready) => (kit = ready));
  const fit = createFit();
  const ready = new Map<Half, Piano>();
  const held = new Map<string, { at: number; step: number; audio: number }>();
  let lanes: { beat: GainNode; low: GainNode } | null = null;
  let clock: ReturnType<typeof createClock> | null = null;
  let partner: Partner | null = null;
  let guest: Half = "low";
  let base = true;
  /** Quanto o relógio comum está à frente do relógio do som, em ms, já com o caminho até a caixa. */
  let gap: number | null = null;
  let next = 0;
  let chord = HOME;
  let begun = 0;
  let touched = -Infinity;
  let queue: Due[] = [];

  const lag = (audio: AudioContext) => (audio.outputLatency || audio.baseLatency || 0) * 1000;
  const sync = (audio: AudioContext) => {
    const seen = now() - audio.currentTime * 1000 + lag(audio);
    if (gap === null || Math.abs(seen - gap) > 70) {
      // O relógio mudou de dono: a batida recomeça no lugar certo.
      gap = seen;
      next = Math.ceil((audio.currentTime * 1000 + gap) / STEP) + 1;
    } else gap += (seen - gap) * 0.04;
    return gap;
  };
  const timeOf = (step: number) => (step * STEP + (step % 2 ? SWING : 0) - gap!) / 1000;
  const tell = (sound: Sound, at: number) => queue.push({ ...sound, at });

  function onStep(step: number, at: number, audio: AudioContext) {
    const since = step - touched;
    if (partner) for (const { key, long, force } of partner.play(step, chord)) {
      for (const note of KEYS[guest][key]) ready.get(guest)!.play(note, force * (KEYS[guest][key].length > 1 ? 0.82 : 1), at + (note % 5) * 0.003, (long * STEP) / 1000);
      if (guest === "low") chord = key;
      tell({ half: guest, key, force, long: (long * STEP) / 1000, down: true }, at);
    }
    // A base entra aos poucos e sai quando ninguém toca mais.
    if (!kit || !lanes || !base || since > SHY * 1.5) return;
    const bar = (step - begun) / BAR;
    const spot = step % BAR;
    const put = (name: keyof typeof KIT, loud: number, lane: GainNode = lanes!.beat, rate = 1) => playClip(audio, kit![name], lane, at, loud, rate);
    if (spot % 4 === 0) {
      put("kick", 0.6);
      // O bumbo abre espaço: o baixo encolhe um instante.
      lanes.low.gain.setTargetAtTime(BASE * 0.35, at, 0.008);
      lanes.low.gain.setTargetAtTime(BASE, at + 0.07, 0.06);
    }
    put("shaker", [0.1, 0.05, 0.13, 0.07][spot % 4]);
    if (spot === 4 || spot === 12) put(bar > 8 ? "clap" : "rim", 0.16);
    if (bar > 2 && WALK[spot]) put("bass", WALK[spot] * 0.5, lanes.low, 2 ** ((ROOTS[chord] - 36) / 12));
    if (bar > 4 && spot % 4 === 2) put(spot === 14 && Math.floor(step / BAR) % 2 ? "open" : "hat", 0.13);
  }
  const wake = () => {
    const { audio, out, room } = desk.wake();
    if (!lanes) {
      for (const half of ["low", "high"] as const) {
        const piano = createPiano({ audio, out }, strings, { most: half === "low" ? 24 : 14 });
        piano.out.connect(room);
        ready.set(half, piano);
      }
      const gain = () => {
        const node = audio.createGain();
        node.gain.value = BASE;
        node.connect(out);
        return node;
      };
      lanes = { beat: gain(), low: gain() };
      begun = Math.floor(now() / STEP);
      clock = createClock(audio, (until) => {
        sync(audio);
        while (timeOf(next) < until) {
          if (timeOf(next) > audio.currentTime - 0.03) onStep(next, timeOf(next), audio);
          next++;
        }
      });
      sync(audio);
    }
    return audio;
  };
  const strike = (half: Half, key: number, force: number, at: number) => {
    const notes = KEYS[half][key];
    // Os dedos não caem todos juntos: o acorde abre de baixo para cima.
    notes.forEach((note, index) => ready.get(half)!.strike(note, force * (notes.length > 1 ? 0.82 : 1), at + index * 0.006));
    if (half === "low") chord = key;
    tell({ half, key, force, long: null, down: true }, at);
  };
  const release = (half: Half, key: number, at: number) => {
    for (const note of KEYS[half][key]) ready.get(half)?.release(note, at + 0.03);
    tell({ half, key, force: 0, long: null, down: false }, at);
  };

  return {
    wake,
    fit,
    /** Uma nota daqui: soa na hora. Devolve quando foi, no relógio comum. */
    press(half: Half, key: number, force: number) {
      const audio = wake();
      strike(half, key, force, audio.currentTime);
      const at = now();
      if (at / STEP - touched > SHY * 1.5) begun = Math.floor(at / STEP);
      touched = at / STEP;
      partner?.hear(Math.round(touched));
      return at;
    },
    lift(half: Half, key: number) {
      const audio = desk.now?.audio;
      if (audio && lanes) release(half, key, audio.currentTime);
      return now();
    },
    /** Uma nota de lá: cai no próximo passo que dá tempo. */
    far(half: Half, key: number, force: number, at: number) {
      const audio = desk.now?.audio;
      // Sem um toque nesta tela o navegador ainda não deixa soar. O desenho mostra assim mesmo.
      if (!audio || !lanes) return onSound({ half, key, force, long: null, down: true });
      sync(audio);
      const step = fit.place(key, at, now() + lag(audio));
      const time = timeOf(step);
      strike(half, key, force, time);
      held.set(half + key, { at, step, audio: time });
      if (now() / STEP - touched > SHY * 1.5) begun = step;
      touched = Math.max(touched, step);
    },
    farOff(half: Half, key: number, at: number) {
      const note = held.get(half + key);
      held.delete(half + key);
      const audio = desk.now?.audio;
      if (!audio || !note) return onSound({ half, key, force: 0, long: null, down: false });
      release(half, key, Math.max(audio.currentTime, note.audio + Math.min(20, Math.max(0.12, (at - note.at) / 1000))));
    },
    /** Com quem se toca: um parceiro virtual em uma das metades, ou ninguém daqui. */
    play(half: Half | null) {
      if (half) guest = half;
      partner = half ? createPartner(half) : null;
      if (half && Number.isFinite(touched)) partner?.hear(Math.round(touched));
      for (const one of [otherOf(guest), guest]) ready.get(one)?.hush(0.4);
      fit.clear();
    },
    set base(on: boolean) {
      base = on;
      begun = Math.floor(now() / STEP) - BAR * 3;
    },
    /** Chamar a cada quadro: avisa o que se ouve agora. */
    tick() {
      const audio = desk.now?.audio;
      if (!audio || !queue.length) return;
      const heard = audio.currentTime - lag(audio) / 1000;
      const due = queue.filter(({ at }) => at <= heard + 0.008);
      if (!due.length) return;
      queue = queue.filter(({ at }) => at > heard + 0.008);
      due.forEach(onSound);
    },
    stop() {
      gone = true;
      clock?.stop();
      for (const piano of ready.values()) piano.hush(0.1);
    },
  };
}
export type Band = ReturnType<typeof createBand>;
