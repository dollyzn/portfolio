import { hall } from "./hall";
import { createSpeaker, type Out } from "./speaker";
import { createTransport, type Transport } from "./transport";
import { onStrain } from "./vitals";

type Options = {
  volume?: number;
  limitAt?: number;
  /** Fila de som maior, para quem só toca sozinho. Quem responde ao dedo precisa da curta. */
  roomy?: boolean;
  /** Quanto dura a sala, em segundos. No celular ela encolhe. */
  room?: number;
  wet?: number;
};

/**
 * A mesa que todo experimento musical usa: saída com limite e mudo, sala, compasso e
 * limpeza. `stop` desfaz tudo, tocando ou não.
 */
export function createDesk({ volume = 0.8, limitAt = -10, roomy = false, room: seconds = 1.8, wet = 0.4 }: Options = {}) {
  const speaker = createSpeaker(volume, limitAt, { roomy });
  let place: (Out & { room: ConvolverNode; wet: GainNode }) | null = null;
  let transport: Transport | null = null;
  let strains = 0;
  const off = onStrain(() => {
    // O desenho já cedeu nas duas primeiras. A sala é a peça de som mais cara: sai antes de a música falhar.
    if (++strains !== 3 || !place) return;
    const { room, wet, audio } = place;
    wet.gain.setTargetAtTime(0, audio.currentTime, 0.2);
    setTimeout(() => room.disconnect(), 1500);
  });
  return {
    speaker,
    /** Chamar dentro de um clique, toque ou tecla. */
    wake() {
      const { audio, out } = speaker.wake();
      place ??= { audio, out, ...hall({ audio, out }, matchMedia("(pointer: coarse)").matches ? Math.min(1.3, seconds) : seconds, wet) };
      return place;
    },
    /** Vazio até a primeira ação. */
    get now() {
      return speaker.now ? place : null;
    },
    get transport() {
      return transport;
    },
    /** Começa o compasso. Só existe um por vez. */
    run(options: Parameters<typeof createTransport>[1]) {
      transport?.stop();
      return (transport = createTransport(this.wake().audio, options));
    },
    rest() {
      transport?.stop();
      transport = null;
    },
    stop() {
      transport?.stop();
      transport = null;
      off();
      speaker.stop();
      place = null;
    },
  };
}
export type Desk = ReturnType<typeof createDesk>;
