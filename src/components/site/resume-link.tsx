import { Download } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { RESUME_FILE, resumeHref } from "@/resume/file";

export async function ResumeLink({ locale, className }: { locale: AppLocale; className?: string }) {
  const t = await getTranslations({ locale, namespace: "experience" });
  return (
    <a href={resumeHref(locale)} download={RESUME_FILE[locale]} className={className}>
      <Download aria-hidden className="mr-2 size-4.5" />
      {t("resume")}
    </a>
  );
}
