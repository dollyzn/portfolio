import { BLOCKS_BRIDGE, BLOCKS_STEP, createMusic } from "@/aim/music";
import type { Progress } from "@/aim/progress";
import { createSound } from "@/aim/sound";

/** Os mesmos ajustes do treino de mira: quem desligou lá não ouve aqui. */
export type Taste = Pick<Progress, "sound" | "music" | "soundVolume" | "musicVolume">;

/** Escala de cinco notas, no tom do tema de blocos: qualquer uma combina com a anterior e com a música do fim. */
const SCALE = [0, 2, 5, 7, 9];
const pitchOf = (step: number) => 55 + Math.floor(step / SCALE.length) * 12 + SCALE[step % SCALE.length];
/** Quantos degraus o ano inteiro sobe, e a onda pequena em volta deles. Para onde a melodia da música começa. */
const CLIMB = 7;
const RIPPLE = [0, 2, 1, 3];
/** O passo entre as notas, em segundos, seja qual for o dia ou a velocidade. */
const BEAT = 0.12;
/** Daqui até o fim do filme elas desaceleram, até o andamento da música. */
const SLOW = 0.62;
/** A música chega aos poucos, em segundos. */
const ARRIVE = 3;
/** Vindo do filme, ela já entra na altura das notas dele, e cresce. */
const LEVEL = 0.42;
const GROW = 7;
const LEAVE = 0.8;

/** Antes de um clique o navegador não toca nada, e reclama de quem tenta. */
const allowed = () => navigator.userActivation?.hasBeenActive ?? true;

/** O som da ilha: uma escada de notas que sobe com o ano e, com ele completo, o tema calmo do cenário de blocos. */
export function createSong(first: Taste) {
  const sound = createSound();
  let taste = first;
  let wanted = false;
  let inside = false;
  let fade: GainNode | null = null;
  let resting: ReturnType<typeof setTimeout> | undefined;
  /** O filme: quanto do ano já passou, e a hora da próxima nota. */
  let part = 0;
  let count = 0;
  let next = 0;
  let steps: ReturnType<typeof setInterval> | undefined;

  const music = createMusic(
    () => {
      const { audio, music: out } = sound.mix();
      if (!fade) {
        fade = audio.createGain();
        fade.gain.value = 0;
        fade.connect(out);
      }
      return { audio, music: fade };
    },
    () => {},
  );
  music.setTrack("blocos");
  music.setLevel("play");
  music.setEnabled(false);

  const glide = (to: number, seconds: number, from = fade?.gain.value ?? 0) => {
    if (!fade) return;
    const now = fade.context.currentTime;
    fade.gain.cancelScheduledValues(now);
    fade.gain.setValueAtTime(from, now);
    fade.gain.linearRampToValueAtTime(to, now + seconds);
  };
  /** `wait` é a hora da próxima nota do filme: a música continua a frase a partir dela. */
  const enter = (wait?: number) => {
    if (inside || !wanted || !taste.music || !allowed()) return;
    inside = true;
    clearTimeout(resting);
    const bridge = wait !== undefined;
    music.enter(bridge ? Math.max(0.05, wait - sound.lag()) : 0.1, bridge);
    if (bridge) glide(1, GROW, LEVEL);
    else glide(1, ARRIVE);
  };
  const leave = () => {
    inside = false;
    glide(0, LEAVE);
    clearTimeout(resting);
    resting = setTimeout(() => music.setEnabled(false), LEAVE * 1000 + 100);
  };
  // Quem abriu a página direto ainda não clicou em nada: a música espera o primeiro toque.
  const listening = new AbortController();
  const wake = () => {
    enter();
    sound.wake();
  };
  for (const event of ["click", "keydown"]) document.addEventListener(event, wake, { signal: listening.signal });

  const apply = (next: Taste) => {
    const before = taste.music;
    taste = next;
    sound.setEnabled(next.sound);
    sound.setVolume(next.soundVolume, next.musicVolume);
    if (next.music === before) return;
    if (next.music) enter();
    else leave();
  };
  apply(first);

  /** Marca as notas um pouco antes da hora: o ritmo não depende dos quadros da cena. */
  const climb = () => {
    if (!allowed() || document.hidden) return;
    const now = performance.now() / 1000;
    if (next < now) next = now + 0.05;
    const late = Math.min(1, Math.max(0, (part - SLOW) / (1 - SLOW)));
    while (next < now + 0.45) {
      const side = Math.sin(count * 0.35) * 0.45 * (1 - late);
      sound.note(pitchOf(Math.floor(part * CLIMB) + RIPPLE[count % RIPPLE.length]), 0.026 + Math.sin(part * Math.PI * 0.6) * 0.016, side, next - now, 1.1 + late);
      if (count % 4 === 0) sound.settle(side);
      next += BEAT + (BLOCKS_STEP - BEAT) * late;
      count++;
    }
  };

  return {
    apply,
    /** O filme está passando. `share` é quanto do tempo dele já foi, de 0 a 1. */
    film(share: number) {
      part = share;
      if (steps) return;
      if (wanted) {
        wanted = false;
        leave();
      }
      next = 0;
      // A saída da música leva um instante para abrir: já deixa pronta.
      if (taste.music && allowed()) sound.mix();
      steps = setInterval(climb, 60);
    },
    /** O filme parou. Com o ano completo, a música entra. */
    rest(whole: boolean) {
      const filming = Boolean(steps);
      clearInterval(steps);
      steps = undefined;
      if (!whole || wanted) return;
      wanted = true;
      count = 0;
      if (!filming || !allowed()) return enter();
      const wait = Math.max(0.1, next - performance.now() / 1000);
      if (taste.music) return enter(wait);
      // Sem a música, a mesma frase termina sozinha, em Dó.
      for (const [step, pitch] of [...BLOCKS_BRIDGE, [16, 72], [16, 60]] as const) sound.note(pitch, 0.036, 0, wait + step * BLOCKS_STEP, 2);
    },
    dispose() {
      listening.abort();
      clearTimeout(resting);
      clearInterval(steps);
      glide(0, 0.3);
      setTimeout(() => {
        music.dispose();
        sound.dispose();
      }, 350);
    },
  };
}
export type Song = ReturnType<typeof createSong>;
