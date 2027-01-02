import type { Desk } from "../audio/desk";
import { breeze } from "../audio/speaker";
import type { Place } from "./geo";
import { LINE, pitchOf, songOf, type Song } from "./trip";

/** Um lugar tocando: a melodia das coordenadas, o chão embaixo dela e a altura do sol, em graus. */
type Spot = { song: Song; land: boolean; sun: number };
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const hertz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

/** O som de onde a pessoa está. No caminho, um some e o outro chega. */
export function createPlaceSound(desk: Desk) {
  let spot: Spot | null = null;
  let loud = 0;
  let bed: ReturnType<typeof breeze> | undefined;
  let ground: ReturnType<typeof breeze> | undefined;
  let out: GainNode | undefined;
  let quiet = false;

  const note = (pitch: number, at: number, force: number, sun: number) => {
    const now = desk.now;
    if (!now || !out) return;
    const { audio } = now;
    // De dia a nota é tocada e brilha. De noite ela nasce devagar e fica.
    const day = clamp((sun + 8) / 26);
    const [rise, long] = [0.004 + (1 - day) * 0.5, 1.1 + (1 - day) * 3.2];
    const [tone, gain] = [audio.createBiquadFilter(), audio.createGain()];
    tone.frequency.setValueAtTime(420 + day * 2600 + force * 500, at);
    tone.frequency.exponentialRampToValueAtTime(320 + day * 500, at + long);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(force * (0.12 + day * 0.05), at + rise);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + rise + long);
    gain.connect(tone).connect(out);
    for (const [ratio, part, type] of [[1, 1, "triangle"], [2.003, 0.35 * day + 0.08, "sine"], [0.5, 0.5 * (1 - day), "sine"]] as const) {
      const [voice, share] = [audio.createOscillator(), audio.createGain()];
      voice.type = type;
      voice.frequency.value = hertz(pitch) * ratio;
      share.gain.value = part;
      voice.connect(share).connect(gain);
      voice.start(at);
      voice.stop(at + rise + long + 0.05);
    }
  };
  const onStep = (step: number, at: number) => {
    if (!spot || quiet) return;
    const { song, sun } = spot;
    const here = song.line[step % LINE];
    if (here !== null) note(pitchOf(song, here), at, 0.75, sun);
    // O mesmo desenho, mais devagar e uma oitava abaixo: o chão da música.
    if (step % 16 === 0) note(song.root + song.scale[(song.line[(step / 16) * 4 % LINE] ?? 0) % song.scale.length], at, 0.9, -20);
  };
  return {
    wake() {
      const place = desk.wake();
      if (out) return;
      const { audio, room } = place;
      out = audio.createGain();
      out.gain.value = loud;
      out.connect(place.out);
      out.connect(room);
      bed = breeze(place, "lowpass", 400, 0.6);
      desk.run({ bpm: 78, swing: 0.08, onStep });
    },
    /** Passa a tocar este lugar. */
    at(place: Place, land: boolean, sun: number) {
      spot = { song: songOf(place), land, sun };
    },
    light(sun: number) {
      if (spot) spot.sun = sun;
    },
    /** O mar respira em ondas. Em terra, sobra um vento fino. */
    breathe(seconds: number) {
      const at = desk.now?.audio.currentTime;
      if (at === undefined || !bed || !out) return;
      loud = quiet || !spot ? 0 : 1;
      out.gain.setTargetAtTime(loud, at, 0.4);
      const swell = (0.5 + 0.5 * Math.sin(seconds * 0.72)) ** 2;
      bed.gain.gain.setTargetAtTime(!spot || quiet ? 0 : spot.land ? 0.035 : 0.05 + swell * 0.13, at, 0.25);
      bed.filter.frequency.setTargetAtTime(spot?.land ? 900 : 260 + swell * 700, at, 0.25);
    },
    /** A descida ronca grave, sobe até onde o túnel é mais quente e volta. */
    dig(seconds: number, low: number) {
      const place = desk.wake();
      quiet = true;
      ground ??= breeze(place, "lowpass", 90, 3);
      const { currentTime } = place.audio;
      const { gain, filter } = ground;
      gain.gain.cancelScheduledValues(currentTime);
      filter.frequency.cancelScheduledValues(currentTime);
      gain.gain.setTargetAtTime(0.9, currentTime + 0.4, 0.4);
      gain.gain.setTargetAtTime(0, currentTime + seconds * 0.8, 0.35);
      filter.frequency.setValueAtTime(80, currentTime);
      filter.frequency.exponentialRampToValueAtTime(620 - low * 380, currentTime + seconds * 0.52);
      filter.frequency.exponentialRampToValueAtTime(70, currentTime + seconds);
    },
    /** Chegou: três notas do próprio lugar, e a música dele começa. */
    land() {
      quiet = false;
      const now = desk.now;
      if (!now || !spot) return;
      [0, 2, 4].forEach((step, at) => note(pitchOf(spot!.song, step) + 12, now.audio.currentTime + 0.05 + at * 0.1, 0.9, 30));
    },
  };
}
