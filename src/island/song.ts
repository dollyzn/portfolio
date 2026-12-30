import { createMusic } from "@/aim/music";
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
/** O passo entre as notas, em segundos. É sempre o mesmo, seja qual for o dia ou a velocidade. */
const BEAT = 0.12;
/** O acorde em que a música começa, desacelerando até ela. */
const LANDING = [[72, 0.1], [67, 0.26], [64, 0.46], [60, 0.72]] as const;
/** A música chega aos poucos, em segundos. */
const ARRIVE = 3;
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

  const glide = (to: number, seconds: number) => {
    if (!fade) return;
    const now = fade.context.currentTime;
    fade.gain.cancelScheduledValues(now);
    fade.gain.setValueAtTime(fade.gain.value, now);
    fade.gain.linearRampToValueAtTime(to, now + seconds);
  };
  const enter = () => {
    if (inside || !wanted || !taste.music || !allowed()) return;
    inside = true;
    clearTimeout(resting);
    // Volta ao primeiro compasso: é ele que continua o acorde do filme.
    music.setTrack("sala");
    music.setTrack("blocos");
    music.setEnabled(true);
    music.begin();
    glide(1, ARRIVE);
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
    while (next < now + 0.45) {
      const side = Math.sin(count * 0.35) * 0.45;
      // Cresce até o meio do ano e recua no fim, para a música ter lugar.
      sound.note(pitchOf(Math.floor(part * CLIMB) + RIPPLE[count % RIPPLE.length]), 0.024 + Math.sin(part * Math.PI) * 0.02, side, next - now);
      if (count % 4 === 0) sound.settle(side);
      next += BEAT;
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
      if (filming && allowed()) for (const [pitch, wait] of LANDING) sound.note(pitch, 0.032, 0, wait);
      enter();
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
