import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReciboApp } from "@/components/recibo-app";
import { ReciboShot } from "@/components/recibo-shot";
import { Panel } from "@/components/site/panel";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { pageMetadata } from "@/lib/metadata";
import { projects } from "@/lib/site";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "recibo" });
  return pageMetadata(locale, "/recibo-livre", t("title"), t("metaDescription"));
}

export default async function ReciboPage({ params }: LocaleParams) {
  const t = await getTranslations({ locale: await localeOf(params), namespace: "recibo" });
  return (
    <Panel name="recibo" label={t("title")} className="flex flex-col">
      <div className="flex min-h-19 flex-wrap items-center gap-x-6 py-3 pl-5 pr-18 sm:min-h-23 sm:pl-8 sm:pr-22">
        <div className="mr-auto">
          <h1 className="text-2xl">{t("title")}</h1>
          <p className="text-[0.9375rem] text-soft">{t("lead")}</p>
        </div>
        <a href={projects.recibo.repo} className="link py-2 text-[0.9375rem]">
          {t("code")}
        </a>
        <a href={projects.recibo.demo} target="_blank" rel="noopener" className="link py-2 text-[0.9375rem]">
          {t("open")}
        </a>
      </div>
      <div className="relative min-h-80 flex-1 overflow-hidden border-t bg-page">
        <ReciboShot sizes="100vw" className="h-full object-top" />
        <ReciboApp src={projects.recibo.demo} title={t("title")} />
      </div>
    </Panel>
  );
}
