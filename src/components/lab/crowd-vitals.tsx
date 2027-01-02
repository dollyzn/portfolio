"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { createPortal } from "react-dom";
import type { Crowd, CrowdView } from "@/lab/link/crowd";
import type { Rough } from "@/lab/link/link";
import { WANTS } from "@/lab/link/protocol";
import { cn } from "@/lib/utils";

/** Só quem abre o painel baixa estes textos: por isso eles não estão com os da página. */
const WORDS = {
  pt: { title: "Diagnóstico da conexão", direct: "direto", relay: "pela VPS", none: "fora", seat: "Meu lugar", clock: "Hora comum", yes: "acertada", no: "esperando", force: "Forçar o caminho", wants: { auto: "Automático", direct: "Direto", relay: "VPS" }, rough: "Rede de mentira", roughs: ["Boa", "Lenta", "Ruim"], close: "Recolher", open: "Conexão" },
  en: { title: "Connection diagnostics", direct: "direct", relay: "through the VPS", none: "down", seat: "My seat", clock: "Shared clock", yes: "set", no: "waiting", force: "Force the path", wants: { auto: "Automatic", direct: "Direct", relay: "VPS" }, rough: "Fake network", roughs: ["Good", "Slow", "Bad"], close: "Collapse", open: "Connection" },
};
const ROUGHS: (Rough | null)[] = [null, { delay: 150, jitter: 60, loss: 0 }, { delay: 120, jitter: 250, loss: 0.2 }];

/** O painel da roda em `?diagnostico=1`: por onde cada vizinho chega, e como estragar isso de propósito. */
export default function CrowdVitals<M>({ read }: { read(): Crowd<M> | null }) {
  const words = WORDS[useLocale() === "en" ? "en" : "pt"];
  const [now, setNow] = useState<{ view: CrowdView; rounds: (number | null)[]; settled: boolean; common: number } | null>(null);
  const [open, setOpen] = useState(() => matchMedia("(width >= 48rem)").matches);
  const [want, setWant] = useState<(typeof WANTS)[number]>("auto");
  const [rough, setRough] = useState(0);
  useEffect(() => {
    const look = () => {
      const crowd = read();
      if (crowd) setNow({ view: crowd.view, rounds: crowd.view.mates.map(({ life }) => crowd.round(life)), settled: crowd.settled, common: Date.now() - crowd.now() });
    };
    const often = setInterval(look, 400);
    return () => clearInterval(often);
  }, [read]);
  if (!now) return null;
  const { view, rounds, settled, common } = now;
  const paths = view.mates.map(({ path }) => path ?? "none").join(" ");
  const choice = "rounded-full border border-line px-2.5 py-1.5 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-page";
  return createPortal(
    // `data-common` é a diferença entre a hora do sistema e a da roda: no mesmo computador, tem de dar igual em todos.
    <aside aria-label={words.title} data-paths={paths} data-settled={settled} data-common={Math.round(common)} className="absolute right-2 top-16 z-4 max-w-[min(21rem,calc(100%-1rem))] rounded-2xl border border-line bg-raised p-3 text-[0.8125rem] leading-snug text-ink max-sm:top-60">
      {open && (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 tabular-nums">
            <dt className="text-soft">{words.seat}</dt>
            <dd>{view.seat + 1}</dd>
            <dt className="text-soft">{words.clock}</dt>
            <dd>{settled ? words.yes : words.no}</dd>
            {view.mates.map(({ life, path }, at) => (
              <div key={life} className="contents">
                <dt className="text-soft">{life.slice(0, 4)}</dt>
                <dd>
                  {path ? words[path] : words.none}
                  {rounds[at] !== null && `, ${Math.round(rounds[at]!)} ms`}
                </dd>
              </div>
            ))}
          </dl>
          <div role="group" aria-label={words.force} className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {WANTS.map((one) => (
              <button
                key={one}
                type="button"
                aria-pressed={want === one}
                onClick={() => {
                  setWant(one);
                  read()?.want(one);
                }}
                className={choice}
              >
                {words.wants[one]}
              </button>
            ))}
          </div>
          <div role="group" aria-label={words.rough} className="mt-2 flex flex-wrap items-center gap-1.5">
            {ROUGHS.map((one, at) => (
              <button
                key={at}
                type="button"
                aria-pressed={rough === at}
                onClick={() => {
                  setRough(at);
                  read()?.rough(one);
                }}
                className={choice}
              >
                {words.roughs[at]}
              </button>
            ))}
          </div>
        </>
      )}
      <button type="button" onClick={() => setOpen(!open)} className={cn("font-medium underline underline-offset-4", open && "mt-2.5")}>
        {open ? words.close : words.open}
      </button>
    </aside>,
    document.querySelector(".lab-dock")?.parentElement ?? document.body,
  );
}
