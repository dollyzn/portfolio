import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { hasMidi, openMidi, type Midi, type MidiState } from "@/lab/senses/midi";

const never = () => () => {};

/** O teclado de verdade, por cabo ou Bluetooth. `able` é falso onde o navegador não sabe falar com um. */
export function useMidi(hear: { onNote(note: number, force: number): void; onPedal(down: boolean): void }) {
  const able = useSyncExternalStore(never, hasMidi, () => false);
  const [state, setState] = useState<MidiState>("off");
  const midi = useRef<Midi | null>(null);
  const onNote = useEffectEvent(hear.onNote);
  const onPedal = useEffectEvent(hear.onPedal);
  const ear = useRef<Omit<Parameters<typeof openMidi>[0], "onCount">>({ onNote() {}, onPedal() {} });
  useEffect(() => {
    ear.current = { onNote: (note, force) => onNote(note, force), onPedal: (down) => onPedal(down) };
    return () => {
      midi.current?.stop();
      midi.current = null;
    };
  }, []);
  const start = async () => {
    setState("asking");
    try {
      midi.current?.stop();
      midi.current = await openMidi({
        onNote: (note, force) => ear.current.onNote(note, force),
        onPedal: (down) => ear.current.onPedal(down),
        onCount: (count) => setState(count ? "on" : "none"),
      });
    } catch {
      setState("denied");
    }
  };
  const stop = () => {
    midi.current?.stop();
    midi.current = null;
    setState("off");
  };
  return { able, state, start: () => void start(), stop };
}
