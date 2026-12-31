/** Quadros por conta. Uma engasgada solta não derruba a qualidade: precisa ser constante. */
const WINDOW = 45;
/** Acima disto, em ms por quadro, a animação já parece lenta. 60 fps dá 16,7. */
const SLOW = 22;
/** Pausas maiores vêm de fora: aba trocada, janela arrastada. */
const PAUSE = 250;

/** Vigia o ritmo e avisa quando é hora de desenhar menos. Só desce: subir e descer sem parar chamaria mais atenção. */
export function createGovernor(levels: number) {
  let level = 0;
  let frames = 0;
  let sum = 0;
  return {
    get level() {
      return level;
    },
    /** `true` quando o nível acabou de cair. */
    feed(ms: number) {
      if (ms > PAUSE) return false;
      sum += ms;
      if (++frames < WINDOW) return false;
      const slow = sum / frames > SLOW;
      frames = sum = 0;
      if (!slow || level >= levels - 1) return false;
      level++;
      return true;
    },
  };
}
