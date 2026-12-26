import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Panel } from "@/components/site/panel";
import { TECH_GROUP_IDS, TECH_GROUPS } from "@/components/tech/groups";
import { CHATWOOT, TECHS } from "@/components/tech/logos";
import { TechLogo } from "@/components/tech/tech-logo";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { pageMetadata } from "@/lib/metadata";
import { projects } from "@/lib/site";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "tech" });
  return pageMetadata(locale, "/tecnologias", t("title"), t("metaDescription"));
}

export default async function TechPage({ params }: LocaleParams) {
  const t = await getTranslations({ locale: await localeOf(params), namespace: "tech" });
  return (
    <Panel name="tech" className="px-5 pb-10 pt-16 sm:p-12">
      <h1 className="text-[2.5rem] sm:pr-16">{t("title")}</h1>
      <p className="mt-2 text-lg text-soft">{t("lead")}</p>
      <div className="mt-9 grid gap-8">
        {TECH_GROUP_IDS.map((group) => (
          <section key={group} aria-labelledby={group}>
            <h2 id={group} className="mb-3 text-base tracking-normal text-soft">
              {t(`groups.${group}`)}
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {TECH_GROUPS[group].map((id) => (
                <li key={id} className="flex items-center gap-4 rounded-2xl bg-surface px-4 py-3.5">
                  <TechLogo id={id} className="size-7 flex-none" />
                  <div>
                    <h3 className="text-base tracking-normal">{TECHS[id].name}</h3>
                    <p className="text-sm leading-snug text-soft">{t(`where.${id}`)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <section aria-labelledby="codigo-aberto">
          <h2 id="codigo-aberto" className="mb-3 text-base tracking-normal text-soft">
            {t("openSource.title")}
          </h2>
          <div className="flex items-start gap-4 rounded-2xl bg-surface p-4 sm:p-5">
            <svg viewBox="0 0 24 24" aria-hidden className="size-7 flex-none fill-[light-dark(#1476d1,#4aa8ff)]">
              <path d={CHATWOOT} />
            </svg>
            <div className="max-w-[44em]">
              <h3 className="text-base tracking-normal">{t("openSource.name")}</h3>
              <p className="mt-1 text-soft">{t("openSource.body")}</p>
              <a href={projects.chatwoot} className="link mt-1 inline-block py-2">
                {t("openSource.link")}
              </a>
            </div>
          </div>
        </section>
      </div>
    </Panel>
  );
}
