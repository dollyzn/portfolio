"use client";

import { useRef, useSyncExternalStore } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Modal } from "@/components/ui/modal";
import { Link } from "@/i18n/navigation";
import type { AppPath } from "@/i18n/routing";
import { TOUR, VISIT, visit, type Stop } from "@/lab/tour";

export type Visit = { at: number; stop: Stop; /** Vazio no último. */ next: { href: AppPath; title: string } | null };
export const useVisiting = () => useSyncExternalStore(visit.subscribe, visit.read, () => false);

/** A faixa da visita: em que parada se está e o que fazer nela. */
export function TourGuide({ at, stop }: Visit) {
  const t = useTranslations("lab.tour");
  return (
    <aside aria-label={t("name")} className="lab-tour">
      <span aria-hidden className="lab-tour-steps">
        {TOUR.map((one, step) => (
          <i key={one} data-on={step <= at || undefined} />
        ))}
      </span>
      <p>
        <span className="sr-only">{t("step", { at: at + 1, total: TOUR.length })} </span>
        {t(`tips.${stop}`)}
      </p>
      <button type="button" onClick={visit.leave} title={t("leave")} className="icon-button -my-1 -mr-2 size-9 shrink-0 hover:bg-ink/10">
        <X aria-hidden className="size-4.5" />
        <span className="sr-only">{t("leave")}</span>
      </button>
    </aside>
  );
}

/** No lugar do "próximo" de sempre: a próxima parada ou, na última, a despedida. */
export function TourNext({ next }: Pick<Visit, "next">) {
  const t = useTranslations("lab.tour");
  const dialog = useRef<HTMLDialogElement>(null);
  const look = "button button-primary min-h-11 px-4 text-[0.9375rem]";
  if (next)
    return (
      <Link href={{ pathname: next.href, query: { [VISIT]: "" } }} className={look}>
        <span className="max-sm:sr-only">{t("next", { title: next.title })}</span>
        <ArrowRight aria-hidden className="size-4.5" />
      </Link>
    );
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={look}>
        <Check aria-hidden className="size-4.5" />
        <span className="max-sm:sr-only">{t("finish")}</span>
      </button>
      <div className="contents" onKeyDown={(event) => event.stopPropagation()} onKeyUp={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()} onPointerUp={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
        <Modal ref={dialog} labelledBy="lab-tour-end" className="lab-behind">
          <h2 id="lab-tour-end" className="text-2xl">
            {t("end.title")}
          </h2>
          <p className="mt-2 text-soft">{t("end.text")}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/lab" className="button button-primary">
              {t("end.all")}
            </Link>
            <Link href="/" className="button button-quiet">
              {t("end.work")}
            </Link>
            <Link href="/contato" className="button button-quiet">
              {t("end.talk")}
            </Link>
          </div>
        </Modal>
      </div>
    </>
  );
}
