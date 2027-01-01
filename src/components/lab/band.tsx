"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowRight, Download, Shuffle } from "lucide-react";
import { Bowlby_One } from "next/font/google";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { BandFace } from "@/components/lab/band-face";
import { Controls } from "@/components/lab/experiment";
import { SenseCard } from "@/components/lab/stage";
import { useSense } from "@/components/lab/use-sense";
import { useStill } from "@/components/lab/use-tone";
import { compose, styleFor } from "@/lab/band/compose";
import { hear, type Heard } from "@/lab/band/hear";
import { PLAYERS, stepOf, STYLES, type Player, type Song, type Style } from "@/lab/band/songs";
import { createBand, mouthsAt, type Mouths } from "@/lab/band/studio";
import { createCapture, peakOf, READY, readySound, voiceOf, type Ready, type Voice } from "@/lab/band/voice";
import { keep } from "@/lab/keep";
import { createLoop } from "@/lab/loop";
import { openEar } from "@/lab/senses/media";
import { createSpeaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const bowlby = Bowlby_One({ subsets: ["latin"], weight: "400", preload: false });
/** O nome das notas, como cada idioma chama. As cifras dos acordes usam as letras nos dois. */
const LETTERS = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const NAMES = { pt: ["Dó", "Dó♯", "Ré", "Ré♯", "Mi", "Fá", "Fá♯", "Sol", "Sol♯", "Lá", "Lá♯", "Si"], en: LETTERS };
type Take = { voice: Voice; heard: Heard };

export default function BandLab() {
  const t = useTranslations("lab.items.band");
  const still = useStill();
  const faces = useRef<Partial<Record<Player, SVGSVGElement | null>>>({});
  const band = useRef<ReturnType<typeof createBand> | null>(null);
  const capture = useRef<ReturnType<typeof createCapture> | null>(null);
  const take = useRef<Take | null>(null);
  const version = useRef(0);
  const strip = useRef<HTMLOListElement | null>(null);
  const gaze = useRef<{ x: number; y: number } | null>(null);
  const names = NAMES[useLocale() === "en" ? "en" : "pt"];
  const format = useFormatter();
  /** O que foi ouvido e no que virou, para mostrar. */
  const [story, setStory] = useState<{ heard: Heard; song: Song } | null>(null);
  const [ready, setReady] = useState(false);
  /** De onde veio o som: um dos prontos, ou a pessoa. */
  const [from, setFrom] = useState<Ready | "own" | null>(null);
  const [muted, setMuted] = useState<Player[]>([]);
  const [hearing, setHearing] = useState<"waiting" | "hearing" | null>(null);

  useEffect(() => {
    const speaker = createSpeaker(0.8, -7, { roomy: true });
    const made = createBand(speaker);
    band.current = made;
    const silent: Mouths = { kick: 0, snare: 0, hat: 0, bass: 0, melody: 0, choir: 0, note: 0 };
    let time = 0;
    const lift: Record<string, number> = {};
    const ease = (key: string, value: number, speed: number, seconds: number) => (lift[key] = (lift[key] ?? value) + (value - (lift[key] ?? value)) * (1 - Math.exp(-seconds * speed)));
    const loop = createLoop({
      step(seconds) {
        time += seconds;
        const level = capture.current?.level;
        const open = level === undefined ? (made.song ? mouthsAt(made.song, made.time) : { ...silent, melody: still ? 0 : Math.max(0, Math.sin(time * 1.4) - 0.86) * 3 }) : { kick: level, snare: 0, hat: 0, bass: level, melody: level, choir: level, note: 0 };
        const { song } = made;
        if (song && strip.current) {
          // O acorde da vez acende.
          const now = made.time / (song.bar * stepOf(song.bpm));
          [...strip.current.children].forEach((item, at) => item.toggleAttribute("data-now", at === Math.floor(now * (song.chords.length / song.bars)) % strip.current!.children.length));
        }
        for (const player of PLAYERS) {
          const face = faces.current[player];
          if (!face) continue;
          const wide = { drums: Math.max(open.kick, open.snare * 0.55, open.hat * 0.2), bass: open.bass, melody: open.melody, choir: open.choir }[player];
          const value = ease(player, wide, 34, seconds);
          const most = { drums: 0.98, bass: 0.7, melody: 0.62, choir: 0.95 }[player];
          face.querySelectorAll<SVGGElement>("[data-part=mouth]").forEach((mouth, at) => {
            const mine = player === "choir" ? value * (1 - at * 0.12) : value;
            mouth.setAttribute("transform", `translate(150 ${mouth.dataset.y}) scale(${(1 - mine * (player === "melody" ? 0.02 : 0.1)).toFixed(3)} ${(0.1 + mine * most).toFixed(3)})`);
          });
          if (player === "drums") {
            const jump = ease("brows", open.snare, 40, seconds);
            face.querySelector("[data-part=brows]")?.setAttribute("transform", `translate(0 ${(-jump * 24).toFixed(1)})`);
          }
          if (player === "melody") {
            const rise = ease("rise", made.song ? Math.max(-36, Math.min(36, -open.note * 4.4)) : 0, 18, seconds);
            face.querySelector("[data-part=rise]")?.setAttribute("transform", `translate(0 ${(still ? 0 : rise).toFixed(1)})`);
          }
          // Os olhos seguem o cursor; sem ele, olham para a frente e às vezes para o lado.
          const box = face.getBoundingClientRect();
          const seen = gaze.current;
          const aim = level !== undefined ? { x: innerWidth / 2, y: innerHeight * 0.5 } : seen;
          const [dx, dy] = aim ? [aim.x - box.x - box.width / 2, aim.y - box.y - box.height * 0.3] : [Math.sin(time * 0.7 + player.length) * 60, 0];
          const far = Math.max(1, Math.hypot(dx, dy));
          const reach = Math.min(1, far / 90) * 15;
          const [ex, ey] = [ease(`${player}x`, (dx / far) * reach, 12, seconds), ease(`${player}y`, (dy / far) * reach, 12, seconds)];
          face.querySelectorAll("[data-part=pupil]").forEach((pupil) => pupil.setAttribute("transform", `translate(${ex.toFixed(1)} ${ey.toFixed(1)})`));
        }
      },
    });
    return () => {
      loop.stop();
      made.hush();
      speaker.stop();
    };
  }, [still]);

  const play = (style?: Style) => {
    const { voice, heard } = take.current!;
    const song = compose(heard, style ?? styleFor(heard), version.current);
    setStory({ heard, song });
    setReady(false);
    band.current?.play(voice, heard, song, () => setReady(true));
  };
  /** Som novo: a música começa do zero, no estilo que ele pede. */
  const start = (samples: Float32Array, rate: number, origin: Ready | "own") => {
    const voice = voiceOf(samples, rate);
    take.current = { voice, heard: hear(voice.raw, rate, peakOf(samples)) };
    version.current = 0;
    setFrom(origin);
    play();
  };
  /** Chamado com o som inteiro, já fora do microfone. */
  const taken = useRef<(samples: Float32Array, rate: number) => void>(() => {});
  const mic = useSense(
    (opening) =>
      openEar(opening, (block, rate) => {
        const take = (capture.current ??= createCapture(rate));
        take.feed(block);
        setHearing(take.state === "hearing" ? "hearing" : "waiting");
        if (take.state === "done") taken.current(take.samples, rate);
      }),
    {
      onStart() {
        band.current?.hush();
        setHearing("waiting");
      },
      onStop() {
        capture.current = null;
        setHearing(null);
      },
    },
  );

  useEffect(() => {
    taken.current = (samples, rate) => {
      // O microfone já cumpriu o papel: desliga antes de a banda começar.
      mic.stop();
      start(samples, rate, "own");
    };
  });

  const toggle = (player: Player) => {
    // Antes do primeiro som, tocar em um rosto já põe a banda para cantar.
    if (!take.current) return start(readySound("meow"), 44100, "meow");
    const on = !muted.includes(player);
    band.current?.mute(player, on);
    setMuted(on ? [...muted, player] : muted.filter((one) => one !== player));
  };

  return (
    <>
      <div
        className={cn("lab-stage lab-band-stage", hearing && "is-hearing")}
        onPointerMove={({ clientX: x, clientY: y }) => (gaze.current = { x, y })}
        onPointerLeave={() => (gaze.current = null)}
        role="group"
        aria-label={t("scene")}
      >
        {PLAYERS.map((player) => (
          <button key={player} type="button" data-player={player} aria-pressed={!muted.includes(player)} disabled={Boolean(hearing)} onClick={() => toggle(player)} className="lab-band-panel">
            <BandFace
              player={player}
              ref={(node) => {
                faces.current[player] = node;
              }}
            />
            <span className={cn(bowlby.className, "lab-band-name")}>{t(`players.${player}`)}</span>
          </button>
        ))}
        {story && !hearing && <Story {...story} names={names} seconds={format.number(story.heard.seconds, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} strip={strip} />}
        {hearing && (
          <p role="status" className={cn(bowlby.className, "lab-band-call")}>
            {t(hearing)}
          </p>
        )}
      </div>
      <Controls>
        {!hearing && (
          <>
            <div role="group" aria-label={t("styles")} tabIndex={story ? undefined : 0} className="flex max-w-full overflow-x-auto rounded-full border border-line bg-raised p-1.5">
              {STYLES.map((id) => (
                <button
                  key={id}
                  type="button"
                  // Em tela estreita a fila rola: o estilo que o som escolheu precisa aparecer.
                  ref={(node) => {
                    if (node && story?.song.style === id) node.parentElement!.scrollLeft = node.offsetLeft - node.parentElement!.offsetLeft - 40;
                  }}
                  aria-pressed={story?.song.style === id}
                  disabled={!story}
                  onClick={() => play(id)}
                  className={cn("min-h-11 shrink-0 rounded-full px-3 text-[0.875rem] min-[24rem]:px-3.5 min-[24rem]:text-[0.9375rem]", story?.song.style === id ? "bg-ink text-page" : "enabled:hover:bg-surface disabled:text-quiet")}
                >
                  {t(`style.${id}`)}
                </button>
              ))}
            </div>
            <div role="group" aria-label={t("sounds")} className="flex max-w-full overflow-x-auto rounded-full border border-line bg-raised p-1.5">
              {READY.map((id) => (
                <button key={id} type="button" aria-pressed={from === id} onClick={() => start(readySound(id), 44100, id)} className={cn("min-h-11 shrink-0 rounded-full px-2.5 text-[0.875rem] min-[24rem]:px-3.5 min-[24rem]:text-[0.9375rem]", from === id ? "bg-ink text-page" : "hover:bg-surface")}>
                  {t(`ready.${id}`)}
                </button>
              ))}
            </div>
            {story && (
              <div className="flex max-w-full flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    version.current++;
                    play(story.song.style);
                  }}
                  className="button button-quiet text-[0.9375rem]"
                >
                  <Shuffle aria-hidden className="size-4.5" />
                  {t("another")}
                </button>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    const file = band.current?.save();
                    if (file) void keep(file, "banda-de-uma-voz.wav");
                  }}
                  className="button button-primary text-[0.9375rem] disabled:opacity-60"
                >
                  <Download aria-hidden className="size-4.5" />
                  {t("save")}
                </button>
              </div>
            )}
          </>
        )}
        <SenseCard id="microphone" sense={mic} why={t("why")} privacy={t("privacy")} without={t("without")} folded={from !== null} />
      </Controls>
    </>
  );
}

/** De um lado o que a banda ouviu, do outro no que isso virou. */
function Story({ heard, song, names, seconds, strip }: { heard: Heard; song: Song; names: readonly string[]; seconds: string; strip: RefObject<HTMLOListElement | null> }) {
  const t = useTranslations("lab.items.band");
  const rows = [
    [t(`kind.${heard.kind}`), t(`style.${song.style}`)],
    [t("parts", { count: heard.bits.length, seconds }), t("tempo", { bpm: song.bpm })],
    [heard.note === null ? t("unpitched", { shade: t(`shade.${heard.bright < 0.4 ? "dark" : heard.bright < 0.7 ? "mid" : "light"}`) }) : t("pitched", { note: names[((Math.round(heard.note) % 12) + 12) % 12] }), t("key", { note: names[song.key], mode: song.minor ? "minor" : "major" })],
  ];
  // Só até a sequência se repetir.
  const signs = song.chords.map(({ root, sign }) => LETTERS[root] + sign);
  const turn = [1, 2, 4, 8].find((size) => signs.every((sign, at) => sign === signs[at % size])) ?? 8;
  return (
    <section aria-label={t("story")} className="lab-band-story">
      <ul>
        {rows.map(([from, to]) => (
          <li key={from}>
            <span>{from}</span>
            <ArrowRight aria-label={t("becomes")} className="size-4 shrink-0" />
            <strong>{to}</strong>
          </li>
        ))}
      </ul>
      <ol ref={strip} aria-label={t("chords")}>
        {signs.slice(0, turn).map((sign, at) => (
          <li key={at}>{sign}</li>
        ))}
      </ol>
    </section>
  );
}
