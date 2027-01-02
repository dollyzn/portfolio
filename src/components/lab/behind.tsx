"use client";

import { useRef } from "react";
import { Info, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Modal } from "@/components/ui/modal";
import { Link } from "@/i18n/navigation";
import type { ExperimentId } from "@/lab/experiments";
import { site } from "@/lib/site";

const PARTS = ["idea", "how", "hard", "fix"] as const;

/** Como este experimento foi feito, em quatro parágrafos curtos, para quem quiser saber. */
export function Behind({ id }: { id: ExperimentId }) {
  const t = useTranslations("lab");
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} title={t("behind.title")} className="icon-button hover:bg-ink/10">
        <Info aria-hidden className="size-5" />
        <span className="sr-only">{t("behind.title")}</span>
      </button>
      {/* Muitos experimentos escutam o teclado e o dedo na página inteira: o que acontece aqui dentro fica aqui. */}
      <div className="contents" onKeyDown={(event) => event.stopPropagation()} onKeyUp={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()} onPointerUp={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
        <Modal ref={dialog} labelledBy="lab-behind" className="lab-behind">
          <div className="flex items-start justify-between gap-4">
            <h2 id="lab-behind" className="text-2xl">
              {t("behind.title")}
            </h2>
            <button type="button" onClick={() => dialog.current?.close()} className="icon-button -mr-2 -mt-2 shrink-0 hover:bg-ink/10">
              <X aria-hidden className="size-5" />
              <span className="sr-only">{t("behind.close")}</span>
            </button>
          </div>
          {PARTS.map((part) => (
            <section key={part}>
              <h3>{t(`behind.${part}`)}</h3>
              <p>{t(`items.${id}.behind.${part}`)}</p>
            </section>
          ))}
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1">
            <a href={`${site.repo}/tree/main/src/lab/${id}`} className="link py-2">
              {t("behind.code")}
            </a>
            <Link href="/lab/creditos" className="link py-2">
              {t("behind.credits")}
            </Link>
          </div>
        </Modal>
      </div>
    </>
  );
}
