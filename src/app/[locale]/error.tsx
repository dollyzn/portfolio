"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Broken } from "@/components/site/broken";
import { Panel } from "@/components/site/panel";
import { isMissingFile, renew } from "@/lib/renew";

/** Uma tela que não abriu. A home continua viva por trás. */
export default function PageError({ error }: { error: unknown }) {
  const t = useTranslations("broken");
  const missing = isMissingFile(error);
  const [renewing, setRenewing] = useState(missing);

  useEffect(() => {
    let gone = false;
    void renew(error).then(() => gone || setRenewing(false));
    return () => {
      gone = true;
    };
  }, [error]);

  if (renewing)
    return (
      <Panel className="grid place-items-center p-6">
        {/* Quase sempre recarrega antes de dar tempo de ler: a frase só aparece se demorar. */}
        <p role="status" className="late text-lg text-soft">
          {t("renewing")}
        </p>
      </Panel>
    );

  return (
    <Panel className="flex flex-col items-start justify-end-safe px-6 py-16 sm:p-12">
      <Broken missing={missing} />
    </Panel>
  );
}
