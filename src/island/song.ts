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
/** As notas graves por baixo da escada, uma a cada oito, e a que pede a volta para o Dó da música. */
const ROOTS = [48, 45, 53, 55];
/** O passo entre as notas, em segundos, seja qual for o dia ou a velocidade. */
const BEAT = 0.12;
/** Daqui até o fim do filme elas desaceleram, até o andamento da música. */
const SLOW = 0.6;
/** Depois do filme a escada vira o dedilhado da música: um acorde por compasso, cada vez com menos notas. */
const TAIL = [[72, 76, 72, 67], [71, 74, 71, 67], [69, 72, 69, 65]];
const TAIL_STEPS = TAIL.length * 16;
const gapAt = (step: number) => (step < 8 ? 1 : step < 24 ? 2 : 4);

/** Vindo do filme, a música entra na altura das notas dele e cresce, nestes segundos. Sozinha, ela parte do silêncio. */
const LEVEL = 0.5;
const GROW = 6;
const ARRIVE = 3;
const LEAVE = 0.8;
/** Quanto fica marcado antes da hora, em segundos: o ritmo não depende dos quadros da cena. */
const AHEAD = 0.45;
/** O volume próprio do tema de blocos: a escada usa o mesmo, por ser o mesmo piano. */
const GAIN = 2;

/** Antes de um clique o navegador não toca nada, e reclama de quem tenta. */
const allowed = () => navigator.userActivation?.hasBeenActive ?? true;

/**
 * O som da ilha é uma peça só, no mesmo piano: uma escada de notas sobe com o ano, desacelera,
 * vira o dedilhado do tema de blocos e some por baixo dele.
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
  /** `at` é a hora da próxima nota da escada: o primeiro compasso cai nela. */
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
  /** O passo dentro do dedilhado do fim. `null` enquanto o filme passa. */
  let tail: number | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;

  const halt = () => {
    clearInterval(timer);
    timer = undefined;
    tail = null;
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
      if (tail === null) {
        const loud = 0.026 + Math.sin(part * Math.PI * 0.6) * 0.016;
        if (taste.sound) {
          piano.keys(pitchOf(Math.floor(part * CLIMB) + RIPPLE[count % RIPPLE.length]), next, loud, 1.3 + late * 0.9);
          if (count % 8 === 0) piano.keys(late > 0.6 ? 55 : ROOTS[(count / 8) % ROOTS.length], next, loud * 0.9, 2.6);
        }
        next += BEAT + (BLOCKS_STEP - BEAT) * late;
        count++;
        continue;
      }
      if (tail >= TAIL_STEPS) {
        // Sem a música, a peça termina aqui, em Dó.
        if (taste.sound && !taste.music) for (const pitch of [48, 60, 67]) piano.keys(pitch, next, 0.03, 3);
        return halt();
      }
      const chord = TAIL[Math.floor(tail / 16)];
      const gap = gapAt(tail);
      if (taste.sound) piano.keys(chord[(tail / gap) % chord.length], next, 0.038 * (1 - tail / TAIL_STEPS) ** 0.8 + 0.002, 2.3);
      next += gap * BLOCKS_STEP;
      tail += gap;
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
      if (timer && tail === null) return;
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
      const filming = timer !== undefined && tail === null;
      if (!whole) return halt();
      if (wanted) return;
      wanted = true;
      if (!filming || !next || !allowed()) {
        halt();
        return enter();
      }
      tail = 0;
      next = Math.max(next, sound.stage().audio.currentTime + 0.05);
      enter(next);
      play();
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
