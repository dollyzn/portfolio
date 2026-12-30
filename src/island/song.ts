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
/** O filme anda no dobro da batida do tema, do primeiro dia ao último: por isso a música encaixa sem mudar de ritmo. */
const BEAT = BLOCKS_STEP / 2;
/** Notas da escada em meio compasso. Um acorde do acompanhamento dura isto. */
const HALF = 16;
/** Daqui em diante a escada toca metade das notas. */
const THIN = 0.6;
/** O ponto em que o ano soa mais alto: até aqui a escada cresce, e daqui em diante vai baixando. */
const CREST = 0.4;
const swell = (part: number) => (part < CREST ? 0.016 + Math.sin((part / CREST) * (Math.PI / 2)) * 0.028 : 0.044 - Math.sin(((part - CREST) / (1 - CREST)) * (Math.PI / 2)) * 0.034);
/** O acompanhamento da música, que já vem crescendo por baixo. Termina sempre em Sol, que pede o Dó do fim. */
const BED = [[48, 55, 64], [45, 52, 60], [53, 60, 64], [55, 59, 62]];
/** A última nota do filme é a mesma que abre a música. Ela soa sozinha por `PAUSE` passos, e a música começa. */
const LANDING = [[48, 0.042], [64, 0.02], [76, 0.044]] as const;
const PAUSE = 6;
/** Vindo do filme, a música começa na altura das notas dele e cresce, nestes segundos. Sozinha, ela parte do silêncio. */
const LEVEL = 0.5;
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
 * O som da ilha é uma peça só, no mesmo piano e na mesma batida: uma escada de notas sobe com o ano
 * enquanto o acompanhamento do tema de blocos cresce por baixo. No fim, a nota que abre o tema,
 * um respiro, e ele começa.
 */
export function createSong(first: Taste) {
  const sound = createSound();
  let taste = first;
  let wanted = false;
  let inside = false;
  /** O ano acabou, e a escada está terminando o meio compasso dela. */
  let closing = false;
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
  /** `at` é a hora do primeiro compasso, no relógio do som. */
  const enter = (at?: number) => {
    if (inside || closing || !wanted || !taste.music || !allowed()) return;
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
  /** Quanto do ano já passou e quantos segundos de filme faltam. */
  let part = 0;
  let left = 0;
  let chord = BED[0];
  /** Quantas notas já passaram e a hora da próxima, no relógio do som. */
  let count = 0;
  let next = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const halt = () => {
    clearInterval(timer);
    timer = undefined;
    closing = false;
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
    while (next < now + AHEAD) {
      const place = count % HALF;
      if (closing && !place) {
        // O meio compasso fechou: a última nota e, depois do respiro, a música.
        if (taste.sound) for (const [pitch, loud] of LANDING) piano.keys(pitch, next, loud, 3);
        halt();
        return enter(next + PAUSE * BLOCKS_STEP);
      }
      if (!place) {
        // Conta de trás para a frente: assim o Sol cai sempre por último.
        const more = Math.max(1, Math.round(left / (HALF * BEAT)));
        chord = BED[(BED.length - (more % BED.length)) % BED.length];
      }
      if (taste.sound) {
        const thin = part > THIN;
        if (!thin || place % 2 === 0) piano.keys(pitchOf(Math.floor(part * CLIMB) + RIPPLE[(thin ? count / 2 : count) % RIPPLE.length]), next, swell(part), 1.4);
        if (place % 4 === 0 && place < 12) piano.keys(chord[place / 4], next, (0.014 + part * 0.026) * (place ? 0.7 : 1), 2.8);
      }
      next += BEAT;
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
    /** O filme está passando. `share` é quanto dele já foi, de 0 a 1, e `rest`, quantos segundos faltam. */
    film(share: number, rest: number) {
      part = share;
      left = rest;
      if (timer && !closing) return;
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
      if (closing) return;
      const filming = timer !== undefined && next > 0;
      if (!whole || !filming) halt();
      if (!whole || wanted) return;
      wanted = true;
      if (!filming) return enter();
      closing = true;
      part = 1;
      left = 0;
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
