import type { AppLocale } from "@/i18n/routing";

/** O nome que fica na pasta de downloads de quem baixa. */
export const RESUME_FILE: Record<AppLocale, string> = {
  pt: "nata-santos-curriculo.pdf",
  en: "nata-santos-resume.pdf",
};

export const resumeHref = (locale: AppLocale) => `/cv/${RESUME_FILE[locale]}`;
