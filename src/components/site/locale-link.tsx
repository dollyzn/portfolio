"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

export function LocaleLink({ className }: { className?: string }) {
  const t = useTranslations("nav");
  const other = useLocale() === "pt" ? "en" : "pt";
  return (
    <Link href={usePathname()} locale={other} hrefLang={other} lang={other === "pt" ? "pt-BR" : "en"} className={className}>
      {t("otherLocale")}
    </Link>
  );
}
