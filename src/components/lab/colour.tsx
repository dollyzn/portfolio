"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, Copy, ImageUp, Lock, LockOpen } from "lucide-react";
import { Bricolage_Grotesque } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { mountLens } from "@/lab/colour/lens";
import { hexOf, legible, nameOf, themeOf, type Swatch } from "@/lab/colour/palette";
import { openCamera } from "@/lab/senses/media";
import { createSpeaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const grotesque = Bricolage_Grotesque({ subsets: ["latin"], weight: "700", preload: false });
/** Por quanto tempo o botão diz que copiou, em ms. */
const SAID = 1600;
const WHITE: Swatch["lab"] = [1, 0, 0];

export default function ColourLab() {
  const t = useTranslations("lab.items.colour");
  const host = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLButtonElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const speaker = useRef<ReturnType<typeof createSpeaker> | null>(null);
  const still = useStill();
  const tone = useTone();
  const [palette, setPalette] = useState<Swatch[] | null>(null);
  const [held, setHeld] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  /** Uma foto da pessoa está na lente. */
  const [own, setOwn] = useState(false);

  const { engine } = useEngine(host, (node) => {
    const sounds = createSpeaker(0.5);
    speaker.current = sounds;
    // Guardado aqui: o último quadro ainda pode vir com a página já indo embora.
    const ring = spot.current!;
    const lens = mountLens(node, {
      still,
      onPalette: setPalette,
      place: () => {
        const { left, top, width } = ring.getBoundingClientRect();
        const frame = node.getBoundingClientRect();
        return { x: left - frame.left + width / 2, y: top - frame.top + width / 2, radius: Math.max(8, width / 2) };
      },
    });
    return {
      ...lens,
      stop() {
        lens.stop();
        sounds.stop();
      },
    };
  });

  const camera = useSense((opening) => openCamera(opening, "environment"), {
    onStart: ({ video }) => {
      setHeld(false);
      engine.current?.show({ draw: video, width: video.videoWidth, height: video.videoHeight, live: true });
    },
    onStop: () => {
      setHeld(false);
      setOwn(false);
      engine.current?.show(null);
    },
  });

  // A página inteira veste a paleta: moldura, cartões e textos.
  useEffect(() => {
    const panel = host.current?.closest<HTMLElement>("[data-panel]");
    if (!palette || !panel) return;
    const names = Object.entries(themeOf(palette, tone === "dark")).map(([name, lab]) => [`--${name}`, hexOf(lab)]);
    for (const [name, colour] of names) panel.style.setProperty(name, colour);
  }, [palette, tone]);

  /** Cada cor tem uma nota: a claridade dá a altura. */
  const ring = (lab: Swatch["lab"]) => {
    const { audio, out } = speaker.current!.wake();
    const tones = [0, 2, 4, 7, 9];
    const step = Math.floor(lab[0] * 14.99);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.25, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.9);
    gain.connect(out);
    for (const [ratio, type] of [[1, "sine"], [2.01, "triangle"]] as const) {
      const voice = audio.createOscillator();
      voice.type = type;
      voice.frequency.value = 220 * 2 ** ((Math.floor(step / 5) * 12 + tones[step % 5]) / 12) * ratio;
      voice.connect(gain);
      voice.start();
      voice.stop(audio.currentTime + 1);
    }
  };
  const copy = async (text: string, lab?: Swatch["lab"]) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    if (lab) ring(lab);
    setCopied(text);
    setTimeout(() => setCopied((now) => (now === text ? null : now)), SAID);
  };

  const showFile = async (chosen: Blob | undefined) => {
    if (!chosen) return;
    try {
      const image = await createImageBitmap(chosen);
      if (camera.state === "on") camera.stop();
      engine.current?.show({ draw: image, width: image.width, height: image.height, live: false });
      setBroken(false);
      setOwn(true);
    } catch {
      setBroken(true);
    }
  };

  const css = palette?.map(({ lab }, at) => `--cor-${at + 1}: ${hexOf(lab)};`).join("\n") ?? "";
  const main = palette && nameOf(palette[0].lab);
  const say = ({ name, tone: shade }: ReturnType<typeof nameOf>) => t("called", { name: t(`names.${name}`), tone: shade });

  return (
    <div
      className="lab-colour-page"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void showFile(event.dataTransfer.files[0]);
      }}
    >
      <div ref={host} role="img" aria-label={t("scene")} className="lab-stage" />
      <button
        ref={spot}
        type="button"
        disabled={camera.state === "on" || own}
        onClick={() => {
          engine.current?.skip();
          if (palette) ring(palette[0].lab);
        }}
        className="lab-colour-spot rounded-full"
      >
        <span className="sr-only">{t("another")}</span>
      </button>
      {palette && main && (
        <div className="lab-colour-card">
          <p className={cn(grotesque.className, "text-[clamp(1.75rem,4.6cqw,3.5rem)] leading-[0.95] tracking-[-0.035em]")}>{say(main)}</p>
          <ul className="mt-4 flex gap-1.5">
            {palette.map(({ lab, share }, at) => {
              const hex = hexOf(lab);
              const ink = hexOf(legible(lab[0] > 0.6 ? [0.15, 0, 0] : WHITE, lab));
              return (
                <li key={at} className="min-w-0" style={{ flexGrow: 1 + share * 1.4, flexBasis: 0 }}>
                  <button type="button" onClick={() => copy(hex, lab)} style={{ background: hex, color: ink } as CSSProperties} className="flex h-14 w-full items-center justify-center rounded-xl font-mono text-xs outline-offset-2 sm:h-16">
                    <span className="sr-only">{t("copy", { name: say(nameOf(lab)), hex })}</span>
                    {copied === hex ? <Check aria-hidden className="size-4.5" /> : <span aria-hidden className="max-md:hidden">{hex.slice(1)}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => copy(css)} className="button button-quiet min-h-11 px-4 text-[0.9375rem]">
              {copied === css ? <Check aria-hidden className="size-4.5" /> : <Copy aria-hidden className="size-4.5" />}
              {copied === css ? t("copied") : t("copyAll")}
            </button>
            {camera.state === "on" && (
              <button
                type="button"
                aria-pressed={held}
                onClick={() => {
                  engine.current?.hold(!held);
                  setHeld(!held);
                }}
                className="button button-quiet min-h-11 px-4 text-[0.9375rem]"
              >
                {held ? <LockOpen aria-hidden className="size-4.5" /> : <Lock aria-hidden className="size-4.5" />}
                {held ? t("release") : t("hold")}
              </button>
            )}
          </div>
          <p role="status" className="sr-only">
            {copied && t("copied")}
          </p>
        </div>
      )}
      <Controls>
        <input ref={file} type="file" accept="image/*" tabIndex={-1} aria-hidden onChange={(event) => void showFile(event.target.files?.[0])} className="hidden" />
        {broken && (
          <p role="alert" className="rounded-2xl bg-raised px-4 py-2 text-[0.9375rem] text-ink">
            {t("broken")}
          </p>
        )}
        <button type="button" onClick={() => file.current?.click()} className="button button-quiet text-[0.9375rem]">
          <ImageUp aria-hidden className="size-4.5" />
          {t("upload")}
        </button>
        <SenseCard id="camera" sense={camera} why={t("why")} privacy={t("privacy")} without={t("without")} />
      </Controls>
    </div>
  );
}
