import { createClock } from "../audio/clock";
import type { Desk } from "../audio/desk";
import { createPiano, type Piano } from "../audio/piano";
import { answer, createMemory, greeting, MANNERS, moodOf, opener, waitOf, type Mood, type Said } from "./mind";

export type Turn = "idle" | "you" | "thinking" | "him";
type Tell = {
  /** Uma linha nova: sua, ou a dele puxando assunto. */
  onOpen(who: "you" | "him"): void;
  onNote(who: "you" | "him", note: Said, index: number): void;
  /** Ele decidiu o que dizer: o desenho já sabe que tamanho a linha vai ter. */
  onReply(notes: readonly Said[], mood: Mood): void;
  onTurn(turn: Turn, mood: Mood | null): void;
};
/** Quanto ele espera calado antes de puxar assunto, em segundos. */
const SHY = 11;

/** As duas mãos ao piano: a sua e a dele. Quem fala, o outro escuta. */
export function createTalk(desk: Desk, strings: Map<string, AudioBuffer>, { onOpen, onNote, onReply, onTurn }: Tell) {
  const memory = createMemory();
  let mine: Piano | null = null;
  let his: Piano | null = null;
  let turn: Turn = "idle";
  let said: Said[] = [];
  let start = 0;
  let quiet = 0;
  let held = 0;
  let wish: Mood | null = null;
  let clock: ReturnType<typeof createClock> | null = null;
  let plan: { notes: Said[]; from: number; next: number; shown: number } | null = null;
  let nudged = false;

  const wake = () => {
    const { audio, out, room } = desk.wake();
    if (!mine) {
      mine = createPiano({ audio, out }, strings, { most: 24 });
      mine.out.connect(room);
      // Ele está do outro lado da sala: um pouco mais longe e mais molhado.
      const far = audio.createGain();
      far.gain.value = 0.85;
      far.connect(out);
      const wet = audio.createGain();
      wet.gain.value = 1.5;
      wet.connect(room);
      his = createPiano({ audio, out: far }, strings, { most: 24 });
      his.out.connect(wet);
    }
    return audio;
  };
  const go = (to: Turn, mood: Mood | null = null) => {
    turn = to;
    onTurn(to, mood);
  };
  const silence = () => {
    clock?.stop();
    clock = null;
    plan = null;
    his?.pedal(false);
    his?.hush(0.18);
  };
  const speak = (notes: Said[], mood: Mood, audio: AudioContext) => {
    const one = { notes, from: audio.currentTime + 0.06, next: 0, shown: 0 };
    plan = one;
    onReply(notes, mood);
    his!.pedal(MANNERS[mood].pedal);
    clock?.stop();
    clock = createClock(audio, (until) => {
      while (one.next < notes.length && one.from + notes[one.next].at < until) {
        const { note, at, long, force } = notes[one.next++];
        his!.play(note, force, one.from + at, long);
      }
    });
    go("him", mood);
  };

  return {
    memory,
    get turn() {
      return turn;
    },
    /** Vazio deixa o humor seguir o seu jeito de tocar. */
    set mood(next: Mood | null) {
      wish = next;
    },
    strike(note: number, force: number) {
      const audio = wake();
      if (turn !== "you") {
        // Você falou por cima: ele para e escuta.
        if (turn === "him") silence();
        said = [];
        start = audio.currentTime;
        onOpen("you");
        go("you");
      }
      mine!.strike(note, force);
      const one = { note, at: audio.currentTime - start, long: 0.12, force };
      said.push(one);
      held++;
      quiet = 0;
      nudged = false;
      onNote("you", one, said.length - 1);
      return one;
    },
    /** Ele fala primeiro, se o navegador já deixa tocar. Com a pessoa falando, não interrompe. */
    greet() {
      if (turn !== "idle" || said.length) return;
      const audio = wake();
      onOpen("him");
      speak(greeting(), "tender", audio);
    },
    release(one: Said) {
      held = Math.max(0, held - 1);
      quiet = 0;
      mine?.release(one.note);
      one.long = Math.max(0.09, (desk.now?.audio.currentTime ?? start) - start - one.at);
    },
    pedal: (down: boolean) => mine?.pedal(down),
    /** Chamar a cada quadro. */
    tick(seconds: number) {
      const audio = desk.now?.audio;
      if (!audio) return;
      quiet += seconds;
      if (turn === "you" && !held) {
        const wait = waitOf(said);
        // Uma nota só pode ser um engano: ele espera mais.
        if (quiet > (said.length === 1 ? wait * 1.6 : wait)) {
          memory.learn(said);
          quiet = 0;
          go("thinking", wish ?? moodOf(said));
        }
      } else if (turn === "thinking" && quiet > 0.38) {
        const mood = wish ?? moodOf(said);
        speak(answer(said, mood, memory), mood, audio);
      } else if (turn === "him" && plan) {
        const heard = audio.currentTime - (audio.outputLatency || audio.baseLatency || 0) - plan.from;
        while (plan.shown < plan.notes.length && plan.notes[plan.shown].at <= heard) onNote("him", plan.notes[plan.shown], plan.shown++);
        const last = plan.notes[plan.notes.length - 1];
        if (heard > last.at + Math.min(0.7, last.long)) {
          clock?.stop();
          clock = plan = null;
          his!.pedal(false);
          quiet = 0;
          go("idle");
        }
      } else if (turn === "idle" && !nudged && quiet > SHY && said.length) {
        nudged = true;
        onOpen("him");
        speak(opener(memory), "curious", audio);
      }
    },
    /** O instante da linha que está sendo escrita, em segundos desde a primeira nota dela. */
    get time() {
      const audio = desk.now?.audio;
      if (!audio) return 0;
      return plan ? audio.currentTime - plan.from : audio.currentTime - start;
    },
    forget() {
      silence();
      said = [];
      quiet = 0;
      go("idle");
    },
    stop: silence,
  };
}
export type Talk = ReturnType<typeof createTalk>;
