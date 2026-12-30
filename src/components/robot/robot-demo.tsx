"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppWindow, ArrowLeftRight, Plug, Power, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { motionFlag } from "@/lib/flag";
import { motion } from "@/lib/morph";
import { useReducedMotion } from "@/lib/pipo/use-awake";
import { Robot, WAYS, type Bill, type Way } from "@/lib/robot/robot";
import { cn } from "@/lib/utils";
import { clockOf, RobotDesk } from "./robot-desk";

const ICONS: Record<Way, LucideIcon> = { portal: Power, value: ArrowLeftRight, popup: AppWindow, kill: Plug };
const TONES: Record<Bill["state"], string> = { waiting: "text-soft", doing: "text-accent", done: "text-ok", person: "text-warn", returned: "text-soft" };
/** Quantas faturas cabem na lista. */
const SHOWN = 5;

/** O robô trabalhando, e a pessoa tentando atrapalhar. */
export function RobotDemo({ snippets }: { snippets: Record<Way, string> }) {
  const t = useTranslations("demos.robot");
  const [robot] = useState(() => new Robot());
  const state = useSyncExternalStore(robot.subscribe, robot.read, robot.read);
  const still = useReducedMotion();
  const play = useRef<HTMLButtonElement>(null);

  useEffect(() => robot.prefer(still), [robot, still]);

  // Começa sozinho quando a tela termina de abrir. Quem desligou as animações começa pelo botão.
  useEffect(() => {
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      if (!motion.read()) {
        if (robot.state.status === "idle" && motionFlag.read() && !matchMedia("(prefers-reduced-motion: reduce)").matches) robot.start();
        // Com a aba escondida o relógio para, e não corre atrás depois.
        robot.tick(Math.min(100, now - last));
      }
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [robot]);

  const decide = (id: number, approved: boolean) => {
    robot.decide(id, approved);
    // O botão some com a decisão: o foco não pode ir junto.
    play.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <RobotDesk state={state} still={still} />

        <section aria-labelledby="atrapalhe" className="rounded-3xl bg-surface p-4 sm:p-5 lg:order-3 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
            <h2 id="atrapalhe" className="text-xl">
              {t("disturb")}
            </h2>
            <p role="status" className="min-h-[1.5em] flex-1 basis-80 text-[0.9375rem] text-soft max-sm:min-h-[4.5em]">
              {t(`say.${state.say.key}`, state.say.values as never)}
            </p>
            <button ref={play} type="button" onClick={() => robot.toggle()} className="button button-quiet">
              {t(state.status === "idle" ? "start" : state.status === "done" ? "restart" : state.running ? "pause" : "resume")}
            </button>
          </div>
          <div className="mt-3.5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {WAYS.map((way) => {
              const Icon = ICONS[way];
              const armed = state.armed.includes(way);
              return (
                <button
                  key={way}
                  type="button"
                  aria-disabled={armed}
                  onClick={() => robot.disturb(way)}
                  className={cn(
                    "flex min-h-14 gap-x-3 gap-y-1.5 rounded-2xl border bg-raised px-3.5 py-2.5 text-left text-[0.9375rem] font-medium leading-tight transition duration-200 max-sm:flex-col sm:items-center",
                    armed ? "cursor-default! border-dashed border-accent" : "hover:border-accent",
                  )}
                >
                  <Icon aria-hidden className="size-5 flex-none text-accent" />
                  {t(armed ? `ways.${way}.armed` : `ways.${way}.label`)}
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid grid-cols-1 content-start gap-4 sm:max-lg:grid-cols-2 lg:h-[30rem] lg:grid-rows-[auto_minmax(0,1fr)]">
          <section aria-labelledby="fila" className="rounded-3xl border px-4.5 py-4">
            <h2 id="fila" className="text-base tracking-tight">
              {t("queue")}
            </h2>
            <ul className="mt-1.5 divide-y text-[0.9375rem]">
              {state.bills.slice(-SHOWN).map((bill) => (
                <li key={bill.id} className="flex flex-wrap justify-between gap-x-2.5 py-1.5">
                  {bill.name}
                  <span className={TONES[bill.state]}>{t(`state.${bill.state}`)}</span>
                  {bill.state === "person" && (
                    <div className="mb-1 mt-1.5 flex basis-full gap-2 *:flex-1 *:px-2 *:text-[0.9375rem]">
                      <button type="button" aria-label={`${t("approve")}: ${bill.name}`} onClick={() => decide(bill.id, true)} className="button button-quiet">
                        {t("approve")}
                      </button>
                      <button type="button" aria-label={`${t("return")}: ${bill.name}`} onClick={() => decide(bill.id, false)} className="button button-quiet">
                        {t("return")}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="diario" className="flex min-h-0 flex-col rounded-3xl border px-4.5 py-4 max-lg:h-56">
            <h2 id="diario" className="text-base tracking-tight">
              {t("diary")}
            </h2>
            {/* A última linha fica sempre à vista, e as antigas saem por cima. */}
            <ul className="mt-2 flex min-h-0 flex-1 flex-col justify-end gap-1 overflow-hidden font-mono text-[0.8125rem] leading-snug text-soft mask-t-from-85%">
              {state.log.map((entry) => (
                <li key={entry.id} className={cn("pop-in", entry.tone === "warn" && "text-warn", entry.tone === "ok" && "text-ok")}>
                  {clockOf(entry.clock).slice(3)} {t(`log.${entry.key}`, entry.values as never)}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <p className="mt-3.5 text-[0.9375rem] text-soft">{t("note")}</p>

      <section aria-labelledby="regras" className="mt-16">
        <h2 id="regras" className="text-3xl">
          {t("rulesTitle")}
        </h2>
        <p className="mt-2 max-w-[44rem] text-soft">{t("rulesLead")}</p>
        <ul className="mt-6 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {WAYS.map((way) => (
            <li
              key={way}
              className={cn(
                "flex flex-col rounded-3xl border p-5 transition-colors duration-300 sm:p-6",
                state.rule === way && "border-accent bg-[color-mix(in_oklab,var(--accent),var(--raised)_92%)]",
              )}
            >
              <h3 className="text-lg">{t(`rules.${way}.title`)}</h3>
              <p className="mb-4 mt-2 flex-1 text-soft">{t(`rules.${way}.body`)}</p>
              <Snippet code={snippets[way]} label={t("snippet", { rule: t(`rules.${way}.title`) })} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

const KEYWORDS = /\b(for|in|if|not|else|break|continue)\b/;

function Snippet({ code, label }: { code: string; label: string }) {
  return (
    <pre tabIndex={0} role="region" aria-label={label} className="overflow-x-auto rounded-2xl bg-surface px-4 py-3.5 font-mono text-[0.84375rem] leading-relaxed max-sm:px-3 max-sm:text-xs max-sm:leading-relaxed">
      <code>
        {code.split(KEYWORDS).map((part, at) =>
          at % 2 ? (
            <b key={at} className="font-medium text-accent">
              {part}
            </b>
          ) : (
            part
          ),
        )}
      </code>
    </pre>
  );
}
