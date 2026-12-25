"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { MotionButton } from "@/components/home/motion-button";
import { PipoStage } from "@/components/pipo/pipo-stage";
import { PLACES, readingTime, STORIES, type Beat, type Story, type StoryId } from "@/lib/pipo/story";
import { useAwake } from "@/lib/pipo/use-awake";
import { quietFocus } from "@/lib/quiet-focus";
import { cn } from "@/lib/utils";

const HELLO: Beat[] = [{ mood: "happy", at: "menu", who: "pipo", line: "hello" }];

/** O Pipo para experimentar: a pessoa escolhe a pergunta e decide se aprova. */
export function PipoDemo() {
  const t = useTranslations("demos.pipo");
  const home = useTranslations("home");
  const ref = useRef<HTMLDivElement>(null);
  const awake = useAwake(ref);
  const [story, setStory] = useState<StoryId | null>(null);
  const [beats, setBeats] = useState(HELLO);
  const [at, setAt] = useState(0);

  // Depois da última fala ele descansa, e ela continua na tela.
  const over = at === beats.length;
  const last = beats[beats.length - 1];
  const beat: Beat = over ? { ...last, mood: "idle" } : beats[at];

  useEffect(() => {
    if (at === beats.length || beats[at].ask) return;
    const { ms, line } = beats[at];
    const timer = setTimeout(() => setAt(at + 1), ms ?? readingTime(line ? t(`lines.${line}`) : ""));
    return () => clearTimeout(timer);
  }, [beats, at, t]);

  const play = (next: Beat[]) => {
    setBeats(next);
    setAt(0);
  };
  const answer = (approved: boolean) => {
    if (!story) return;
    const { approved: yes, declined: no }: Story = STORIES[story];
    play((approved ? yes : no) ?? []);
    // O botão some com a resposta: o foco fica na cena.
    quietFocus(ref.current);
  };

  return (
    <div ref={ref} tabIndex={-1} className="outline-none">
      <p role="status" className="sr-only">
        {beat.ask ? t("asking") : beat.line && t(`lines.${beat.line}`)}
      </p>
      <PipoStage beat={beat} places={[...PLACES]} awake={awake} onAnswer={answer} />
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {(Object.keys(STORIES) as StoryId[]).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setStory(id);
              play(STORIES[id].beats);
            }}
            className={cn("button button-quiet text-left text-[0.9375rem] leading-snug", id === story && "border-ink")}
          >
            {t(`questions.${id}`)}
          </button>
        ))}
        <span className="ml-auto">
          <MotionButton pause={home("pause")} play={home("play")} />
        </span>
      </div>
      <p className="mt-4 text-sm text-soft">{t("note")}</p>
    </div>
  );
}
