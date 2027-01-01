import type { createSpeaker } from "../audio/speaker";

/** O som da esferográfica no papel: um chiado que segue a velocidade da mão e raspa mais nas curvas. */
export function createScratch(speaker: ReturnType<typeof createSpeaker>) {
  let voice: { audio: AudioContext; body: GainNode; edge: GainNode; tone: BiquadFilterNode; source: AudioBufferSourceNode } | null = null;
  return {
    /** Chamar dentro de um clique. */
    wake() {
      const { audio, out } = speaker.wake();
      if (voice) return;
      const buffer = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate);
      const data = buffer.getChannelData(0);
      // As fibras do papel: o chiado não é liso, ele tropeça.
      let fibre = 0;
      for (let at = 0; at < data.length; at++) {
        if (at % 90 === 0) fibre += (0.35 + Math.random() * 0.65 - fibre) * 0.6;
        data[at] = (Math.random() * 2 - 1) * fibre * Math.min(1, at / 900, (data.length - at) / 900);
      }
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const [body, edge] = [audio.createGain(), audio.createGain()];
      body.gain.value = edge.gain.value = 0;
      const tone = audio.createBiquadFilter();
      tone.type = "bandpass";
      tone.frequency.value = 2300;
      tone.Q.value = 0.8;
      const high = audio.createBiquadFilter();
      high.type = "highpass";
      high.frequency.value = 4200;
      source.connect(tone).connect(body).connect(out);
      source.connect(high).connect(edge).connect(out);
      source.start();
      voice = { audio, body, edge, tone, source };
    },
    move(speed: number, turn: number) {
      if (!voice) return;
      const at = voice.audio.currentTime;
      const push = Math.min(1, speed / 3.5);
      const bend = Math.min(1, Math.min(turn, Math.PI * 2 - turn) * 0.8);
      voice.body.gain.setTargetAtTime(push * (0.34 + bend * 0.34), at, 0.025);
      voice.edge.gain.setTargetAtTime(push * (0.03 + bend * 0.11), at, 0.018);
      voice.tone.frequency.setTargetAtTime(1500 + push * 1500 + bend * 900, at, 0.03);
    },
    stop: () => voice?.source.stop(),
  };
}
