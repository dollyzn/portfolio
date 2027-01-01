import { createBank } from "../audio/bank";
import { playClip } from "../audio/clips";
import { createClock } from "../audio/clock";
import { knock } from "../audio/club";
import { createDesk } from "../audio/desk";
import { createPiano, type Piano } from "../audio/piano";
import { FLOOR, noteOf, type Fall, type Tile } from "./path";
import { STEP } from "./table";

/** Osso batendo em osso, e a peça que pousa na mesa. */
const CLACKS = {
  clack: knock([[2650, 1, 0.012], [4100, 0.6, 0.008], [1480, 0.5, 0.016]], { noise: 0.35, long: 0.09 }),
  set: knock([[760, 1, 0.02], [1900, 0.4, 0.01]], { noise: 0.2, long: 0.1 }),
};

export function createClatter({ onEnd }: { /** A última peça caiu. */ onEnd(): void }) {
  const desk = createDesk({ volume: 3.2, limitAt: -12, room: 2, wet: 0.42 });
  let gone = false;
  let kit: Record<keyof typeof CLACKS, AudioBuffer> | null = null;
  void createBank(CLACKS, { live: () => !gone }).then((ready) => (kit = ready));
  let strings: Map<string, AudioBuffer> | null = null;
  let piano: Piano | null = null;
  let plan: { falls: readonly Fall[]; from: number; clock: ReturnType<typeof createClock>; end: number } | null = null;

  const wake = () => {
    const { audio, out, room } = desk.wake();
    if (!piano && strings) {
      piano = createPiano({ audio, out }, strings, { most: matchMedia("(pointer: coarse)").matches ? 22 : 36 });
      piano.out.connect(room);
    }
    return { audio, out };
  };
  const quiet = () => {
    plan?.clock.stop();
    plan = null;
    piano?.pedal(false);
  };
  return {
    wake: () => void wake(),
    give: (ready: Map<string, AudioBuffer>) => void (strings = ready),
    /** Uma peça foi posta na mesa. */
    set(count: number) {
      const now = desk.now;
      if (!now || !kit) return;
      for (let at = 0; at < Math.min(3, count); at++) playClip(now.audio, kit.set, now.out, now.audio.currentTime + 0.01 + at * 0.03, 0.05, 0.94 + Math.random() * 0.14);
    },
    play(tiles: readonly Tile[], falls: readonly Fall[]) {
      quiet();
      const { audio, out } = wake();
      const from = audio.currentTime + 0.05;
      const end = falls[falls.length - 1].at;
      let next = 0;
      let bar = 0;
      piano?.pedal(true);
      const clock = createClock(audio, (until) => {
        while (next < falls.length && from + falls[next].at * STEP < until) {
          const { tile, at } = falls[next++];
          const { degree, gap, x, high } = tiles[tile];
          const time = from + at * STEP;
          // Peça longe da outra cai com mais embalo, e soa mais forte.
          const force = Math.min(0.72, 0.3 + gap * 0.09 + (at % 4 === 0 ? 0.08 : 0));
          piano?.strike(noteOf(degree), force, time);
          if (kit) {
            const seat = audio.createStereoPanner();
            seat.pan.value = Math.max(-0.7, Math.min(0.7, x / 12));
            seat.connect(out);
            // Em cima da madeira, o mesmo toque soa mais oco.
            playClip(audio, kit.clack, seat, time, 0.05 + gap * 0.02, (0.92 + ((degree * 7) % 11) / 60) * (high ? 0.66 : 1));
            setTimeout(() => seat.disconnect(), (time - audio.currentTime) * 1000 + 400);
          }
        }
        // Embaixo, um acorde aberto a cada compasso: o pedal troca com ele.
        while (bar * 16 <= end && from + bar * 16 * STEP < until) {
          const time = from + bar * 16 * STEP;
          FLOOR[bar % FLOOR.length].forEach((note, index) => piano?.play(note, index ? 0.3 : 0.42, time + index * 0.02, 15 * STEP));
          bar++;
        }
        if (plan && audio.currentTime > from + (end + 9) * STEP) {
          quiet();
          onEnd();
        }
      });
      plan = { falls, from, clock, end };
    },
    /** Em que semicolcheia a queda está para quem ouve. */
    get beat() {
      const audio = desk.now?.audio;
      return plan && audio ? (audio.currentTime - (audio.outputLatency || audio.baseLatency || 0) - plan.from) / STEP : null;
    },
    get busy() {
      return !!plan;
    },
    hush() {
      quiet();
      piano?.hush(0.3);
    },
    stop() {
      gone = true;
      quiet();
      desk.stop();
    },
  };
}
export type Clatter = ReturnType<typeof createClatter>;
