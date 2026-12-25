"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FileText } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { useAwake, useReducedMotion } from "@/lib/pipo/use-awake";
import { PROOFS, read } from "@/lib/recibo/read";
import { cn } from "@/lib/utils";

/** Folha, valor, quem pagou, recibo pronto. */
const TIMES = [1300, 900, 1200, 3600];
const READY = TIMES.length - 1;
const { amount, payer } = read(PROOFS[0]);

/** O que o app faz, em uma cena: lê o comprovante e entrega o recibo. */
export function ReciboCard() {
  const t = useTranslations("demos.recibo");
  const ref = useRef<HTMLDivElement>(null);
  const home = usePathname() === "/";
  const awake = useAwake(ref) && home;
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  const now = reduced ? READY : at;
  const ready = now === READY;

  useEffect(() => {
    if (!awake) return;
    const timer = setTimeout(() => setAt((at + 1) % TIMES.length), TIMES[at]);
    return () => clearTimeout(timer);
  }, [awake, at]);

  const lit = (from: number) => cn("rounded px-1 -mx-1 transition-colors duration-300", now >= from && !ready && "bg-[#0b6b61]/16 text-[#075048]");
  return (
    <div ref={ref} aria-hidden className="paper relative h-full rounded-b-none! overflow-hidden px-3.5 pt-2.5 leading-tight max-[24rem]:px-2.5 max-[22rem]:px-2 max-[22rem]:tracking-tight [&_p]:whitespace-nowrap">
      <p key={String(ready)} className={cn("pop-in flex items-center gap-1.5 text-xs", ready ? "font-medium text-[#0b6b61]" : "text-soft")}>
        {ready ? <Check className="size-3.5 flex-none" /> : <FileText className="size-3.5 flex-none" />}
        {t(ready ? "card.receipt" : "card.proof")}
      </p>
      <div className="mt-1.5 flex items-baseline justify-between gap-2 max-sm:block">
        <p className="text-xl font-medium tracking-tight tabular-nums max-[24rem]:text-lg max-[22rem]:text-base">
          <span className={lit(1)}>{amount!.text}</span>
        </p>
        <p className="text-xs text-soft max-sm:mt-1 max-[22rem]:text-[0.6875rem]">
          <span className={lit(2)}>{payer!.text}</span>
        </p>
      </div>
    </div>
  );
}
