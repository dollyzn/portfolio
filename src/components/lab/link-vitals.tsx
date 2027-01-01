"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { createPortal } from "react-dom";
import type { Link, LinkStats, LinkView, Rough } from "@/lab/link/link";
import { WANTS } from "@/lab/link/protocol";
import { cn } from "@/lib/utils";

/** Só quem abre o painel baixa estes textos: por isso eles não estão com os da página. */
const WORDS = {
  pt: { title: "Diagnóstico da conexão", path: "Caminho", direct: "direto, entre os aparelhos", relay: "pela VPS", none: "nenhum agora", delay: "Ida e volta", lost: "Ligeiros perdidos", of: "de", again: "Certos reenviados", pending: "esperando confirmação", traffic: "Mensagens", sent: "enviadas", got: "recebidas", bad: "recusadas", rtc: "WebRTC", server: "Serviço", up: "ligado", down: "fora", state: "Estado", force: "Forçar o caminho", wants: { auto: "Automático", direct: "Direto", relay: "VPS" }, rough: "Rede de mentira", roughs: ["Boa", "Lenta", "Ruim"], close: "Recolher", open: "Conexão" },
  en: { title: "Connection diagnostics", path: "Path", direct: "direct, between the devices", relay: "through the VPS", none: "none right now", delay: "Round trip", lost: "Fast ones lost", of: "of", again: "Sure ones resent", pending: "awaiting confirmation", traffic: "Messages", sent: "sent", got: "received", bad: "refused", rtc: "WebRTC", server: "Service", up: "connected", down: "down", state: "State", force: "Force the path", wants: { auto: "Automatic", direct: "Direct", relay: "VPS" }, rough: "Fake network", roughs: ["Good", "Slow", "Bad"], close: "Collapse", open: "Connection" },
};
const ROUGHS: (Rough | null)[] = [null, { delay: 150, jitter: 60, loss: 0 }, { delay: 120, jitter: 250, loss: 0.2 }];

/** O painel da ligação em `?diagnostico=1`: por onde os recados vão, e como estragar isso de propósito. */
export default function LinkVitals<M>({ read }: { read(): Link<M> | null }) {
  const words = WORDS[useLocale() === "en" ? "en" : "pt"];
  const [now, setNow] = useState<{ view: LinkView; stats: LinkStats } | null>(null);
  const [open, setOpen] = useState(() => matchMedia("(width >= 48rem)").matches);
  const [rough, setRough] = useState(0);
  useEffect(() => {
    const look = () => {
      const link = read();
      if (link) setNow({ view: link.view, stats: link.stats() });
    };
    const often = setInterval(look, 400);
    return () => clearInterval(often);
  }, [read]);
  if (!now) return null;
  const { view, stats } = now;
  const rows = [
    [words.path, view.path ? words[view.path] : words.none],
    [words.delay, stats.round === null ? "…" : `${Math.round(stats.round)} ms`],
    [words.lost, `${stats.lost} ${words.of} ${stats.of}`],
    [words.again, `${stats.again}, ${stats.pending} ${words.pending}`],
    [words.traffic, `${stats.sent} ${words.sent}, ${stats.got} ${words.got}, ${stats.bad} ${words.bad}`],
    [words.rtc, stats.direct],
    [words.server, stats.server ? words.up : words.down],
    [words.state, view.state],
  ];
  const choice = "rounded-full border border-line px-2.5 py-1.5 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-page";
  return createPortal(
    <aside aria-label={words.title} data-path={view.path ?? "none"} className="absolute right-2 top-16 z-4 max-sm:top-60 max-w-[min(21rem,calc(100%-1rem))] rounded-2xl border border-line bg-raised p-3 text-[0.8125rem] leading-snug text-ink">
      {open && (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 tabular-nums">
            {rows.map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="text-soft">{name}</dt>
                <dd className="min-w-0 break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <div role="group" aria-label={words.force} className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="w-full text-soft">{words.force}</span>
            {WANTS.map((want) => (
              <button key={want} type="button" aria-pressed={view.want === want} onClick={() => read()?.want(want)} className={choice}>
                {words.wants[want]}
              </button>
            ))}
          </div>
          <div role="group" aria-label={words.rough} className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="w-full text-soft">{words.rough}</span>
            {words.roughs.map((name, at) => (
              <button
                key={name}
                type="button"
                aria-pressed={rough === at}
                onClick={() => {
                  setRough(at);
                  read()?.rough(ROUGHS[at]);
                }}
                className={choice}
              >
                {name}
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
