import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReciboApp } from "@/components/recibo/recibo-app";
import { ReciboDemo } from "@/components/recibo/recibo-demo";
import { Panel } from "@/components/site/panel";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { pageMetadata } from "@/lib/metadata";
import { projects } from "@/lib/site";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "recibo" });
  return pageMetadata(locale, "/recibo-livre", t("title"), t("metaDescription"));
}

/** Primeiro o exemplo, que mostra a ideia em um clique. O app de verdade vem logo abaixo, com um `main` só dele: por isso esta tela tem nome. */
export default async function ReciboPage({ params }: LocaleParams) {
  const t = await getTranslations({ locale: await localeOf(params), namespace: "recibo" });
  return (
    <Panel name="recibo" label={t("title")} className="px-5 pb-12 pt-16 sm:p-10">
      <h1 className="text-[clamp(2rem,3.2*var(--vw),2.625rem)] sm:pr-16">{t("title")}</h1>
      <p className="mb-8 mt-2 max-w-[46rem] text-soft">{t("lead")}</p>
      <ReciboDemo />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-10 gap-y-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <a href="#app" className="button button-primary">
            {t("use")}
          </a>
          <a href={projects.recibo.repo} className="link py-2">
            {t("code")}
          </a>
        </div>
        <p className="max-w-[34rem] text-[0.9375rem] text-soft">{t("how")}</p>
      </div>
      <section aria-labelledby="app" className="mt-16">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <div>
            <h2 id="app" tabIndex={-1} className="text-3xl outline-none">
              {t("appTitle")}
            </h2>
            <p className="mt-2 max-w-[40rem] text-soft">{t("appBody")}</p>
          </div>
          <a href={projects.recibo.app} target="_blank" rel="noopener" className="link py-2 text-[0.9375rem]">
            {t("open")}
          </a>
        </div>
        <ReciboApp src={projects.recibo.app} title={t("title")} loading={t("loading")} />
      </section>
    </Panel>
  );
}
