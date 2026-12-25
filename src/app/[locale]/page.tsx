import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata(locale, "/", t("titleDefault"), t("description"));
}

/** A home mora no layout, atrás das outras telas (`HomeLayer`). */
export default function HomePage() {
  return null;
}
