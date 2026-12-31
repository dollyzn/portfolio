import { createBank, type Recipe } from "../audio/bank";
import { playClip, type Playing } from "../audio/clips";
import { bass, clap, crash, hat, kick, knock, organ, pad, riser, shaker, stab, vowel } from "../audio/club";
import type { Desk } from "../audio/desk";
import { startTape, type Tape } from "../audio/tape";
import { stepSeconds } from "../audio/transport";
import { BPM, CHORDS, cutsOf, dropAfter, hitsOf, LAYERS, LOOP, rollAt, SILENT, type Layer, type Mix, type Take } from "./mix";

/** As alturas em que cada instrumento é desenhado; as outras saem da mais próxima. */
const TONES = { bell: 74, voice: 66, pluck: 74 };
const RECIPES: Record<string, Recipe> = {
  kick: kick({ from: 160, to: 45, long: 0.36, click: 0.14, drive: 1.5 }),
  clap: clap({ long: 0.16, tone: 1100 }),
  hat: hat({ long: 0.03, low: 8000 }),
  open: hat({ long: 0.13, low: 7200, soft: 0.003 }),
  shaker: shaker({ long: 0.06 }),
  rim: knock([[1720, 1, 0.012], [820, 0.6, 0.02], [2900, 0.3, 0.008]], { long: 0.12 }),
  conga: knock([[232, 1, 0.1], [410, 0.35, 0.045], [640, 0.2, 0.02]], { drop: 0.16, noise: 0.12, long: 0.4 }),
  tumba: knock([[158, 1, 0.15], [288, 0.3, 0.06]], { drop: 0.2, noise: 0.1, long: 0.5 }),
  bass: bass(33, { bite: 0.4, drive: 1.25 }),
  bell: knock([[587.33, 1, 0.42], [587.33 * 2.01, 0.35, 0.2], [587.33 * 3.92, 0.22, 0.09], [587.33 * 6.7, 0.08, 0.04]], { long: 1.4 }),
  pluck: stab([74], { open: 5200, shut: 700, pace: 22, long: 0.45, fall: 9, spread: 7 }),
  voice: vowel(66),
  pad: pad([60], { seconds: 5, cut: 1150, spread: 14, air: 0.05 }),
  crash: crash({ seconds: 3 }),
  riser: riser({ seconds: 6, from: 350, to: 8000 }),
  boom: kick({ from: 95, to: 32, fall: 0.09, long: 1.1, click: 0, drive: 1.1 }),
  ...Object.fromEntries(CHORDS.flatMap(({ notes }, at) => [
    [`dub-${at}`, stab(notes, { open: 1500, shut: 260, pace: 12, long: 0.7, fall: 5, spread: 12, q: 2.2 })],
    [`organ-${at}`, organ(notes)],
  ])),
};
/** O volume de cada camada na mistura. */
const LEVEL: Record<Layer, number> = { beat: 0.62, bass: 0.56, chords: 1.25, detail: 0.62 };
/** Quanto de cada camada vai para a sala e para o eco fixo. */
const WET: Record<Layer, readonly [room: number, echo: number]> = { beat: [0.05, 0], bass: [0, 0], chords: [0.35, 0.34], detail: [0.4, 0.3] };

export function createMachine(desk: Desk, { onMix, onDrop }: { /** A versão que passou a tocar em cada camada. */ onMix(mix: Mix): void; onDrop(): void }) {
  let gone = false;
  let kit: Record<string, AudioBuffer> | null = null;
  let part = 0;
  const ready = createBank(RECIPES, { live: () => !gone, onPart: (value) => (part = value) }).then((bank) => void (kit = bank));
  let board: ReturnType<typeof wire> | null = null;
  let now: Mix = { ...SILENT };
  let next: Mix = { ...SILENT };
  let filter = 0;
  let echoing = false;
  /** O passo em que a subida começou e o passo em que a virada cai. */
  let rise: { from: number; drop: number | null } | null = null;
  let sweep: Playing | null = null;
  let carpet: { gain: GainNode }[] = [];
  let tape: Tape | null = null;
  let fresh = -1;

  function wire() {
    const { audio, out, room } = desk.wake();
    const gain = (value: number, ...to: AudioNode[]) => {
      const node = audio.createGain();
      node.gain.value = value;
      to.forEach((one) => node.connect(one));
      return node;
    };
    const cut = (type: BiquadFilterType, frequency: number, q: number, to: AudioNode) => {
      const node = audio.createBiquadFilter();
      node.type = type;
      node.frequency.value = frequency;
      node.Q.value = q;
      node.frequency.automationRate = "k-rate";
      node.connect(to);
      return node;
    };
    const master = gain(1, out);
    const high = cut("highpass", 15, 0.9, master);
    const low = cut("lowpass", 20000, 1.6, high);
    // O eco toca fora do filtro: quando a música some, ele fica.
    const echo = audio.createDelay(1.5);
    echo.delayTime.value = stepSeconds(BPM) * 3;
    const tone = cut("bandpass", 1300, 0.35, gain(0.75, out, room));
    const back = gain(0.46, echo);
    echo.connect(tone);
    tone.connect(back);
    const send = gain(0, echo);
    low.connect(send);
    const pump = gain(1, low);
    const lanes = Object.fromEntries(LAYERS.map((layer) => [layer, gain(LEVEL[layer], layer === "beat" ? low : pump, ...(WET[layer][1] ? [gain(WET[layer][1], echo)] : []), gain(WET[layer][0], room))])) as Record<Layer, GainNode>;
    return { audio, out, master, high, low, echo, back, send, pump, lanes };
  }
  const tune = (slow = 0.05) => {
    if (!board) return;
    const { low, high } = cutsOf(filter);
    const at = board.audio.currentTime;
    board.low.frequency.setTargetAtTime(low, at, slow);
    board.high.frequency.setTargetAtTime(rise ? Math.max(high, 15) : high, at, slow);
  };

  const lay = (at: number, bar: number, loud: number) => {
    if (!board || !kit) return;
    for (const { gain } of carpet) gain.gain.setTargetAtTime(0, at, 0.14);
    carpet = [];
    if (!loud) return;
    const long = stepSeconds(BPM) * 16;
    for (const note of CHORDS[bar].notes) {
      const source = board.audio.createBufferSource();
      source.buffer = kit.pad;
      source.loop = true;
      source.playbackRate.value = 2 ** ((note - 60) / 12);
      const gain = board.audio.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.setTargetAtTime(loud * 0.42, at, 0.18);
      source.connect(gain).connect(board.lanes.chords);
      source.onended = () => gain.disconnect();
      source.start(at, (note * 0.41) % 4);
      source.stop(at + long + 0.8);
      carpet.push({ gain });
    }
  };

  const onStep = (step: number, at: number) => {
    if (!board || !kit) return;
    const { audio, lanes, pump, master, high, send } = board;
    const spot = step % LOOP;
    const pace = stepSeconds(BPM);
    if (rise?.drop === step) {
      // A virada: tudo volta de uma vez, inteiro.
      rise = null;
      sweep = null;
      fresh = step;
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(1, at);
      high.frequency.cancelScheduledValues(at);
      high.frequency.setTargetAtTime(cutsOf(filter).high, at, 0.01);
      send.gain.setTargetAtTime(echoing ? 0.5 : 0, at, 0.05);
      playClip(audio, kit.crash, lanes.beat, at, 0.6);
      playClip(audio, kit.boom, lanes.beat, at, 0.7);
      setTimeout(() => !gone && onDrop(), Math.max(0, (at - audio.currentTime) * 1000));
    }
    if (spot % 16 === 0) {
      now = { ...next };
      const mix = now;
      setTimeout(() => !gone && onMix(mix), Math.max(0, (at - audio.currentTime) * 1000));
      const tapestry = now.chords ? hitsOf("chords", now.chords).find(({ sound }) => sound === "pad") : undefined;
      lay(at, spot / 16, tapestry ? tapestry.loud : 0);
    }
    if (rise) {
      const held = step - rise.from;
      const { every, part: full } = rollAt(held);
      const quiet = rise.drop !== null && rise.drop - step <= 4;
      if (!quiet) {
        high.frequency.setTargetAtTime(60 * 14 ** full, at, 0.12);
        if (held % every === 0) playClip(audio, kit.clap, lanes.beat, at, 0.16 + full * 0.34, 1 + full * 0.25);
      } else if (rise.drop! - step === 4) {
        // Um tempo de silêncio: só o eco continua.
        master.gain.setTargetAtTime(0, at, 0.012);
        send.gain.setTargetAtTime(0.6, at - 0.12, 0.02);
        sweep?.cut(0.06);
      }
    }
    for (const layer of LAYERS)
      for (const { step: from, long, loud, sound, note } of hitsOf(layer, now[layer])) {
        if (from !== spot || sound === "pad") continue;
        // Na subida o bumbo sai: sem chão, a volta dele pesa mais.
        if (rise && sound === "kick" && step - rise.from > 32) continue;
        const lift = fresh >= 0 && step - fresh < 128 && sound === "open" ? 1.35 : 1;
        const human = layer === "beat" && sound !== "kick" ? 0.9 + Math.random() * 0.2 : 1;
        if (layer === "chords") {
          const played = playClip(audio, kit[`${sound}-${note}`], lanes.chords, at, loud * (sound === "dub" ? 1.4 : 0.85));
          played.gain.gain.setTargetAtTime(0, at + long * pace, 0.06);
          continue;
        }
        const rate = note === undefined ? 1 : 2 ** ((note - (sound === "bass" ? 33 : TONES[sound as keyof typeof TONES])) / 12);
        const played = playClip(audio, kit[sound], lanes[layer], at, loud * human * lift * (sound === "pluck" ? 1.7 : 1), rate);
        if (layer === "bass") played.gain.gain.setTargetAtTime(0, at + long * pace, 0.035);
        if (sound === "kick") {
          pump.gain.setValueAtTime(0.38, at);
          pump.gain.linearRampToValueAtTime(1, at + pace * 3);
        }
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
    /** Em que passo da volta a agulha está, com fração. */
    get spot() {
      return desk.transport ? ((desk.transport.heard % LOOP) + LOOP) % LOOP : 0;
    },
    get recorded() {
      return tape?.seconds ?? 0;
    },
    /** De 0 a 1, o quanto a subida já encheu; vazio fora dela. */
    get rising() {
      if (!rise || !desk.transport) return null;
      return Math.min(1, Math.max(0, (desk.transport.heard - rise.from) / 128));
    },
    get waitingDrop() {
      return rise?.drop != null;
    },
    /** Chamar dentro de um toque. A primeira camada começa a rodar na hora; as outras esperam o compasso. */
    async set(layer: Layer, take: Take) {
      next = { ...next, [layer]: take };
      desk.wake();
      await ready;
      if (gone || desk.transport) return;
      board ??= wire();
      desk.run({ bpm: BPM, swing: 0.16, onStep });
    },
    pause() {
      if (!board) return;
      desk.rest();
      rise = null;
      sweep?.cut(0.05);
      sweep = null;
      for (const { gain } of carpet) gain.gain.setTargetAtTime(0, board.audio.currentTime, 0.06);
      carpet = [];
      now = { ...SILENT };
      board.master.gain.cancelScheduledValues(0);
      board.master.gain.value = 1;
      tune(0.01);
    },
    async play() {
      desk.wake();
      await ready;
      if (gone || desk.transport) return;
      board ??= wire();
      desk.run({ bpm: BPM, swing: 0.16, onStep });
    },
    filter(turn: number) {
      filter = Math.min(1, Math.max(-1, turn));
      tune();
    },
    echo(on: boolean) {
      echoing = on;
      if (!board) return;
      const at = board.audio.currentTime;
      board.send.gain.setTargetAtTime(on ? 0.62 : 0, at, 0.03);
      // Preso no eco, o repique dura mais.
      board.back.gain.setTargetAtTime(on ? 0.72 : 0.46, at, 0.1);
    },
    /** Segurar começa a subida; soltar marca a virada. */
    climb() {
      if (!desk.transport || !board || !kit || rise) return false;
      rise = { from: Math.ceil(desk.transport.next / 4) * 4, drop: null };
      sweep = playClip(board.audio, kit.riser, board.out, desk.transport.at(rise.from), 0.3, 0.4);
      board.send.gain.setTargetAtTime(0.22, board.audio.currentTime, 1.5);
      return true;
    },
    drop() {
      if (!rise || rise.drop !== null || !desk.transport) return;
      rise.drop = dropAfter(Math.max(desk.transport.next, rise.from));
    },
    async record() {
      desk.wake();
      tape ??= await startTape(desk.speaker);
    },
    async cut() {
      const one = tape;
      tape = null;
      return one ? await one.stop() : null;
    },
    stop() {
      gone = true;
    },
  };
}
export type Machine = ReturnType<typeof createMachine>;
