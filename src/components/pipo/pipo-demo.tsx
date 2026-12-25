"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { PipoStage } from "@/components/pipo/pipo-stage";
import { readingTime, STORIES, type Beat, type Place } from "@/lib/pipo/story";
import { useAwake } from "@/lib/pipo/use-awake";
import { cn } from "@/lib/utils";

const PLACES: Place[] = ["sales", "chats"];
const HELLO: Beat[] = [{ mood: "happy", at: "chats", who: "pipo", line: "hello" }];

/** O que mais dá para perguntar ao Pipo. Aqui ele só lê: mudar algo é com aprovação, e isso está no passeio. */
export function PipoDemo() {
  const t = useTranslations("demos.pipo");
  const ref = useRef<HTMLDivElement>(null);
  const awake = useAwake(ref);
  const [story, setStory] = useState<"sales" | "chats" | null>(null);
  const [at, setAt] = useState(0);
  const beats: Beat[] = story ? STORIES[story].beats : HELLO;

  // Depois da última fala ele descansa, e ela continua na tela.
  const beat: Beat = at === beats.length ? { ...beats[at - 1], mood: "idle" } : beats[at];

  useEffect(() => {
    if (at === beats.length) return;
    const { ms, line } = beats[at];
    const timer = setTimeout(() => setAt(at + 1), ms ?? readingTime(line ? t(`lines.${line}`) : ""));
    return () => clearTimeout(timer);
  }, [beats, at, t]);

  return (
    <div ref={ref}>
      <p role="status" className="sr-only">
        {beat.line && t(`lines.${beat.line}`)}
      </p>
      <PipoStage beat={beat} places={PLACES} awake={awake} />
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {(["sales", "chats"] as const).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setStory(id);
              setAt(0);
            }}
            className={cn("button button-quiet text-left text-[0.9375rem] leading-snug", id === story && "border-ink")}
          >
            {t(`questions.${id}`)}
          </button>
        ))}
      </div>
      <p className="mt-4 text-sm text-soft">{t("note")}</p>
    </div>
  );
}
