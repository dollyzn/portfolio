"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Shuffle } from "lucide-react";
import { Archivo } from "next/font/google";
import { useLocale, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { useEngine } from "@/components/lab/use-engine";
import { useStill, useTone } from "@/components/lab/use-tone";
import { keepCanvas } from "@/lab/keep";
import { lookOf } from "@/lab/letters/looks";
import { createSounds } from "@/lab/letters/sounds";
import { mountLetters } from "@/lab/letters/stage";
import { sampleOf, tidy, traitOf, TRAITS, type Trait } from "@/lab/letters/words";
import { createSpeaker } from "@/lab/audio/speaker";
import { cn } from "@/lib/utils";

const heavy = Archivo({ subsets: ["latin", "latin-ext"], weight: "900", preload: false });
/** Quanto esperar, depois da última tecla, para dar a palavra por pronta: menos quando ela já é conhecida. */
const PAUSE = { known: 520, other: 1100 };
/** Passado este tempo, em ms, uma letra nova começa outra palavra. */
const FRESH = 1500;
const TRIO = 3;
/** A ordem do passeio de abertura, e a das primeiras sugestões. */
const TOUR = ["lead", "balloon", "glass", "feather", "fire", "party", "water"] as const satisfies readonly Trait[];
const FIRST = ["ice", "fear", "rocket"] as const;

export default function LettersLab() {
  const t = useTranslations("lab.items.letters");
  const pt = useLocale() === "pt";
  const host = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const tone = useTone();
  const still = useStill();
  const dark = useRef(tone === "dark");
  const [word, setWord] = useState("");
  const [acted, setActed] = useState<{ word: string; trait: Trait } | null>(null);
  const [offer, setOffer] = useState<readonly Exclude<Trait, "alive">[]>(FIRST);
  const timer = useRef(0);
  /** A palavra já se mostrou: a próxima letra começa outra. */
  const done = useRef(false);
  const doneTimer = useRef(0);
  const touring = useRef(true);
  const wake = useRef(() => {});
  const perform = useRef<(text: string, then: () => void) => void>(() => {});

  const { engine, failed } = useEngine(host, async (node) => {
    await document.fonts.load(`900 100px ${heavy.style.fontFamily}`, "AÇÃO").catch(() => {});
    const speaker = createSpeaker(0.75, -16);
    wake.current = () => void speaker.wake();
    const stage = mountLetters(node, {
      font: heavy.style.fontFamily,
      look: (trait) => lookOf(trait, dark.current),
      still,
      sounds: createSounds(speaker),
      floorOf(height) {
        const dock = document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? height;
        return Math.max(height * 0.45, Math.min(height * 0.86, dock - node.getBoundingClientRect().top - 12));
      },
      onAct(text, trait) {
        done.current = false;
        clearTimeout(doneTimer.current);
        doneTimer.current = window.setTimeout(() => (done.current = true), FRESH);
        setActed({ word: text, trait });
      },
    });
    // Enquanto ninguém escreve, o palco se apresenta sozinho.
    let at = 0;
    const tour = () => {
      if (!touring.current) return;
      perform.current(sampleOf(TOUR[at++ % TOUR.length], pt), () => {
        if (!still) timer.current = window.setTimeout(tour, 5200);
      });
    };
    timer.current = window.setTimeout(tour, 60);
    return {
      ...stage,
      stop() {
        clearTimeout(timer.current);
        clearTimeout(doneTimer.current);
        stage.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => {
    dark.current = tone === "dark";
    engine.current?.look();
  }, [engine, tone]);

  /** Escreve uma palavra letra por letra e solta. */
  const type = (text: string, then?: () => void) => {
    clearTimeout(timer.current);
    let count = 0;
    const next = () => {
      count++;
      setWord(text.slice(0, count));
      engine.current?.write(text.slice(0, count));
      timer.current = window.setTimeout(
        count < text.length
          ? next
          : () => {
              engine.current?.act(text);
              then?.();
            },
        count < text.length ? 65 : 260,
      );
    };
    next();
  };
  useEffect(() => {
    perform.current = type;
  });
  const begin = () => {
    touring.current = false;
    wake.current();
  };
  const change = (value: string) => {
    begin();
    clearTimeout(timer.current);
    const stale = done.current && acted?.word === word;
    // O cursor pode estar no fim ou no começo do campo.
    const fresh = value.length > word.length && (value.startsWith(word) ? value.slice(word.length) : value.endsWith(word) && value.slice(0, -word.length));
    const text = tidy((stale && fresh) || value);
    setWord(text);
    engine.current?.write(text);
    if (text) timer.current = window.setTimeout(() => engine.current?.act(text), traitOf(text) === "alive" ? PAUSE.other : PAUSE.known);
  };
  const pick = (trait: Exclude<Trait, "alive">) => {
    begin();
    type(sampleOf(trait, pt));
  };
  const shuffle = () => {
    const rest = TRAITS.filter((trait) => !offer.includes(trait));
    setOffer(Array.from({ length: TRIO }, () => rest.splice(Math.floor(Math.random() * rest.length), 1)[0]));
  };

  // Quem começa a escrever sem clicar no campo também escreve.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1 || !/[\p{L}\p{N}]/u.test(event.key)) return;
      if ((event.target as Element).closest("input")) return;
      field.current?.focus();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const place = ({ clientX, clientY, currentTarget }: React.PointerEvent) => {
    const { left, top } = currentTarget.getBoundingClientRect();
    return [clientX - left, clientY - top] as const;
  };
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-trait={acted?.trait}
        className="lab-stage"
        onPointerDown={(event) => {
          if (!event.isPrimary) return;
          begin();
          event.currentTarget.setPointerCapture(event.pointerId);
          engine.current?.press(...place(event));
        }}
        onPointerMove={(event) => {
          if (!event.isPrimary) return;
          engine.current?.move(...place(event), true);
          event.currentTarget.style.cursor = engine.current?.over ? "grab" : "";
        }}
        onPointerUp={({ pointerType }) => engine.current?.release(pointerType !== "mouse")}
        onPointerCancel={() => engine.current?.release(true)}
        onPointerLeave={() => engine.current?.move(0, 0, false)}
      />
      <p role="status" className="sr-only">
        {acted && t(`acts.${acted.trait}`, { word: acted.word })}
      </p>
      {failed && <Failed />}
      <Controls>
        <form
          className="flex w-full items-center gap-1 rounded-full bg-raised p-1.5 pl-5 md:w-[24rem]"
          onSubmit={(event) => {
            event.preventDefault();
            begin();
            clearTimeout(timer.current);
            engine.current?.act(tidy(word));
          }}
        >
          <input
            ref={field}
            value={word}
            onFocus={() => {
              // A palavra do passeio de abertura não é da pessoa: o campo começa vazio.
              if (!touring.current) return;
              begin();
              clearTimeout(timer.current);
              setWord("");
            }}
            onChange={({ target }) => change(target.value)}
            aria-label={t("write")}
            placeholder={t("write")}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            className={cn(heavy.className, "min-h-11 w-full min-w-0 bg-transparent text-xl uppercase outline-none placeholder:text-base placeholder:font-normal placeholder:normal-case placeholder:text-soft")}
          />
          <button type="submit" className="button button-primary min-h-11 shrink-0 px-5 text-[0.9375rem]">
            {t("drop")}
          </button>
        </form>
        <div className="flex max-w-full flex-wrap gap-2 md:justify-end">
          {offer.map((trait) => (
            <button key={trait} type="button" onClick={() => pick(trait)} className="button min-h-11 border border-line bg-raised px-4 text-[0.9375rem] hover:border-quiet">
              {sampleOf(trait, pt)}
            </button>
          ))}
          <button type="button" onClick={shuffle} className="icon-button border border-line bg-raised hover:border-quiet">
            <Shuffle aria-hidden className="size-4.5" />
            <span className="sr-only">{t("others")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const shot = engine.current?.photo();
              if (shot) void keepCanvas(shot, `${tidy(word) || t("file")}.png`);
            }}
            className="icon-button border border-line bg-raised hover:border-quiet"
          >
            <Download aria-hidden className="size-4.5" />
            <span className="sr-only">{t("save")}</span>
          </button>
        </div>
      </Controls>
    </>
  );
}
