import { trouble, vitals } from "./vitals.ts";

/** De quanto em quanto a agenda acorda, em ms. */
const BEAT = 40;
/** A menor e a maior folga, em segundos. */
const NEAR = 0.2;
const FAR = 0.9;

/** Quanto marcar adiante: o pior atraso recente, com sobra. Tela travada não pode virar buraco no som. */
export function createSlack() {
  let worst = 0;
  return (gap: number) => {
    worst = Math.max(gap, worst * 0.985);
    return Math.min(FAR, Math.max(NEAR, worst * 2 + 0.1));
  };
}

/**
 * A agenda da música. Roda em um relógio próprio, separado do desenho, e pede as notas
 * com antecedência. `fill` marca tudo que começa antes de `until`.
 */
export function createClock(audio: AudioContext, fill: (until: number, now: number) => void) {
  const slack = createSlack();
  let last = performance.now();
  const turn = () => {
    const at = performance.now();
    const gap = (at - last) / 1000;
    last = at;
    if (audio.state !== "running") return;
    const ahead = slack(gap);
    vitals.ahead = ahead * 1000;
    vitals.timer = Math.max(vitals.timer, gap * 1000 - BEAT);
    fill(audio.currentTime + ahead, audio.currentTime);
  };
  const id = setInterval(turn, BEAT);
  turn();
  return { turn, stop: () => clearInterval(id) };
}

/** Uma nota nunca começa no passado: ali a onda entraria cortada, com um estalo. */
export function inTime(audio: BaseAudioContext, at: number) {
  const soonest = audio.currentTime + 0.005;
  if (at < soonest - 0.02) trouble("late", (soonest - at) * 1000);
  return Math.max(at, soonest);
}
