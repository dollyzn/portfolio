"use client";

import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { Bowlby_One } from "next/font/google";
import { useTranslations } from "next-intl";
import { BandFace } from "@/components/lab/band-face";
import { Controls } from "@/components/lab/experiment";
import { SenseCard } from "@/components/lab/stage";
import { useSense } from "@/components/lab/use-sense";
import { useStill } from "@/components/lab/use-tone";
import { PLAYERS, STYLES, type Player, type Style } from "@/lab/band/songs";
import { createBand, mouthsAt, type Mouths } from "@/lab/band/studio";
import { createCapture, READY, readySound, voiceOf, type Ready, type Voice } from "@/lab/band/voice";
import { keep } from "@/lab/keep";
import { createLoop } from "@/lab/loop";
import { openEar } from "@/lab/senses/media";
import { createSpeaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const bowlby = Bowlby_One({ subsets: ["latin"], weight: "400", preload: false });
/** Quantas barras cabem no desenho do som. */
const BARS = 44;

const shapeOf = (samples: Float32Array) =>
  Array.from({ length: BARS }, (_, bar) => {
    const [from, to] = [Math.floor((bar / BARS) * samples.length), Math.floor(((bar + 1) / BARS) * samples.length)];
    let peak = 0.04;
    for (let at = from; at < to; at += 4) peak = Math.max(peak, Math.abs(samples[at]));
    return peak;
  });

export default function BandLab() {
  const t = useTranslations("lab.items.band");
  const still = useStill();
  const faces = useRef<Partial<Record<Player, SVGSVGElement | null>>>({});
  const band = useRef<ReturnType<typeof createBand> | null>(null);
  const capture = useRef<ReturnType<typeof createCapture> | null>(null);
  const voice = useRef<Voice | null>(null);
  const gaze = useRef<{ x: number; y: number } | null>(null);
  const [style, setStyle] = useState<Style>("disco");
  /** De onde veio o som: um dos prontos, ou a pessoa. */
  const [from, setFrom] = useState<Ready | "own" | null>(null);
  const [muted, setMuted] = useState<Player[]>([]);
  const [hearing, setHearing] = useState<"waiting" | "hearing" | null>(null);
  const [bars, setBars] = useState<number[] | null>(null);

  useEffect(() => {
    const speaker = createSpeaker(0.85, -7);
    const made = createBand(speaker);
    band.current = made;
    const silent: Mouths = { kick: 0, snare: 0, hat: 0, bass: 0, melody: 0, choir: 0, note: 72 };
    let time = 0;
    const lift: Record<string, number> = {};
    const ease = (key: string, value: number, speed: number, seconds: number) => (lift[key] = (lift[key] ?? value) + (value - (lift[key] ?? value)) * (1 - Math.exp(-seconds * speed)));
    const loop = createLoop({
      step(seconds) {
        time += seconds;
        const level = capture.current?.level;
        const open = level === undefined ? (made.song ? mouthsAt(made.song, made.time) : { ...silent, melody: still ? 0 : Math.max(0, Math.sin(time * 1.4) - 0.86) * 3 }) : { kick: level, snare: 0, hat: 0, bass: level, melody: level, choir: level, note: 72 };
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
            const rise = ease("rise", made.song ? (72 - open.note) * 4.4 : 0, 18, seconds);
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

  const start = (next: Voice, origin: Ready | "own") => {
    voice.current = next;
    setFrom(origin);
    setBars(shapeOf(next.raw));
    band.current?.play(next, style);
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
      start(voiceOf(samples, rate), "own");
    };
  });

  const toggle = (player: Player) => {
    // Antes do primeiro som, tocar em um rosto já põe a banda para cantar.
    if (!voice.current) return start(voiceOf(readySound("meow"), 44100), "meow");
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
        {hearing && (
          <p role="status" className={cn(bowlby.className, "lab-band-call")}>
            {t(hearing)}
          </p>
        )}
      </div>
      <Controls>
        {!hearing && (
          <>
            <div role="group" aria-label={t("styles")} className="flex max-w-full flex-wrap rounded-[1.75rem] border border-line bg-raised p-1.5">
              {STYLES.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={style === id}
                  onClick={() => {
                    setStyle(id);
                    if (voice.current) band.current?.play(voice.current, id);
                  }}
                  className={cn("min-h-11 rounded-full px-2.5 text-[0.875rem] min-[24rem]:px-3.5 min-[24rem]:text-[0.9375rem]", style === id ? "bg-ink text-page" : "hover:bg-surface")}
                >
                  {t(`style.${id}`)}
                </button>
              ))}
            </div>
            <div role="group" aria-label={t("sounds")} className="flex max-w-full flex-wrap rounded-[1.75rem] border border-line bg-raised p-1.5">
              {READY.map((id) => (
                <button key={id} type="button" aria-pressed={from === id} onClick={() => start(voiceOf(readySound(id), 44100), id)} className={cn("min-h-11 rounded-full px-2.5 text-[0.875rem] min-[24rem]:px-3.5 min-[24rem]:text-[0.9375rem]", from === id ? "bg-ink text-page" : "hover:bg-surface")}>
                  {t(`ready.${id}`)}
                </button>
              ))}
            </div>
            {bars && (
              <div className="flex max-w-full items-center gap-2 md:rounded-full md:border md:border-line md:bg-raised md:p-1.5 md:pl-4">
                <svg role="img" aria-label={from === "own" ? t("own") : from ? t(`ready.${from}`) : ""} viewBox={`0 0 ${BARS * 4} 40`} preserveAspectRatio="none" className="hidden h-8 w-28 text-accent md:block">
                  {bars.map((peak, at) => (
                    <rect key={at} x={at * 4} y={20 - peak * 20} width="2.4" height={peak * 40} fill="currentColor" />
                  ))}
                </svg>
                <button
                  type="button"
                  onClick={() => {
                    const file = band.current?.save();
                    if (file) void keep(file, "banda-de-uma-voz.wav");
                  }}
                  className="button button-primary text-[0.9375rem]"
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
