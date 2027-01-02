import { createBank, type Recipe } from "../audio/bank";
import type { Desk } from "../audio/desk";
import { createPiano, loadPiano, type Piano } from "../audio/piano";
import { breeze } from "../audio/speaker";
import type { Kind } from "./protocol";
import { bassOf, BPM, noteOf, partOf, stepOf } from "./song";

/** Estalos de lenha: cada um é um punhado de quebras muito curtas. */
const crack = (seed: number, size: number): Recipe => (rate) => {
  const out = new Float32Array(Math.round(rate * 0.22));
  let value = seed;
  const next = () => (value = (value * 16807) % 2147483647) / 2147483647;
  for (let snap = 0; snap < 2 + size * 4; snap++) {
    const from = Math.floor(next() ** 2 * out.length * 0.6);
    const [loud, fade, tone] = [0.25 + next() * 0.75, 0.0006 + next() * 0.004 * size, 700 + next() * 3200];
    for (let at = from; at < out.length; at++) {
      const time = (at - from) / rate;
      if (time > fade * 9) break;
      out[at] += ((next() * 2 - 1) * 0.7 + Math.sin(Math.PI * 2 * tone * time) * 0.5) * loud * Math.exp(-time / fade);
    }
  }
  return out;
};
const thud: Recipe = (rate) => {
  const out = new Float32Array(Math.round(rate * 0.5));
  let value = 77;
  for (let at = 0; at < out.length; at++) {
    const time = at / rate;
    value = (value * 16807) % 2147483647;
    for (const [from, loud] of [[0, 1], [0.11, 0.5], [0.19, 0.3]]) {
      const since = time - from;
      if (since > 0) out[at] += (Math.sin(Math.PI * 2 * (168 - since * 130) * since) * 0.7 + Math.sin(Math.PI * 2 * 410 * since) * 0.3 + (value / 1073741823 - 1) * 0.3 * Math.exp(-since * 90)) * Math.exp(-since * 26) * loud;
    }
  }
  return out;
};
const SOUNDS = { one: crack(11, 0.3), two: crack(29, 0.6), three: crack(53, 1), four: crack(97, 0.2), thud } satisfies Record<string, Recipe>;
type Name = keyof typeof SOUNDS;
const CRACKS = ["one", "two", "three", "four"] as const;

export type Around = { /** Cada faísca: a voz, o quanto está perto do fogo e de que lado. */ sparks: readonly { id: number; near: number; side: number }[]; heat: number };

export function createHearth(desk: Desk, around: () => Around) {
  let bank: Partial<Record<Name, AudioBuffer>> = {};
  let piano: Piano | null = null;
  let gone = false;
  let air: { low: ReturnType<typeof breeze>; breath: ReturnType<typeof breeze> } | null = null;
  let next = 0;
  void createBank(SOUNDS, { live: () => !gone }).then((ready) => void (bank = ready));

  const play = (name: Name, loud: number, side = 0, rate = 1) => {
    const [now, buffer] = [desk.now, bank[name]];
    if (!now || !buffer) return;
    const { audio, out, room } = now;
    const [source, gain, pan] = [audio.createBufferSource(), audio.createGain(), audio.createStereoPanner()];
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = loud;
    pan.pan.value = side;
    source.connect(gain).connect(pan).connect(out);
    pan.connect(room);
    source.start();
  };
  const onStep = (step: number, at: number) => {
    if (!piano) return;
    const { sparks } = around();
    const bass = bassOf(step);
    if (bass !== null) {
      piano.play(bass, 0.3, at, 7);
      // Com a roda cheia, a mão esquerda abre a quinta.
      if (sparks.length > 2) piano.play(bass + 7, 0.2, at + 0.06, 6);
    }
    for (const { note, force } of stepOf(step, sparks)) piano.play(note, force, at + Math.random() * 0.02, 3.4);
  };
  return {
    wake() {
      const place = desk.wake();
      if (air) return;
      air = { low: breeze(place, "lowpass", 190, 0.7), breath: breeze(place, "bandpass", 900, 0.8) };
      const { audio, out, room } = place;
      const both = audio.createGain();
      both.connect(out);
      both.connect(room);
      void loadPiano()
        .then((buffers) => {
          if (gone) return;
          piano = createPiano({ audio, out: both }, buffers);
          piano.pedal(true);
          desk.run({ bpm: BPM, swing: 0.1, onStep });
        })
        // Sem o piano, o fogo continua estalando.
        .catch(() => {});
    },
    /** A cada quadro: o fogo respira e estala no ritmo do calor. */
    burn(now: number, heat: number) {
      const at = desk.now?.audio.currentTime;
      if (at === undefined || !air) return;
      air.low.gain.gain.setTargetAtTime(0.1 + heat * 0.3 + Math.sin(now * 1.7) * 0.03, at, 0.3);
      if (now < next) return;
      next = now + 0.06 + Math.random() ** 2 * (1.9 - heat * 1.3);
      play(CRACKS[Math.floor(Math.random() * 4)], (0.05 + Math.random() ** 3 * 0.34) * (0.5 + heat * 0.6), Math.random() * 0.5 - 0.25, 0.7 + Math.random() * 0.7);
    },
    deed(kind: Kind, id: number, note: number, side: number) {
      const now = desk.now;
      if (!now) return;
      const at = now.audio.currentTime;
      if (kind === "note") piano?.play(noteOf(note), 0.5, at, 4);
      if (kind === "glow") partOf(id).notes.forEach(({ note: one }, index) => piano?.play(Math.min(88, one + 12), 0.34, at + index * 0.09, 4));
      if (kind === "log") {
        setTimeout(() => {
          play("thud", 0.7, side * 0.4);
          for (let snap = 0; snap < 6; snap++) setTimeout(() => play(CRACKS[snap % 4], 0.5, side * 0.3, 0.8 + snap * 0.08), 40 + snap * 70);
        }, 620);
      }
      if (kind === "blow" && air) {
        const { gain, filter } = air.breath;
        gain.gain.cancelScheduledValues(at);
        gain.gain.setTargetAtTime(0.5, at, 0.1);
        gain.gain.setTargetAtTime(0, at + 0.35, 0.22);
        filter.frequency.setTargetAtTime(1500, at, 0.15);
        filter.frequency.setTargetAtTime(700, at + 0.35, 0.3);
        setTimeout(() => play("two", 0.3, side * 0.3), 320);
      }
    },
    /** Alguém chegou: a voz dele se apresenta, subindo. Alguém saiu: ela desce e apaga. */
    come(id: number) {
      const at = desk.now?.audio.currentTime;
      if (at === undefined || !piano) return;
      const { notes } = partOf(id);
      [...notes, { note: notes[0].note + 12 }].forEach(({ note }, index) => piano?.play(note, 0.4, at + 0.1 + index * 0.24, 4));
    },
    go(id: number) {
      const at = desk.now?.audio.currentTime;
      if (at === undefined || !piano) return;
      const [{ note }] = partOf(id).notes;
      [note, note - 5, note - 12].forEach((one, index) => piano?.play(one, 0.26 - index * 0.05, at + index * 0.34, 3));
    },
    stop() {
      gone = true;
    },
  };
}
export type Hearth = ReturnType<typeof createHearth>;
