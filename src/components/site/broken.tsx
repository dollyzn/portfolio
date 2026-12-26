"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

const FULL = 30;
const LENGTH = 420;

/** Sem munição: recarregar a página enche o pente. O botão funciona igual para quem não reparar. */
export function Broken({ missing }: { /** Faltou um arquivo, e não foi defeito da página. */ missing: boolean }) {
  const t = useTranslations("broken");
  const [rounds, setRounds] = useState(0);
  const frame = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const reload = () => {
    if (frame.current) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return location.reload();
    const start = performance.now();
    const step = (now: number) => {
      const at = Math.min(1, Math.max(0, now - start) / LENGTH);
      setRounds(Math.round(at * FULL));
      if (at === 1) location.reload();
      else frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };

  return (
    <>
      <p aria-hidden className="flex items-baseline [@media(height<34rem)]:hidden font-medium leading-[0.85] tracking-[-0.06em] tabular-nums">
        <span className="text-[clamp(7rem,24*var(--vw),17rem)]">{rounds}</span>
        <span className="ml-[0.2em] text-[clamp(2.5rem,8*var(--vw),5.5rem)] text-quiet">/{FULL}</span>
      </p>
      <h1 className="mt-14 [@media(height<34rem)]:mt-0 text-[clamp(2.125rem,4*var(--vw),3.5rem)] tracking-[-0.045em]">{t("title")}</h1>
      <p className="mt-3 max-w-[34em] text-lg text-soft">{t(missing ? "missing" : "body")}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" onClick={reload} className="button button-primary">
          {t("reload")}
        </button>
        <Link href="/" className="button button-quiet">
          {t("home")}
        </Link>
      </div>
    </>
  );
}
