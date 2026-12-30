import { BLOCKS_STEP, createBand, createMusic } from "@/aim/music";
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
/** As notas graves por baixo da escada, uma a cada oito. */
const ROOTS = [48, 45, 53, 55];
/** O passo entre as notas, em segundos, seja qual for o dia ou a velocidade. */
const BEAT = 0.12;
/** Daqui até o fim do filme elas caem no andamento da música. */
const SLOW = 0.55;
/** Onde o ano soa mais alto: até aqui o som cresce, e daqui em diante vai baixando. */
const CREST = 0.4;
const swell = (part: number) => (part < CREST ? 0.016 + Math.sin((part / CREST) * (Math.PI / 2)) * 0.028 : 0.044 - Math.sin(((part - CREST) / (1 - CREST)) * (Math.PI / 2)) * 0.02);
/**
 * O fim da escada, em passos do tema: sobe alegre em Dó maior e volta para o Mi que abre a melodia.
 * As notas de baixo dão os acordes de Fá e Sol, que levam ao Dó do primeiro compasso.
 */
const CODA = [[0, 72, 0.025], [1, 74, 0.027], [2, 76, 0.029], [3, 79, 0.031], [4, 81, 0.032], [4, 72, 0.018], [6, 79, 0.029], [6, 71, 0.017]] as const;
const CODA_STEPS = 8;
/** Vindo do filme, a música começa baixinho e cresce, nestes segundos. Sozinha, ela parte do silêncio. */
const LEVEL = 0.36;
const GROW = 5;
const ARRIVE = 3;
const LEAVE = 0.8;
/** Quanto fica marcado antes da hora, em segundos: o ritmo não depende dos quadros da cena. */
const AHEAD = 0.45;
/** O volume próprio do tema de blocos: a escada usa o mesmo, por ser o mesmo piano. */
const GAIN = 2;

/** Antes de um clique o navegador não toca nada, e reclama de quem tenta. */
const allowed = () => navigator.userActivation?.hasBeenActive ?? true;

/**
 * O som da ilha é uma peça só, no mesmo piano: uma escada de notas sobe com o ano, cai no andamento
 * do tema de blocos enquanto baixa, e uma volta alegre no tom dele entrega a melodia.
 */
export function createSong(first: Taste) {
  const sound = createSound();
  let taste = first;
  let wanted = false;
  let inside = false;
  let fade: GainNode | null = null;
  let resting: ReturnType<typeof setTimeout> | undefined;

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
  /** `at` é a hora em que viria a próxima nota da escada: o primeiro compasso cai nela. */
  const enter = (at?: number) => {
    if (inside || !wanted || !taste.music || !allowed()) return;
    inside = true;
    clearTimeout(resting);
    music.enter(at ?? sound.mix().audio.currentTime + 0.1);
    if (at) glide(1, GROW, LEVEL);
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

  // ── A escada ───────────────────────────────────────────────
  let piano: ReturnType<typeof createBand> | null = null;
  /** Quanto do ano já passou, quantas notas já tocaram e a hora da próxima, no relógio do som. */
  let part = 0;
  let count = 0;
  let next = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const halt = () => {
    clearInterval(timer);
    timer = undefined;
  };
  const play = () => {
    if (!allowed()) return;
    const { audio, music: out } = sound.stage();
    if (audio.state !== "running") return;
    if (!piano) {
      piano = createBand({ audio, music: out });
      piano.set("play", GAIN, true);
    }
    const now = audio.currentTime;
    if (next < now) next = now + 0.05;
    const late = Math.min(1, Math.max(0, (part - SLOW) / (1 - SLOW)));
    while (next < now + AHEAD) {
      if (taste.sound) {
        const loud = swell(part);
        piano.keys(pitchOf(Math.floor(part * CLIMB) + RIPPLE[count % RIPPLE.length]), next, loud, 1.4);
        if (count % 8 === 0 && late < 0.5) piano.keys(ROOTS[(count / 8) % ROOTS.length], next, loud * 0.9, 2.2);
      }
      next += BEAT + (BLOCKS_STEP - BEAT) * late;
      count++;
    }
  };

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

  return {
    apply,
    /** O filme está passando. `share` é quanto do tempo dele já foi, de 0 a 1. */
    film(share: number) {
      part = share;
      if (timer) return;
      halt();
      if (wanted) {
        wanted = false;
        leave();
      }
      count = next = 0;
      timer = setInterval(play, 60);
      play();
    },
    /** O filme parou. Com o ano completo, a música entra. */
    rest(whole: boolean) {
      const filming = timer !== undefined;
      halt();
      if (!whole || wanted) return;
      wanted = true;
      if (!filming || !piano || !next) return enter();
      const at = Math.max(next, sound.mix().audio.currentTime + 0.05);
      if (taste.sound) for (const [step, pitch, loud] of CODA) piano.keys(pitch, at + step * BLOCKS_STEP, loud, 1.5);
      enter(at + CODA_STEPS * BLOCKS_STEP);
    },
    dispose() {
      listening.abort();
      clearTimeout(resting);
      halt();
      glide(0, 0.3);
      piano?.set("off");
      setTimeout(() => {
        music.dispose();
        sound.dispose();
      }, 350);
    },
  };
}
export type Song = ReturnType<typeof createSong>;
