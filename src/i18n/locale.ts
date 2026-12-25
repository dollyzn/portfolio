import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing } from "./routing";

export type LocaleParams = { params: Promise<{ locale: string }> };

export async function localeOf(params: LocaleParams["params"]) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return locale;
}
