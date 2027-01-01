export type Midi = { stop(): void };
export type MidiState = "off" | "asking" | "on" | "none" | "denied";
type Ear = {
  /** `force` de 0 a 1; zero é soltar. */
  onNote(note: number, force: number): void;
  onPedal(down: boolean): void;
  /** Chamado quando um teclado entra ou sai do cabo. */
  onCount(count: number): void;
};

export const hasMidi = () => typeof navigator !== "undefined" && "requestMIDIAccess" in navigator;

/** Lê uma mensagem crua. Muitos teclados soltam a nota mandando força zero. */
export function readMidi(data: ArrayLike<number>): { note: number; force: number } | { pedal: boolean } | null {
  const kind = data[0] & 0xf0;
  if (kind === 0x90 || kind === 0x80) return { note: data[1], force: kind === 0x80 ? 0 : data[2] / 127 };
  if (kind === 0xb0 && data[1] === 64) return { pedal: data[2] >= 64 };
  return null;
}

/** Liga os teclados que estão no cabo agora e os que chegarem depois. Só depois de um clique. */
export async function openMidi({ onNote, onPedal, onCount }: Ear): Promise<Midi> {
  const access = await navigator.requestMIDIAccess({ sysex: false });
  const hear = ({ data }: MIDIMessageEvent) => {
    const told = data && readMidi(data);
    if (!told) return;
    if ("pedal" in told) onPedal(told.pedal);
    else onNote(told.note, told.force);
  };
  const tie = () => {
    const inputs = [...access.inputs.values()].filter(({ state }) => state === "connected");
    for (const input of inputs) input.onmidimessage = hear;
    onCount(inputs.length);
  };
  access.onstatechange = tie;
  tie();
  return {
    stop() {
      access.onstatechange = null;
      for (const input of access.inputs.values()) {
        input.onmidimessage = null;
        void input.close();
      }
    },
  };
}
