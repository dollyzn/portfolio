import { createBank, type Recipe } from "../audio/bank";
import { playClip } from "../audio/clips";
import { bass, clap, hat, kick, stab } from "../audio/club";
import type { Desk } from "../audio/desk";
import { stepSeconds } from "../audio/transport";
import { hertzOf } from "../pitch";
import { BPM, CHORDS, LOOP, notesAt, snapTo, SWING, VOICINGS } from "./groove";
import { NOTES, vowelOf, type Pose } from "./read";

const RECIPES: Record<string, Recipe> = {
  kick: kick({ from: 170, to: 49, long: 0.26, click: 0.2 }),
  clap: clap({ tone: 1350, long: 0.18 }),
  hat: hat({ long: 0.035 }),
  open: hat({ long: 0.2, seed: 3 }),
  bass: bass(40, { long: 0.34, bite: 0.8, drive: 1.9 }),
  ...Object.fromEntries(Object.entries(VOICINGS).map(([name, notes]) => [name, stab(notes, { open: 3200, shut: 700, pace: 14, long: 0.3, fall: 9 })])),
};
const LEVEL: Record<string, number> = { kick: 0.5, clap: 0.26, hat: 0.15, open: 0.15, bass: 0.36 };
/** Abre a boca a partir daqui, e só cala abaixo do segundo: a nota não gagueja. */
const OPEN = 0.1;
const SHUT = 0.05;

/** A banda e a voz. A voz é uma serra que passa pela boca do bicho, como no tubo do talk box. */
export function createSinger(desk: Desk) {
  let gone = false;
  let kit: Record<string, AudioBuffer> | null = null;
  const ready = createBank(RECIPES, { live: () => !gone }).then((bank) => void (kit = bank));
  let board: ReturnType<typeof wire> | null = null;
  let singing = false;
  let note = -1;
  let base = true;

  function wire() {
    const { audio, out, room } = desk.wake();
    const gain = (value: number, ...to: AudioNode[]) => {
      const node = audio.createGain();
      node.gain.value = value;
      to.forEach((one) => node.connect(one));
      return node;
    };
    const filter = (type: BiquadFilterType, hertz: number, q: number, to: AudioNode) => {
      const node = audio.createBiquadFilter();
      Object.assign(node, { type });
      node.frequency.value = hertz;
      node.Q.value = q;
      node.connect(to);
      return node;
    };
    const beat = gain(1, out);
    const pumped = gain(1, out);
    // Cabeça para um lado: o eco, que volta em três semicolcheias e perde o grave.
    const echo = audio.createDelay(1);
    echo.delayTime.value = stepSeconds(BPM) * 3;
    const back = gain(0.56);
    const thin = filter("highpass", 420, 0.5, back);
    back.connect(echo);
    echo.connect(thin);
    echo.connect(out);
    echo.connect(room);
    const send = gain(0, echo);
    // Para o outro: a voz picotada no tempo.
    const chop = gain(1, out, send);
    chop.connect(gain(0.35, room));
    const gate = gain(0, chop);
    // A boca: um filtro que abre e duas ressonâncias que fazem a vogal.
    const cut = filter("lowpass", 400, 1.1, gate);
    const first = filter("peaking", 400, 3.2, cut);
    first.gain.value = 15;
    const second = filter("peaking", 1100, 4.5, first);
    second.gain.value = 14;
    const drive = audio.createWaveShaper();
    drive.curve = Float32Array.from({ length: 513 }, (_, at) => Math.tanh((at / 256 - 1) * 2.2));
    drive.connect(gain(0.3, second));
    const waves = [-7, 6, -1200].map((cents, at) => {
      const wave = audio.createOscillator();
      wave.type = at === 2 ? "square" : "sawtooth";
      wave.detune.value = cents;
      wave.frequency.value = hertzOf(NOTES[3]);
      wave.connect(gain(at === 2 ? 0.3 : 0.4, drive));
      wave.start();
      return wave;
    });
    // Um tremor de voz, que só aparece na nota longa.
    const shake = audio.createOscillator();
    shake.frequency.value = 5.4;
    const depth = gain(0);
    shake.connect(depth);
    waves.forEach((wave) => depth.connect(wave.detune));
    shake.start();
    return { audio, out, beat, pumped, send, chop, gate, cut, first, second, waves, depth };
  }

  const onStep = (step: number, at: number) => {
    if (!board) return;
    const { audio, beat, pumped, chop } = board;
    const side = tilt < 0 ? -tilt : 0;
    // O corte cai em cima da batida: metade da semicolcheia aberta, metade fechada.
    if (side > 0.05) {
      const long = stepSeconds(BPM);
      chop.gain.setValueAtTime(1, at);
      chop.gain.setTargetAtTime(1 - side, at + long * 0.5, 0.006);
      chop.gain.setTargetAtTime(1, at + long * 0.97, 0.003);
    }
    if (!kit || !base) return;
    for (const { sound, loud, up } of notesAt(step, Math.floor(step / 16))) {
      if (sound === "bass") playClip(audio, kit.bass, pumped, at, loud * LEVEL.bass, 2 ** ((CHORDS[(step % LOOP) >> 4].root + up! - 40) / 12));
      else playClip(audio, kit[sound], sound in VOICINGS ? pumped : beat, at, loud * (LEVEL[sound] ?? 0.2));
      if (sound !== "kick") continue;
      pumped.gain.setTargetAtTime(0.3, at, 0.006);
      pumped.gain.setTargetAtTime(1, at + 0.06, 0.07);
    }
  };
  let tilt = 0;

  return {
    ready,
    /** Chamar dentro de um clique, toque ou tecla. */
    async play() {
      desk.wake();
      await ready;
      if (gone || desk.transport) return;
      board ??= wire();
      desk.run({ bpm: BPM, swing: SWING, onStep });
    },
    get on() {
      return !!desk.transport;
    },
    set base(on: boolean) {
      base = on;
    },
    /** A batida que se ouve agora, em semicolcheias. */
    get beat() {
      return desk.transport?.heard ?? 0;
    },
    get singing() {
      return singing;
    },
    /** Chamar a cada quadro, com a cara de agora e a nota que ela pede. */
    sing(pose: Pose, want: number) {
      const clock = desk.transport;
      if (!board || !clock) return;
      const { audio, gate, cut, first, second, waves, depth, send } = board;
      const now = audio.currentTime;
      tilt = pose.tilt;
      const { first: one, second: two, cut: open } = vowelOf(pose);
      // O filtro segue a boca na hora. Nota e entrada esperam a batida.
      first.frequency.setTargetAtTime(one, now, 0.02);
      second.frequency.setTargetAtTime(two, now, 0.025);
      cut.frequency.setTargetAtTime(open, now, 0.018);
      send.gain.setTargetAtTime(Math.max(0, pose.tilt) * 0.85, now, 0.05);
      const next = () => snapTo(now, clock.at, clock.heard);
      const mouth = singing ? pose.mouth > SHUT : pose.mouth > OPEN;
      if (mouth !== singing) {
        singing = mouth;
        const at = mouth ? next() : now;
        gate.gain.cancelScheduledValues(now);
        gate.gain.setTargetAtTime(mouth ? 0.5 : 0, at, mouth ? 0.008 : 0.045);
        depth.gain.cancelScheduledValues(now);
        depth.gain.setTargetAtTime(mouth ? 16 : 0, at + (mouth ? 0.5 : 0), mouth ? 0.3 : 0.05);
      }
      if (want !== note) {
        const at = singing && note >= 0 ? next() : now;
        note = want;
        for (const wave of waves) {
          wave.frequency.cancelScheduledValues(now);
          // Escorrega para a nota, como a voz.
          wave.frequency.setTargetAtTime(hertzOf(NOTES[want]), at, singing ? 0.016 : 0.002);
        }
      }
    },
    stop() {
      gone = true;
      board?.waves.forEach((wave) => wave.stop());
    },
  };
}
export type Singer = ReturnType<typeof createSinger>;
