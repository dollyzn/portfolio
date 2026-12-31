import type { Speaker } from "./speaker";

/** O cabeçalho de um WAV de 16 bits, para amostras que já estão prontas. */
export function headOf(bytes: number, rate: number, channels = 2) {
  const view = new DataView(new ArrayBuffer(44));
  const word = (at: number, text: string) => [...text].forEach((letter, index) => view.setUint8(at + index, letter.charCodeAt(0)));
  word(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, bytes, true);
  return view.buffer;
}

/** Grava o que sai da caixa, só neste aparelho. `stop` devolve um arquivo WAV. */
export async function startTape(speaker: Speaker) {
  const { audio } = speaker.wake();
  await audio.audioWorklet.addModule("/lab/gravador.js");
  const node = new AudioWorkletNode(audio, "gravador", { numberOfOutputs: 0, channelCount: 2, channelCountMode: "explicit" });
  const packs: Int16Array<ArrayBuffer>[] = [];
  let done: (() => void) | null = null;
  node.port.onmessage = ({ data }: MessageEvent<{ pack?: Int16Array<ArrayBuffer>; last?: Int16Array<ArrayBuffer> }>) => {
    if (data.pack) packs.push(data.pack);
    if (!data.last) return;
    packs.push(data.last);
    done?.();
  };
  const end = speaker.end!;
  end.connect(node);
  const began = audio.currentTime;
  return {
    get seconds() {
      return audio.currentTime - began;
    },
    async stop() {
      await new Promise<void>((ready) => {
        done = ready;
        node.port.postMessage(0);
        // Aba suspensa não responde: o que já chegou basta.
        setTimeout(ready, 600);
      });
      try {
        end.disconnect(node);
      } catch {}
      const bytes = packs.reduce((sum, pack) => sum + pack.byteLength, 0);
      return new Blob([headOf(bytes, audio.sampleRate), ...packs], { type: "audio/wav" });
    },
  };
}
export type Tape = Awaited<ReturnType<typeof startTape>>;
