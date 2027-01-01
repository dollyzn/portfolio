import { onStrain, vitals } from "./audio/vitals";
import { createGovernor, tooSoon } from "./quality";

/** O maior passo, em segundos: depois de uma pausa, nada dá um salto. */
const LEAP = 1 / 20;

type Loop = {
  step(seconds: number, now: number): void;
  /** Quantos níveis de qualidade existem, e o que fazer quando um cai. */
  levels?: number;
  onLevel?(level: number): void;
  /** O quadro é caro: em tela rápida, calcula um sim, um não. Em celular, todos são assim, para sobrar máquina para o som e bateria. */
  heavy?: boolean;
};

/** O relógio de um experimento. Para com a aba escondida e desce a qualidade em aparelho lento. */
export function createLoop({ step, levels = 1, onLevel, heavy }: Loop) {
  const spare = heavy || matchMedia("(pointer: coarse)").matches;
  const governor = createGovernor(levels);
  let frame = 0;
  let last = 0;
  let stopped = false;
  // Som engasgando pede um desenho mais leve antes de qualquer coisa.
  // Os primeiros instantes são a tela abrindo, e não o ritmo do aparelho.
  let free = 0;
  const unstrain = onStrain(() => governor.drop() && onLevel?.(governor.level));
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const passed = last ? now - last : 0;
    if (spare && tooSoon(passed)) return;
    last = now;
    step(Math.min(LEAP, passed / 1000), now);
    if (now > free && governor.feed(passed)) onLevel?.(governor.level);
    vitals.level = governor.level;
  };
  const play = () => {
    cancelAnimationFrame(frame);
    frame = last = 0;
    if (!document.hidden && !stopped) frame = requestAnimationFrame(tick);
  };
  document.addEventListener("visibilitychange", play);
  play();
  return {
    /** Vem aí um trabalho pesado e passageiro: o ritmo só volta a contar depois. */
    excuse: (ms: number) => void (free = performance.now() + ms),
    stop() {
      stopped = true;
      unstrain();
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", play);
    },
  };
}

/** Chama na hora e a cada mudança de tamanho. Devolve como parar. */
export function onSize(host: HTMLElement, change: (width: number, height: number) => void) {
  let size = "";
  const measure = () => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height || size === `${width}x${height}`) return;
    size = `${width}x${height}`;
    change(width, height);
  };
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(host);
  return () => observer.disconnect();
}
