"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { useAwake, useReducedMotion } from "@/lib/pipo/use-awake";
import { RobotHand } from "./robot-hand";

const NAME = "Energia Exemplo";
const AMOUNT = "1.284,90";
const STEP = 70;
/** Quando cada coisa começa, em passos. */
const AMOUNT_AT = NAME.length + 6;
const SAVED_AT = AMOUNT_AT + AMOUNT.length + 6;
const END = SAVED_AT + 34;

/** Uma nota sendo lançada, do primeiro campo ao "gravada". */
export function RobotCard() {
  const t = useTranslations("demos.robot.screen");
  const ref = useRef<HTMLDivElement>(null);
  const home = usePathname() === "/";
  const awake = useAwake(ref) && home;
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  const now = reduced ? SAVED_AT : at;
  const saved = now >= SAVED_AT;

  useEffect(() => {
    if (!awake) return;
    const timer = setInterval(() => setAt((step) => (step + 1) % END), STEP);
    return () => clearInterval(timer);
  }, [awake]);

  // A mão chega ao campo um pouco antes de digitar.
  const hand = now < NAME.length + 2 ? { left: "46%", top: "26%" } : now < SAVED_AT - 4 ? { left: "36%", top: "56%" } : { left: "78%", top: "56%" };
  return (
    <div ref={ref} aria-hidden className="robot-erp relative h-full text-[0.6875rem]! shadow-[inset_1px_1px_#fff,inset_-1px_-1px_#77756f]!">
      <header className="px-1.5! py-px!">
        <span className="truncate">{t("erp")}</span>
        <i>×</i>
      </header>
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-end gap-x-2 gap-y-1 px-2 pt-1.5 leading-tight *:min-w-0 [&_.robot-box]:mt-0! [&_.robot-box]:h-5! [&_.robot-box]:px-1.5! [&_.robot-box]:text-xs! [&_.robot-box]:leading-5!">
        <div className="col-span-2">
          <span className="robot-box" data-typing={now < NAME.length || undefined}>
            {NAME.slice(0, now)}
          </span>
        </div>
        <span className="robot-box" data-typing={(now >= AMOUNT_AT && now < AMOUNT_AT + AMOUNT.length) || undefined}>
          {AMOUNT.slice(0, Math.max(0, now - AMOUNT_AT))}
        </span>
        <span className="robot-action truncate px-1! py-0.5!" data-pressed={(now >= SAVED_AT - 1 && now < SAVED_AT + 2) || undefined}>
          {t("save").replace("F10 ", "")}
        </span>
      </div>
      <p className="robot-foot absolute inset-x-[3px] bottom-0 m-0! min-h-0! truncate px-2! py-px! leading-snug" data-good={saved || undefined}>
        {t(saved ? "foot.saved" : "foot.ready", { number: "4817" })}
      </p>
      <RobotHand label={t("robot")} style={{ inset: "auto", ...hand, width: "1.125rem", transition: "left 460ms, top 460ms" }} />
    </div>
  );
}
