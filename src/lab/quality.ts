/** Quadros por conta. Uma engasgada solta não derruba a qualidade: precisa ser constante. */
const WINDOW = 45;
/** Acima disto, em ms por quadro, a animação já parece lenta. 60 fps dá 16,7. */
const SLOW = 22;
/** Pausas maiores vêm de fora: aba trocada, janela arrastada. */
const PAUSE = 250;
/** Mas várias seguidas são o próprio aparelho, que não dá conta. */
const STUCK = 4;

/** Bem acima do limite não precisa de prova longa: poucos quadros assim já bastam. */
const AWFUL = { ms: 60, frames: 8 };

/** Um quadro mais curto do que isto, em ms, pode ser pulado: 120 Hz vira 60, 144 vira 72, e 90 Hz ou menos fica como está. */
const SOON = 9.5;
export const tooSoon = (passed: number) => passed > 0 && passed < SOON;

/** Vigia o ritmo e avisa quando é hora de desenhar menos. Só desce: subir e descer sem parar chamaria mais atenção. */
export function createGovernor(levels: number) {
  let level = 0;
  let frames = 0;
  let sum = 0;
  let stuck = 0;
  const drop = () => {
    frames = sum = stuck = 0;
    if (level >= levels - 1) return false;
    level++;
    return true;
  };
  return {
    get level() {
      return level;
    },
    /** Desce um nível agora, a pedido. */
    drop,
    /** `true` quando o nível acabou de cair. */
    feed(ms: number) {
      if (ms > PAUSE) return ++stuck >= STUCK && drop();
      stuck = 0;
      sum += ms;
      frames++;
      if (frames >= AWFUL.frames && sum / frames > AWFUL.ms) return drop();
      if (frames < WINDOW) return false;
      if (sum / frames > SLOW) return drop();
      frames = sum = 0;
      return false;
    },
  };
}
