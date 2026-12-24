import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Panel } from "@/components/site/panel";
import { TECHS, type TechId } from "@/components/tech/logos";
import { TechLogo } from "@/components/tech/tech-logo";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "tech" });
  return pageMetadata(locale, "/tecnologias", t("title"), t("metaDescription"));
}

const GROUPS = {
  interface: ["react", "next", "typescript", "javascript", "tailwind", "three", "html", "css"],
  server: ["node", "adonis", "postgres", "redis"],
  tools: ["docker", "git", "grafana", "wordpress", "python"],
} as const satisfies Record<string, readonly TechId[]>;

export default async function TechPage({ params }: LocaleParams) {
  const t = await getTranslations({ locale: await localeOf(params), namespace: "tech" });
  return (
    <Panel name="tech" className="px-5 pb-10 pt-16 sm:p-12">
      <h1 className="text-[2.5rem] sm:pr-16">{t("title")}</h1>
      <p className="mt-2 text-lg text-soft">{t("lead")}</p>
      <div className="mt-9 grid gap-8">
        {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((group) => (
          <section key={group} aria-labelledby={group}>
            <h2 id={group} className="mb-3 text-base tracking-normal text-soft">
              {t(`groups.${group}`)}
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {GROUPS[group].map((id) => (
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
      </div>
    </Panel>
  );
}
