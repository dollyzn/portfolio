"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Blocks, BriefcaseBusiness, Handshake, MessageCircle } from "lucide-react";
import type { ContactIntent } from "@/lib/contact";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

export type Draft = Record<"name" | "email" | "company" | "message", string> & { intent: ContactIntent };
export const EMPTY_DRAFT: Draft = { name: "", email: "", company: "", message: "", intent: "project" };

const STAMPS = {
  project: { Icon: Blocks, color: "#1a5bd0" },
  role: { Icon: BriefcaseBusiness, color: "#8a3b12" },
  collab: { Icon: Handshake, color: "#0c6e4f" },
  other: { Icon: MessageCircle, color: "#5b3a9e" },
} as const;

type LetterProps = {
  draft: Draft;
  /** O campo em que a pessoa está: é onde o cursor pisca na carta. */
  writing: string | null;
  /** De "sending" para "idle", a mensagem não saiu. De "sent" para "idle", começa outra carta. */
  status: "idle" | "sending" | "sent";
  /** A data do carimbo. */
  postmark: string;
  /** A folha está de volta na mesa, e nada mais se mexe. */
  onRest: () => void;
};

/** Quanto do filme passa até o envelope fechar (`letter.css`). Se der errado antes disso, ele fecha primeiro: reabrir é o que conta o que houve. */
export const SEALED = 1680;
/** Daqui em diante o filme já está parado. */
const STILL = 2350;

const movesOf = (scene: Element, name: string) => scene.getAnimations({ subtree: true }).filter((move) => move instanceof CSSAnimation && move.animationName.startsWith(name));

/** Volta o filme do ponto em que ele está, um pouco mais rápido do que foi. Quadro a quadro, porque com
    `playbackRate` negativo o Chrome chegava a ficar meio segundo sem desenhar. Devolve como parar no meio. */
function rewind(moves: Animation[], onStart: () => void) {
  for (const move of moves) move.pause();
  const from = Math.min(STILL, Math.max(0, ...moves.map((move) => Number(move.currentTime))));
  const since = performance.now();
  let frame = requestAnimationFrame(function back(now) {
    const at = Math.max(0, from - Math.max(0, now - since) * 1.5);
    for (const move of moves) move.currentTime = at;
    if (at > 0) frame = requestAnimationFrame(back);
    else onStart();
  });
  return () => cancelAnimationFrame(frame);
}

/** O que a pessoa escreve no formulário vira uma carta. Ao enviar, ela é dobrada, entra no envelope e recebe o carimbo. */
export function Letter({ draft, writing, status, postmark, onRest }: LetterProps) {
  const rest = useEffectEvent(onRest);
  const scene = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(status);
  /** O que foi para o envelope. Fica guardado porque o formulário pode mudar enquanto ele ainda está na tela. */
  const [mail, setMail] = useState<Draft | null>(null);
  const [stamped, setStamped] = useState(false);
  const [away, setAway] = useState(false);
  const [edition, setEdition] = useState(0);

  if (status !== seen) {
    setSeen(status);
    if (status === "sending") {
      setMail(draft);
      setStamped(false);
      setAway(false);
    }
    if (status === "idle" && seen === "sent") {
      setAway(true);
      setEdition(edition + 1);
    }
  }

  useEffect(() => {
    if (!mail) return;
    const moves = movesOf(scene.current!, away ? "letter-away" : "post-");
    if (status === "sending") {
      // Enviou de novo com a carta ainda saindo do envelope: ela entra outra vez, dali mesmo.
      for (const move of moves) if (move.playState === "paused") move.play();
      return;
    }
    const backToTable = () => {
      setMail(null);
      setAway(false);
      rest();
    };
    if (status === "idle" && !away) return rewind(moves, backToTable);
    let live = true;
    Promise.all(moves.map((move) => move.finished)).then(
      () => {
        if (!live) return;
        if (status === "sent") setStamped(true);
        else backToTable();
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [status, mail, away]);

  const sheet = mail && <Sheet draft={mail} writing={null} />;
  return (
    <div ref={scene} aria-hidden data-letter={status} className={cn("letter-scene", status !== "sent" && "max-sm:hidden")}>
      {/* A folha só se esconde: montada de novo, ela repetiria a entrada quando a carta volta. */}
      <div key={edition} className={cn("letter letter-paper", edition > 0 && "letter-next", mail && !away && "invisible")}>
        <Sheet draft={draft} writing={writing} />
      </div>
      {mail && (
        <div className={cn("letter", stamped && "letter-stamped", away && "letter-away")}>
          <div className="envelope">
            <div className="envelope-back" />
            <div className="envelope-flap" />
            {/* A mesma folha três vezes, cada uma mostrando um terço: é o que dobra. */}
            <div className="packet">
              {[0, 1, 2].map((third) => (
                <div key={third} className="third">
                  <div className="third-face">
                    <div className="absolute inset-x-0" style={{ top: `${third * -11}em` }}>
                      {sheet}
                    </div>
                  </div>
                  <div className="third-face third-back" />
                </div>
              ))}
            </div>
            <div className="envelope-pocket" />
            <div className="envelope-front">
              <p className="absolute left-[1.75em] top-[1.5em] w-[17em] leading-[1.35]">
                <span className="block truncate font-medium">{mail.name}</span>
                <span className="block truncate text-soft">{mail.company || mail.email}</span>
              </p>
              <Stamp intent={mail.intent} />
              <div className="absolute bottom-[2.25em] left-[9.5em] flex items-center gap-[1em]">
                <Image src="/nata.webp" alt="" width={84} height={105} className="size-[3.6em] rounded-full object-cover object-[50%_30%]" />
                <p className="leading-[1.35]">
                  <span className="block text-[1.25em] font-medium tracking-tight">{site.name}</span>
                  <span className="block text-soft">{site.email}</span>
                </p>
              </div>
              {stamped && <Postmark date={postmark} />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Sheet({ draft, writing }: Pick<LetterProps, "draft" | "writing">) {
  const t = useTranslations("contact");
  const caret = (field: string) => writing === field && <span className="caret" />;
  return (
    <div className="sheet">
      <dl className="w-[20em]">
        <Line term={t("letter.from")}>
          {draft.name}
          {caret("name")}
        </Line>
        <Line term={t("email")}>
          {draft.email}
          {caret("email")}
        </Line>
        <Line term={t("letter.to")}>{site.name}</Line>
      </dl>
      <Stamp key={draft.intent} intent={draft.intent} />
      <div className="sheet-body">
        <p className={cn("mb-auto whitespace-pre-wrap wrap-anywhere", !draft.message && "text-soft")}>
          {draft.message || (writing !== "message" && t("letter.empty"))}
          {caret("message")}
        </p>
      </div>
      <p className="absolute inset-x-[2.25em] bottom-[1.6em] h-[3.2em] text-right leading-[1.6em]">
        <span className="block truncate text-[1.1em] font-medium">{draft.name}</span>
        <span className="block truncate text-soft">
          {draft.company}
          {caret("company")}
        </span>
      </p>
    </div>
  );
}

function Line({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex h-[2em] items-baseline gap-[0.75em] leading-[2em]">
      <dt className="w-[3.25em] shrink-0 text-soft">{term}</dt>
      <dd className="min-w-0 flex-1 truncate font-medium">{children}</dd>
    </div>
  );
}

function Stamp({ intent }: { intent: ContactIntent }) {
  const t = useTranslations("contact.intents");
  const { Icon, color } = STAMPS[intent];
  return (
    <div className="stamp">
      <div className="stamp-paper">
        <div className="flex h-full flex-col items-center justify-between py-[0.55em] text-white" style={{ background: color }}>
          <Icon className="mt-[0.35em] size-[2.6em]" strokeWidth={1.5} />
          <span className="text-[0.8em] font-medium leading-none">{t(intent)}</span>
        </div>
      </div>
    </div>
  );
}

function Postmark({ date }: { date: string }) {
  return (
    <svg viewBox="0 0 150 80" className="postmark" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="40" cy="40" r="36" />
      <circle cx="40" cy="40" r="26" strokeWidth="1.25" />
      {[22, 34, 46, 58].map((y) => (
        <path key={y} d={`M80 ${y}q8.5 -7 17 0t17 0 17 0 17 0`} />
      ))}
      <text x="40" y="37" textAnchor="middle" fill="currentColor" stroke="none" fontSize="9.5" fontWeight="600">
        {date.slice(0, 5)}
      </text>
      <text x="40" y="49" textAnchor="middle" fill="currentColor" stroke="none" fontSize="9.5" fontWeight="600">
        {date.slice(6)}
      </text>
    </svg>
  );
}
