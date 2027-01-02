import { createBank, type Recipe } from "../audio/bank";
import { playClip } from "../audio/clips";
import { bass, clap, hat, kick, knock, organ, shaker, stab } from "../audio/club";
import { hall } from "../audio/hall";
import { createSpeaker } from "../audio/speaker";
import { strokeOf } from "../audio/strings";
import { CHORDS, DRUMS, STEP, STEPS, TURN, type Note } from "./press";

const RATE = 32000;
const KIT = {
  kick: kick({ long: 0.32, click: 0.26 }),
  tom: knock([[172, 1, 0.16], [258, 0.5, 0.09], [610, 0.16, 0.03]], { drop: 0.35, noise: 0.14, long: 0.4 }),
  clap: clap({ tone: 1180 }),
  shaker: shaker(),
  hat: hat(),
  open: hat({ long: 0.15, low: 7000 }),
  bass: bass(36, { bite: 0.5 }),
  ...Object.fromEntries(CHORDS.flatMap((notes, at) => [[`organ${at}`, organ(notes, { long: 1, fall: 3.8 })], [`stab${at}`, stab(notes, { open: 2900, shut: 480, pace: 8, long: 1, fall: 3.6 })]])),
} as Record<string, Recipe>;
const LOUD = { kick: 0.8, tom: 0.34, clap: 0.42, shaker: 0.15, hat: 0.2, open: 0.24 } as const;
type Pressed = { left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer> };
type Sources = { kit: Record<string, AudioBuffer>; strings: Map<string, AudioBuffer> | null };

/** Toca uma nota do disco em qualquer mesa, ao vivo ou na prensa. */
function sound(audio: BaseAudioContext, { kit, strings }: Sources, { ink, note, loud, long }: Pick<Note, "ink" | "note" | "loud" | "long">, at: number, to: { drums: AudioNode; low: AudioNode; lead: AudioNode }) {
  if (ink === "drums") return void playClip(audio, kit[DRUMS[note]], to.drums, at, loud * LOUD[DRUMS[note]]);
  if (ink === "bass") {
    const { gain } = playClip(audio, kit.bass, to.low, at, loud * 0.52, 2 ** ((note - 36) / 12));
    return void gain.gain.setTargetAtTime(0, at + long * STEP * 0.95, 0.04);
  }
  if (ink === "chords") {
    for (const [name, much] of [["organ", 0.26], ["stab", 0.17]] as const) {
      const { gain } = playClip(audio, kit[`${name}${note}`], to.lead, at, loud * much);
      gain.gain.setTargetAtTime(0, at + Math.max(2, long) * STEP, 0.07);
    }
    return;
  }
  const stroke = strokeOf(note, 0.4 + loud * 0.42);
  const buffer = strings?.get(stroke.key);
  if (buffer) playClip(audio, buffer, to.lead, at, stroke.volume * 0.72, stroke.rate);
}

/** A prensa: o giro inteiro tocado de uma vez, fora do tempo, e guardado como uma gravação. */
async function press(notes: readonly Note[], sources: Sources): Promise<Pressed> {
  // Duas voltas, e vale a segunda: nela já está o eco do fim da primeira, e o giro emenda sem marca.
  const audio = new OfflineAudioContext(2, Math.round(TURN * 2 * RATE), RATE);
  const gain = (value: number, ...to: AudioNode[]) => {
    const node = audio.createGain();
    node.gain.value = value;
    to.forEach((one) => node.connect(one));
    return node;
  };
  const out = gain(0.9, audio.destination);
  const { room } = hall({ audio: audio as unknown as AudioContext, out }, 1.9, 0.4);
  const echo = audio.createDelay(1);
  echo.delayTime.value = STEP * 3;
  const dark = audio.createBiquadFilter();
  dark.type = "lowpass";
  dark.frequency.value = 2500;
  echo.connect(dark);
  dark.connect(gain(0.4, echo));
  const pump = gain(1, out);
  dark.connect(gain(0.6, pump));
  const to = { drums: gain(1, out, gain(0.08, room)), low: pump, lead: gain(1, pump, gain(0.26, echo), gain(0.42, room)) };
  for (const turn of [0, 1])
    for (const note of notes) {
      const at = (turn * STEPS + note.step) * STEP + (note.step % 2 ? STEP * 0.14 : 0) + note.late + 0.006;
      sound(audio, sources, note, at, to);
      if (note.ink !== "drums" || DRUMS[note.note] !== "kick") continue;
      pump.gain.setValueAtTime(0.42, at);
      pump.gain.linearRampToValueAtTime(1, Math.min(TURN * 2, at + STEP * 3.2));
    }
  const made = await audio.startRendering();
  const from = Math.round(TURN * RATE);
  const [left, right] = [0, 1].map((side) => made.getChannelData(side).slice(from) as Float32Array<ArrayBuffer>);
  // Disco cheio demais não estoura: abaixa por igual, como na masterização.
  let peak = 0;
  for (const side of [left, right]) for (const value of side) peak = Math.max(peak, Math.abs(value));
  if (peak > 0.95) for (const side of [left, right]) for (let at = 0; at < side.length; at++) side[at] *= 0.95 / peak;
  return { left, right };
}

/** O toca-discos: o motor, a agulha e a prensa. A posição do disco é a da agulha, e o desenho segue a gravação. */
export function createDeck() {
  const speaker = createSpeaker(0.82, -12);
  let gone = false;
  let strings: Map<string, AudioBuffer> | null = null;
  let kit: Record<string, AudioBuffer> | null = null;
  const ready = createBank(KIT, { live: () => !gone }).then((made) => void (kit = made));
  let needle: AudioWorkletNode | null = null;
  let loading = false;
  let bench: { drums: GainNode; low: GainNode; lead: GainNode } | null = null;
  /** A última leitura da agulha e quando ela foi feita, no relógio do som. */
  let told = { pos: 0, speed: 0, at: 0 };
  // Antes do primeiro clique não há som, e o disco gira só no desenho.
  let silent = { pos: 0, speed: 1, aim: 1, goal: null as number | null };
  let notes: readonly Note[] = [];
  let pressed: Pressed | null = null;
  let turn = 0;
  let wait: ReturnType<typeof setTimeout> | undefined;

  const send = (what: object) => needle?.port.postMessage(what);
  const load = ({ left, right }: Pressed) => send({ sides: [left, right], long: TURN });
  const cut = async () => {
    if (!kit) return;
    const mine = ++turn;
    // Disco limpo não precisa de prensa: cala na hora.
    if (!notes.length) return load((pressed = { left: new Float32Array(2), right: new Float32Array(2) }));
    const made = await press(notes, { kit, strings });
    if (mine !== turn || gone) return;
    pressed = made;
    load(made);
  };
  let rubbing = false;
  /** Com a borracha andando, uma prensa por vez: cada uma chega ao disco, e a última leva o desenho como ficou. */
  const rub = async () => {
    if (!notes.length) return cut();
    if (rubbing) return;
    rubbing = true;
    for (let done: readonly Note[] | null = null; done !== notes && !gone; ) {
      done = notes;
      await cut().catch(() => {});
      // Um respiro entre uma e outra: no celular, prensar sem parar esquenta à toa.
      await new Promise((rest) => setTimeout(rest, 120));
    }
    rubbing = false;
  };
  const where = () => {
    const now = speaker.now;
    if (!needle || !now) return silent.pos;
    const heard = now.audio.currentTime - (now.audio.outputLatency || now.audio.baseLatency || 0);
    return told.pos + (told.speed * Math.max(-0.2, Math.min(0.2, heard - told.at))) / TURN;
  };
  return {
    ready,
    /** Chamar dentro de um clique, toque ou tecla. */
    async wake() {
      const { audio, out } = speaker.wake();
      if (!bench) {
        const gain = (value: number) => {
          const node = audio.createGain();
          node.gain.value = value;
          node.connect(out);
          return node;
        };
        bench = { drums: gain(0.7), low: gain(0.7), lead: gain(0.8) };
      }
      if (needle || loading) return;
      loading = true;
      await audio.audioWorklet.addModule("/lab/agulha.js");
      if (gone) return;
      const made = new AudioWorkletNode(audio, "agulha", { numberOfInputs: 0, outputChannelCount: [2] });
      made.port.onmessage = ({ data: [pos, speed, at] }: MessageEvent<[number, number, number]>) => void (told = { pos, speed, at });
      told = { pos: silent.pos, speed: 0, at: audio.currentTime };
      made.connect(out);
      needle = made;
      send({ pos: silent.pos, aim: silent.aim, goal: silent.goal });
      if (pressed) load(pressed);
    },
    get playing() {
      return !!needle && !!speaker.now;
    },
    give(reel: Map<string, AudioBuffer>) {
      strings = reel;
      void cut();
    },
    /** O desenho mudou: prensa de novo daqui a pouco, sem parar o disco. */
    press(next: readonly Note[], hurry = false) {
      notes = next;
      clearTimeout(wait);
      wait = setTimeout(() => void cut(), hurry ? 0 : 220);
    },
    /** A borracha ainda está no disco: o que ela já apagou cala sem esperar o dedo sair. */
    rub(next: readonly Note[]) {
      notes = next;
      clearTimeout(wait);
      void rub();
    },
    /** A nota que o pincel acabou de encostar, na hora. */
    touch(note: Pick<Note, "ink" | "note">) {
      if (!bench || !kit || !speaker.now) return;
      const { audio } = speaker.now;
      sound(audio, { kit, strings }, { ...note, loud: 0.6, long: 2 }, audio.currentTime + 0.008, bench);
    },
    get pos() {
      return where();
    },
    get speed() {
      return needle && speaker.now ? told.speed : silent.speed;
    },
    /** Anda o disco enquanto ele é só desenho. */
    step(seconds: number) {
      if (needle && speaker.now) {
        silent.pos = where();
        return;
      }
      const { goal, pos } = silent;
      const wish = goal === null ? silent.aim : Math.max(-9, Math.min(9, (goal - pos) * TURN * 14));
      silent.speed += (wish - silent.speed) * (1 - Math.exp(-seconds / (goal === null ? 0.16 : 0.03)));
      silent.pos += (silent.speed * seconds) / TURN;
    },
    /** Liga ou freia o motor. */
    spin(on: boolean) {
      silent = { ...silent, aim: on ? 1 : 0 };
      send({ aim: on ? 1 : 0 });
    },
    /** A mão no disco leva a gravação junto. Vazio solta. */
    hold(goal: number | null) {
      silent = { ...silent, goal };
      send({ goal });
    },
    stop() {
      gone = true;
      clearTimeout(wait);
      needle?.disconnect();
      needle = null;
      speaker.stop();
    },
  };
}
export type Deck = ReturnType<typeof createDeck>;
